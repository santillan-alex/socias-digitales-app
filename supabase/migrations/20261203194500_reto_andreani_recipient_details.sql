-- Private operational recipient data, one immutable data/proof revision per
-- exact verified order. No provider, payment, commission, stock or ledger writes.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- Existing images and their historical keys remain valid. PDFs are opaque
-- attachments, never inline-rendered, and use a new verified key format.
update storage.buckets set allowed_mime_types=array['image/webp','application/pdf']
 where id='reto-envio-comprobantes' and public=false and file_size_limit=3145728 and allowed_mime_types=array['image/webp'];
do $$begin
 if not exists(select 1 from storage.buckets where id='reto-envio-comprobantes' and public=false and file_size_limit=3145728 and allowed_mime_types=array['image/webp','application/pdf']) then raise exception 'private shipping bucket inconsistent';end if;
end$$;

create function public.reto_envio_datos_validos(d jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare k text; v text; max_len integer;
begin
 if d is null or jsonb_typeof(d)<>'object' or not(d ?& array['nombre','apellido','dni','telefono','email','provincia','localidad','calle','altura','sinNumero','cp','piso','depto','indicaciones'])
 or (select count(*) from jsonb_object_keys(d))<>14 or jsonb_typeof(d->'sinNumero')<>'boolean' then return false;end if;
 foreach k in array array['nombre','apellido','dni','telefono','email','provincia','localidad','calle','altura','cp','piso','depto','indicaciones'] loop
  if jsonb_typeof(d->k)='null' then
   if k not in ('altura','piso','depto','indicaciones') then return false;end if;
   continue;
  end if;
  if jsonb_typeof(d->k)<>'string' then return false;end if;
  v:=d->>k;
  max_len:=case k when 'dni' then 8 when 'cp' then 8 when 'telefono' then 40 when 'email' then 254 when 'calle' then 160 when 'altura' then 12 when 'piso' then 24 when 'depto' then 24 when 'indicaciones' then 500 else 100 end;
  if length(v) not between 1 and max_len or trim(v)<>v or v~'[[:cntrl:]]' or exists(select 1 from unnest(array[8234,8235,8236,8237,8238,8294,8295,8296,8297]) x where strpos(v,chr(x))>0) then return false;end if;
 end loop;
 return coalesce((d->>'dni')~'^[0-9]{7,8}$' and public.reto_pedido_phone(d->>'telefono') is not null
 and (d->>'email')~'^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$'
 and (d->>'cp')~'^([0-9]{4}|[A-Z][0-9]{4}[A-Z]{3})$'
 and (case when (d->>'sinNumero')::boolean then jsonb_typeof(d->'altura')='null' else (d->>'altura')~'^[0-9][A-Za-z0-9 /.-]{0,11}$' end),false);
end $$;

create table public.reto_whop_envio_datos(
 payment_id text not null references public.reto_whop_pedido_seguimiento(payment_id) on delete restrict,
 revision integer not null check(revision between 1 and 999999999),
 sale_id uuid references public.reto_business_sales(id) on delete restrict,
 owner_id uuid,
 datos jsonb not null check(public.reto_envio_datos_validos(datos)),
 origen text not null check(origen in('manual','mixto')),
 actor_id uuid not null,
 actor_role text not null check(actor_role in('admin','alumna')),
 creado_at timestamptz not null default statement_timestamp(),
 proof_key text,
 proof_nuevo boolean not null,
 proof_digest text,
 proof_mime text,
 proof_revisado_at timestamptz,
 proof_revisado_por uuid,
 cubierto_por uuid,
 cubierto_at timestamptz,
 primary key(payment_id,revision),
 check((sale_id is null)=(owner_id is null)),
 check(actor_role<>'alumna' or (owner_id is not null and owner_id=actor_id)),
 check((proof_key is null)=(proof_digest is null) and (proof_digest is null)=(proof_mime is null)),
 check(not proof_nuevo or proof_key is not null),
 check(proof_digest is null or proof_digest~'^[a-f0-9]{64}$'),
 check(proof_mime is null or proof_mime in('image/webp','application/pdf')),
 check((proof_revisado_at is null)=(proof_revisado_por is null)),
 check((cubierto_por is null)=(cubierto_at is null)),
 check(proof_revisado_at is null or (proof_key is not null and proof_revisado_at>=creado_at))
);
alter table public.reto_whop_envio_datos enable row level security;
revoke all on public.reto_whop_envio_datos from public,anon,authenticated,service_role;

-- Older deployed code may still report legacy images during rollout, but
-- never supersede a v3 recipient revision without its corresponding data CAS.
create function public.reto_envio_legacy_proof_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from public.reto_whop_envio_datos where payment_id=new.payment_id) then raise exception 'shipping details must be reported together with receipt';end if;
 return new;
end $$;
create trigger reto_envio_legacy_proof_guard before insert on public.reto_whop_envio_comprobantes for each row execute function public.reto_envio_legacy_proof_guard();
revoke all on function public.reto_envio_legacy_proof_guard() from public,anon,authenticated,service_role;

-- Latest evidence may be an old image report or a new immutable recipient
-- revision reusing its exact prior attachment. Never choose an older receipt.
create function public.reto_envio_proof_actual(p_payment text)
returns table(key text,digest text,mime text,revision integer,revisado boolean,fuente text)
language sql stable security invoker set search_path='' as $$
 select q.key,q.digest,q.mime,q.revision,q.revisado,q.fuente from(
  select d.proof_key as key,d.proof_digest as digest,d.proof_mime as mime,d.revision,d.proof_revisado_at is not null as revisado,'datos'::text as fuente
  from public.reto_whop_envio_datos d where d.payment_id=p_payment
  union all
  select c.proof_key,c.digest,'image/webp'::text,c.report_revision,c.reviewed_at is not null,'legacy'::text from public.reto_whop_envio_comprobantes c where c.payment_id=p_payment
 )q order by q.revision desc,q.fuente limit 1
$$;

create function public.reto_envio_archivo_valido(p_key text,p_digest text,p_mime text,p_payment text,p_revision integer)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(p_digest~'^[a-f0-9]{64}$' and p_mime in('image/webp','application/pdf')
 and p_key='v3/'||p_payment||'/'||p_revision::text||'/'||p_digest||case when p_mime='image/webp' then '.webp' else '.pdf' end
 and exists(select 1 from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name=p_key),false)
$$;

-- Defends both old and new status writers. Pickup is a separate operation; a
-- carrier dispatch is only possible after complete explicit recipient data and
-- an authenticated staff acknowledgement of the latest stored proof revision.
create or replace function public.reto_envio_comprobante_guard()
returns trigger language plpgsql set search_path='' as $$
declare proof record; d record;
begin
 if new.estado in ('preparando','enviado','en_camino') and (tg_op='INSERT' or old.estado is distinct from new.estado) then
  select * into d from public.reto_whop_envio_datos where payment_id=new.payment_id order by revision desc limit 1;
  select * into proof from public.reto_envio_proof_actual(new.payment_id);
  if d.payment_id is null or not public.reto_envio_datos_validos(d.datos) or (d.cubierto_por is null and (proof.key is null or not proof.revisado
  or not exists(select 1 from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name=proof.key))) then raise exception 'shipping data and reviewed receipt required';end if;
 elsif new.estado='entregado' and (tg_op='INSERT' or old.estado not in ('listo_para_retirar','enviado','en_camino','entregado')) then
  raise exception 'shipping or pickup must be recorded before delivery';
 end if;
 return new;
end $$;
drop trigger reto_envio_comprobante_guard on public.reto_whop_pedido_seguimiento;
create trigger reto_envio_comprobante_guard before insert or update on public.reto_whop_pedido_seguimiento for each row execute function public.reto_envio_comprobante_guard();

-- List DTOs reveal existence/origin only. Exact detail below gates all PII.
create function public.leer_reto_pedidos_seguimiento_admin_v3(p_actor uuid,p_session uuid,p_orders jsonb)
returns table(payment_id text,estado text,revision integer,actualizado_at timestamptz,fecha timestamptz,bloqueado boolean,afiliada_nombre text,afiliada_whatsapp text,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean,comprobante_revisado boolean,envio_revision integer,envio_origen text,envio_cubierto boolean)
language sql stable security definer set search_path='' as $$
 select p.*,(r.key is not null),coalesce(r.revisado,false),coalesce(d.revision,0),d.origen,coalesce(d.cubierto,false)
 from public.leer_reto_pedidos_seguimiento_admin(p_actor,p_session,p_orders) p
 left join lateral public.reto_envio_proof_actual(p.payment_id) r on true
 left join lateral(select e.revision,e.origen,e.cubierto_por is not null as cubierto from public.reto_whop_envio_datos e where e.payment_id=p.payment_id order by e.revision desc limit 1)d on true
$$;

create function public.leer_reto_mis_pedidos_v3(p_actor uuid,p_session uuid,p_pairs text[])
returns table(id uuid,fecha date,estado text,revision integer,actualizado_at timestamptz,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean,envio_revision integer,envio_origen text,envio_cubierto boolean)
language sql stable security definer set search_path='' as $$
 select p.*,coalesce(r.key is not null and (case when r.fuente='datos' then exists(
  select 1 from public.reto_whop_envio_datos e where e.payment_id=i.payment_id and e.revision=r.revision and e.sale_id=p.id and e.owner_id=p_actor)
  else exists(select 1 from public.reto_whop_envio_comprobantes e where e.payment_id=i.payment_id and e.report_revision=r.revision and e.sale_id=p.id and e.owner_id=p_actor) end),false),
 coalesce(d.revision,0),d.origen,coalesce(c.cubierto,false)
 from public.leer_reto_mis_pedidos(p_actor,p_session,p_pairs) p
 left join public.reto_whop_sales_imports i on i.sale_id=p.id and i.owner_id=p_actor
 left join lateral public.reto_envio_proof_actual(i.payment_id) r on true
 left join lateral(select e.revision,e.origen from public.reto_whop_envio_datos e where e.sale_id=p.id and e.owner_id=p_actor and e.revision=(select max(z.revision) from public.reto_whop_envio_datos z where z.payment_id=e.payment_id) order by e.revision desc limit 1)d on true
 left join lateral(select e.cubierto_por is not null as cubierto from public.reto_whop_envio_datos e where e.payment_id=i.payment_id order by e.revision desc limit 1)c on true
$$;

create function public.leer_reto_envio_datos_detalle(p_actor uuid,p_session uuid,p_rol text,p_id text,p_pairs text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare pay text; d public.reto_whop_envio_datos%rowtype; i public.reto_whop_sales_imports%rowtype; sale uuid; cubierto boolean;
begin
 if p_rol not in ('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_rol),false) then return jsonb_build_object('status','denied');end if;
 if not public.reto_pedido_valid_pairs(p_pairs,300) then return jsonb_build_object('status','invalid');end if;
 if p_rol='alumna' then
  if not coalesce(public.reto_business_eligible(p_actor),false) or p_id is null or p_id!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','denied');end if;
  sale:=p_id::uuid;
  select imp.* into i from public.reto_whop_sales_imports imp where imp.sale_id=sale and imp.owner_id=p_actor and not imp.is_test;
  pay:=i.payment_id;
  if pay is null or not exists(select 1 from public.reto_pedido_atribucion(pay,p_pairs)a where a.owner_id=p_actor and a.sale_id=sale) then return jsonb_build_object('status','denied');end if;
 else
  if p_id is null or p_id!~'^pay_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','invalid');end if;pay:=p_id;
 end if;
 if public.reto_pedido_risk(pay) then return jsonb_build_object('status','review');end if;
 select * into d from public.reto_whop_envio_datos where payment_id=pay order by revision desc limit 1;
 cubierto:=d.cubierto_por is not null;
 if p_rol='alumna' and d.payment_id is not null and (d.owner_id is distinct from p_actor or d.sale_id is distinct from sale) then d:=null;end if;
 return jsonb_build_object('status','ready','payment_id',pay,'datos',d.datos,'origen',d.origen,'revision',coalesce(d.revision,0),'cubierto',coalesce(cubierto,false));
end $$;

-- All mutations use one per-payment CAS and an exact trusted provider result.
-- The caller must have just verified physical paid payment and exact pairs.
-- An old proof may be reused only when it belongs to this same exact order.
create function public.guardar_reto_envio_datos_v3(p_actor uuid,p_session uuid,p_rol text,p_id text,p_expected integer,p_estado text,p_paid_at timestamptz,p_pairs text[],p_link_supplied boolean,p_enlace text,p_reviewed boolean,p_datos jsonb,p_origen text,p_digest text,p_key text,p_mime text,p_cubierto boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pay text; s uuid; owner uuid; i public.reto_whop_sales_imports%rowtype; t public.reto_whop_pedido_seguimiento%rowtype;
 last_d public.reto_whop_envio_datos%rowtype; proof record; ordered text[]; r integer; momento timestamptz; enlace text;
 needs_review boolean; has_data boolean; changing_data boolean; new_proof boolean; dest text; next_key text; next_digest text; next_mime text; cubierto_por uuid; cubierto_at timestamptz;
begin
 if p_rol not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_rol),false) then return jsonb_build_object('status','denied');end if;
 if p_expected is null or p_expected not between 0 and 999999998 or p_paid_at is null or p_paid_at>statement_timestamp()+interval '1 minute' or not public.reto_pedido_valid_pairs(p_pairs,100)
 or p_estado is null or p_estado not in ('recibido','envio_pago_pendiente','envio_pago_informado','preparando','listo_para_retirar','enviado','en_camino','entregado','incidencia')
 or p_link_supplied is null or p_reviewed is null or (not p_link_supplied and p_enlace is not null)
 or (p_enlace is not null and (p_estado<>'envio_pago_pendiente' or length(p_enlace) not between 25 and 500 or p_enlace!~'^https://(www[.])?andreani[.]com/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*/?$'))
 or (p_datos is not null and (not public.reto_envio_datos_validos(p_datos) or p_origen is null or p_origen not in ('manual','mixto'))) or (p_datos is null and p_origen is not null)
 or (p_cubierto is not null and p_rol<>'admin') or ((p_key is null)<>(p_digest is null)) or ((p_key is null)<>(p_mime is null)) then return jsonb_build_object('status','invalid');end if;
 changing_data:=p_datos is not null;new_proof:=p_key is not null;
 if new_proof and not changing_data then return jsonb_build_object('status','invalid');end if;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if exists(select 1 from unnest(ordered)v where split_part(v,':',1) in ('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg')) then return jsonb_build_object('status','review');end if;
 if p_rol='alumna' then
  if not coalesce(public.reto_business_eligible(p_actor),false) or p_id is null or p_id!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not changing_data or p_estado<>'envio_pago_informado' or p_reviewed or p_link_supplied then return jsonb_build_object('status','denied');end if;
  s:=p_id::uuid; owner:=p_actor;
  select imp.* into i from public.reto_whop_sales_imports imp where imp.sale_id=s and imp.owner_id=owner and not imp.is_test;
  pay:=i.payment_id;if pay is null then return jsonb_build_object('status','denied');end if;
 else
  if p_id is null or p_id!~'^pay_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','invalid');end if;pay:=p_id;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||pay,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=pay for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=pay for share;
 if public.reto_pedido_risk(pay) or exists(select 1 from public.reto_whop_sales_imports imp where imp.payment_id=pay and imp.sale_id is not null and not(imp.product_id||':'||imp.variant_id=any(ordered))) then return jsonb_build_object('status','review');end if;
 if p_rol='alumna' then
  if not exists(select 1 from public.reto_pedido_atribucion(pay,ordered)a where a.owner_id=owner and a.sale_id=s) then return jsonb_build_object('status','review');end if;
 else
  select a.sale_id,a.owner_id into s,owner from public.reto_pedido_atribucion(pay,ordered)a;
 end if;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=pay for update;
 if t.payment_id is not null and (t.paid_at is distinct from p_paid_at or t.physical_pairs is distinct from ordered) then return jsonb_build_object('status','review');end if;
 select * into last_d from public.reto_whop_envio_datos where payment_id=pay order by revision desc limit 1;
 select * into proof from public.reto_envio_proof_actual(pay);
 if p_cubierto is not null and not changing_data then
  if last_d.payment_id is null then return jsonb_build_object('status','review');end if;
  p_datos:=last_d.datos;p_origen:=last_d.origen;changing_data:=true;
 end if;
 cubierto_por:=case when p_cubierto=true then p_actor when p_cubierto=false then null else last_d.cubierto_por end;
 cubierto_at:=case when p_cubierto=true then statement_timestamp() when p_cubierto=false then null else last_d.cubierto_at end;
 if new_proof and not public.reto_envio_archivo_valido(p_key,p_digest,p_mime,pay,p_expected+1) then return jsonb_build_object('status','invalid');end if;
 -- Exact byte-and-data retry only; a different request never advances.
 if coalesce(t.revision,0)<>p_expected then
  if p_rol='alumna' and t.revision=p_expected+1 and t.estado='envio_pago_informado' and last_d.revision=t.revision and last_d.owner_id=p_actor and last_d.sale_id=s and last_d.datos=p_datos and ((not new_proof and not last_d.proof_nuevo) or (new_proof and last_d.proof_nuevo and last_d.proof_key=p_key and last_d.proof_digest=p_digest)) then
   return jsonb_build_object('status','saved','id',p_id,'estado',t.estado,'revision',t.revision,'actualizadoAt',t.actualizado_at,'enlacePagoEnvio',t.enlace_pago_envio,'comprobanteDisponible',last_d.proof_key is not null,'comprobanteRevisado',last_d.proof_revisado_at is not null,'envioRevision',last_d.revision,'envioOrigen',last_d.origen,'envioCubierto',last_d.cubierto_por is not null);
  end if;
  return jsonb_build_object('status','stale');
 end if;
 dest:=coalesce(t.estado,'recibido');
 if changing_data and (dest in ('enviado','en_camino','entregado') or dest='preparando' and p_estado='preparando') then return jsonb_build_object('status','review');end if;
 if p_rol='alumna' and dest not in ('recibido','envio_pago_pendiente','envio_pago_informado') then return jsonb_build_object('status','review');end if;
 if new_proof and (dest not in ('recibido','envio_pago_pendiente','envio_pago_informado') or p_estado<>'envio_pago_informado' or p_reviewed) then return jsonb_build_object('status','invalid');end if;
 if p_estado='envio_pago_informado' and not changing_data then return jsonb_build_object('status','invalid');end if;
 if not new_proof and proof.key is not null and p_rol='alumna' then
  if proof.fuente='datos' and (last_d.owner_id is distinct from owner or last_d.sale_id is distinct from s) then return jsonb_build_object('status','review');end if;
  if proof.fuente='legacy' and not exists(select 1 from public.reto_whop_envio_comprobantes where payment_id=pay and sale_id=s and owner_id=owner and report_revision=proof.revision) then return jsonb_build_object('status','review');end if;
 end if;
 next_key:=case when new_proof then p_key else proof.key end;
 next_digest:=case when new_proof then p_digest else proof.digest end;
 next_mime:=case when new_proof then p_mime else proof.mime end;
 if p_estado='envio_pago_informado' and next_key is null and cubierto_por is null then return jsonb_build_object('status','review');end if;
 if next_key is not null and not exists(select 1 from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name=next_key) then return jsonb_build_object('status','review');end if;
 has_data:=last_d.payment_id is not null;
 needs_review:=p_estado in ('preparando','enviado','en_camino') and p_estado is distinct from dest;
 if needs_review and (changing_data or not has_data or (cubierto_por is null and (proof.key is null or (not proof.revisado and not p_reviewed)))) then return jsonb_build_object('status','review');end if;
 if p_reviewed and (p_rol<>'admin' or not needs_review or cubierto_por is not null or proof.key is null or proof.revisado or changing_data) then return jsonb_build_object('status','invalid');end if;
 if p_estado='entregado' and dest not in ('listo_para_retirar','enviado','en_camino','entregado') then return jsonb_build_object('status','review');end if;
 enlace:=case when p_estado<>'envio_pago_pendiente' then null when p_link_supplied then p_enlace else t.enlace_pago_envio end;
 if not changing_data and dest=p_estado and t.enlace_pago_envio is not distinct from enlace then return jsonb_build_object('status','invalid');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_rol),false) or (p_rol='alumna' and not coalesce(public.reto_business_eligible(p_actor),false)) then return jsonb_build_object('status','denied');end if;
 -- Reuse the original proof without rewriting history, but data changes
 -- invalidate its review; acknowledgment always addresses current details.
 begin
  if p_reviewed then
   if proof.fuente='datos' then update public.reto_whop_envio_datos set proof_revisado_at=statement_timestamp(),proof_revisado_por=p_actor where payment_id=pay and revision=proof.revision and proof_revisado_at is null;
   else update public.reto_whop_envio_comprobantes set reviewed_at=statement_timestamp(),reviewed_by=p_actor where payment_id=pay and report_revision=proof.revision and reviewed_at is null;end if;
  end if;
  if t.payment_id is null then
   insert into public.reto_whop_pedido_seguimiento(payment_id,estado,revision,paid_at,physical_pairs,actualizado_por,enlace_pago_envio)
   values(pay,p_estado,1,p_paid_at,ordered,p_actor,enlace) returning revision,actualizado_at into r,momento;
  else
   update public.reto_whop_pedido_seguimiento set estado=p_estado,revision=revision+1,actualizado_at=statement_timestamp(),actualizado_por=p_actor,enlace_pago_envio=enlace
   where payment_id=pay and revision=p_expected returning revision,actualizado_at into r,momento;
  end if;
  if r is null then raise exception 'shipping CAS not saved';end if;
  if changing_data then
   insert into public.reto_whop_envio_datos(payment_id,revision,sale_id,owner_id,datos,origen,actor_id,actor_role,proof_key,proof_nuevo,proof_digest,proof_mime,cubierto_por,cubierto_at)
   values(pay,r,s,owner,p_datos,p_origen,p_actor,p_rol,next_key,new_proof,next_digest,next_mime,cubierto_por,cubierto_at);
  end if;
 exception when raise_exception then return jsonb_build_object('status','review');end;
 return jsonb_build_object('status','saved','id',p_id,'estado',p_estado,'revision',r,'actualizadoAt',momento,'enlacePagoEnvio',enlace,
 'comprobanteDisponible',next_key is not null,'comprobanteRevisado',case when changing_data then false else coalesce(proof.revisado,false) or p_reviewed end,
 'envioRevision',case when changing_data then r else coalesce(last_d.revision,0) end,'envioOrigen',case when changing_data then p_origen else last_d.origen end,'envioCubierto',cubierto_por is not null);
end $$;

create function public.leer_reto_envio_comprobante_admin_v3(p_actor uuid,p_session uuid,p_payment text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r record;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','not_found');end if;
 select * into r from public.reto_envio_proof_actual(p_payment);
 if r.key is null then return jsonb_build_object('status','not_found');end if;
 return jsonb_build_object('status','ready','key',r.key,'digest',r.digest,'mime',r.mime);
end $$;

-- The student may re-open only the proof assigned to her exact verified sale.
create function public.leer_reto_envio_comprobante_alumna_v3(p_actor uuid,p_session uuid,p_sale_id uuid,p_pairs text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare i public.reto_whop_sales_imports%rowtype; r record; d public.reto_whop_envio_datos%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_sale_id is null or not public.reto_pedido_valid_pairs(p_pairs,300) then return jsonb_build_object('status','not_found');end if;
 select imp.* into i from public.reto_whop_sales_imports imp where imp.sale_id=p_sale_id and imp.owner_id=p_actor and not imp.is_test;
 if i.payment_id is null or not exists(select 1 from public.reto_pedido_atribucion(i.payment_id,p_pairs)a where a.sale_id=p_sale_id and a.owner_id=p_actor) then return jsonb_build_object('status','denied');end if;
 select * into r from public.reto_envio_proof_actual(i.payment_id);
 if r.key is null then return jsonb_build_object('status','not_found');end if;
 if r.fuente='datos' then
  if not exists(select 1 from public.reto_whop_envio_datos q where q.payment_id=i.payment_id and q.revision=r.revision and q.sale_id=p_sale_id and q.owner_id=p_actor) then return jsonb_build_object('status','denied');end if;
 elsif not exists(select 1 from public.reto_whop_envio_comprobantes c where c.payment_id=i.payment_id and c.report_revision=r.revision and c.sale_id=p_sale_id and c.owner_id=p_actor) then return jsonb_build_object('status','denied');end if;
 return jsonb_build_object('status','ready','key',r.key,'digest',r.digest,'mime',r.mime);
end $$;
revoke all on function public.reto_envio_datos_validos(jsonb),public.reto_envio_proof_actual(text),public.reto_envio_archivo_valido(text,text,text,text,integer),public.leer_reto_pedidos_seguimiento_admin_v3(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v3(uuid,uuid,text[]),public.leer_reto_envio_datos_detalle(uuid,uuid,text,text,text[]),public.guardar_reto_envio_datos_v3(uuid,uuid,text,text,integer,text,timestamptz,text[],boolean,text,boolean,jsonb,text,text,text,text,boolean),public.leer_reto_envio_comprobante_admin_v3(uuid,uuid,text),public.leer_reto_envio_comprobante_alumna_v3(uuid,uuid,uuid,text[]) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_pedidos_seguimiento_admin_v3(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v3(uuid,uuid,text[]),public.leer_reto_envio_datos_detalle(uuid,uuid,text,text,text[]),public.guardar_reto_envio_datos_v3(uuid,uuid,text,text,integer,text,timestamptz,text[],boolean,text,boolean,jsonb,text,text,text,text,boolean),public.leer_reto_envio_comprobante_admin_v3(uuid,uuid,text),public.leer_reto_envio_comprobante_alumna_v3(uuid,uuid,uuid,text[]) to service_role;
commit;
