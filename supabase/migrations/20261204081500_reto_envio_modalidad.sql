-- Explicit immutable shipping recipient choice for an attributed physical order.
-- Historical rows remain NULL. No updates to payments, ledger, Whop or stock.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

alter table public.reto_whop_pedido_seguimiento
 add column modalidad text,
 add column modalidad_owner uuid,
 add column modalidad_sale uuid unique references public.reto_business_sales(id) on delete restrict,
 add column modalidad_at timestamptz,
 add column modalidad_revision integer,
 add constraint reto_modalidad_explicit check(
 (modalidad is null and modalidad_owner is null and modalidad_sale is null and modalidad_at is null and modalidad_revision is null)
 or (modalidad is not null and modalidad in ('vendedora','clienta') and modalidad_owner is not null and modalidad_sale is not null and modalidad_at is not null and modalidad_revision between 1 and revision)
 );

create function public.elegir_reto_envio_modalidad(p_actor uuid,p_session uuid,p_id uuid,p_expected integer,p_modalidad text,p_paid_at timestamptz,p_pairs text[])
 returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.reto_whop_sales_imports%rowtype; t public.reto_whop_pedido_seguimiento%rowtype; ordered text[]; pay text; dest text; link text; r integer; stamp timestamptz; d public.reto_whop_envio_datos%rowtype; proof record; has_proof boolean; covered boolean;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_id is null or p_expected is null or p_expected not between 0 and 999999998 or p_modalidad is null or p_modalidad not in('vendedora','clienta') or p_paid_at is null or p_paid_at>statement_timestamp()+interval '1 minute' or not public.reto_pedido_valid_pairs(p_pairs,100) then return jsonb_build_object('status','invalid');end if;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if exists(select 1 from unnest(ordered)v where split_part(v,':',1) in ('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg')) then return jsonb_build_object('status','review');end if;
 select imp.* into i from public.reto_whop_sales_imports imp where imp.sale_id=p_id and imp.owner_id=p_actor and not imp.is_test;
 pay:=i.payment_id;if pay is null then return jsonb_build_object('status','denied');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||pay,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=pay for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=pay for share;
 if public.reto_pedido_risk(pay) or not exists(select 1 from public.reto_pedido_atribucion(pay,ordered)a where a.owner_id=p_actor and a.sale_id=p_id) then return jsonb_build_object('status','review');end if;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=pay for update;
 if t.payment_id is not null and (t.paid_at is distinct from p_paid_at or t.physical_pairs is distinct from ordered) then return jsonb_build_object('status','review');end if;
 select * into d from public.reto_whop_envio_datos where payment_id=pay order by revision desc limit 1;
 select * into proof from public.reto_envio_proof_actual(pay);
 if d.payment_id is not null and (d.owner_id is distinct from p_actor or d.sale_id is distinct from p_id) then return jsonb_build_object('status','review');end if;
 if proof.key is not null and not (case when proof.fuente='datos' then exists(select 1 from public.reto_whop_envio_datos e where payment_id=pay and revision=proof.revision and sale_id=p_id and owner_id=p_actor) else exists(select 1 from public.reto_whop_envio_comprobantes e where payment_id=pay and report_revision=proof.revision and sale_id=p_id and owner_id=p_actor) end) then return jsonb_build_object('status','review');end if;
 has_proof:=proof.key is not null;covered:=d.cubierto_por is not null;
 if t.modalidad is not null then
  if t.modalidad is distinct from p_modalidad or t.modalidad_owner is distinct from p_actor or t.modalidad_sale is distinct from p_id or t.modalidad_revision is distinct from p_expected+1 or t.revision is distinct from p_expected+1 then return jsonb_build_object('status','stale');end if;
  return jsonb_build_object('status','saved','id',p_id,'estado',t.estado,'revision',t.revision,'actualizadoAt',t.actualizado_at,'enlacePagoEnvio',t.enlace_pago_envio,'modalidad',t.modalidad,'comprobanteDisponible',has_proof,'comprobanteRevisado',coalesce(proof.revisado,false),'envioRevision',coalesce(d.revision,0),'envioOrigen',d.origen,'envioCubierto',covered);
 end if;
 if coalesce(t.revision,0)<>p_expected then return jsonb_build_object('status','stale');end if;
 if coalesce(t.estado,'recibido') not in('recibido','envio_pago_pendiente','envio_pago_informado') or (p_modalidad='vendedora' and (t.estado='envio_pago_informado' or d.payment_id is not null or has_proof or exists(select 1 from public.reto_whop_envio_comprobantes where payment_id=pay))) then return jsonb_build_object('status','review');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 dest:=case when p_modalidad='vendedora' then 'recibido' else coalesce(t.estado,'recibido') end;
 link:=case when dest='envio_pago_pendiente' then t.enlace_pago_envio else null end;
 if t.payment_id is null then
  insert into public.reto_whop_pedido_seguimiento(payment_id,estado,revision,paid_at,physical_pairs,actualizado_por,enlace_pago_envio,modalidad,modalidad_owner,modalidad_sale,modalidad_at,modalidad_revision)
  values(pay,dest,1,p_paid_at,ordered,p_actor,link,p_modalidad,p_actor,p_id,statement_timestamp(),1) returning revision,actualizado_at into r,stamp;
 else
  update public.reto_whop_pedido_seguimiento set estado=dest,revision=revision+1,actualizado_at=statement_timestamp(),actualizado_por=p_actor,enlace_pago_envio=link,modalidad=p_modalidad,modalidad_owner=p_actor,modalidad_sale=p_id,modalidad_at=statement_timestamp(),modalidad_revision=revision+1
   where payment_id=pay and revision=p_expected and modalidad is null returning revision,actualizado_at into r,stamp;
 end if;
 if r is null then return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','saved','id',p_id,'estado',dest,'revision',r,'actualizadoAt',stamp,'enlacePagoEnvio',link,'modalidad',p_modalidad,'comprobanteDisponible',has_proof,'comprobanteRevisado',coalesce(proof.revisado,false),'envioRevision',coalesce(d.revision,0),'envioOrigen',d.origen,'envioCubierto',covered);
end $$;

create or replace function public.reto_envio_legacy_proof_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from public.reto_whop_envio_datos where payment_id=new.payment_id) or exists(select 1 from public.reto_whop_pedido_seguimiento where payment_id=new.payment_id and modalidad='vendedora') then raise exception 'shipping details must be reported together with receipt';end if;
 return new;
end $$;

create or replace function public.reto_envio_comprobante_guard()
returns trigger language plpgsql set search_path='' as $$
declare proof record; d record;
begin
 if tg_op='UPDATE' and old.modalidad is not null and (old.modalidad,old.modalidad_owner,old.modalidad_sale,old.modalidad_at,old.modalidad_revision) is distinct from (new.modalidad,new.modalidad_owner,new.modalidad_sale,new.modalidad_at,new.modalidad_revision) then raise exception 'shipping mode immutable';end if;
 if new.modalidad='vendedora' then
  if new.estado in('envio_pago_pendiente','envio_pago_informado') or new.enlace_pago_envio is not null then raise exception 'seller shipping does not report payment';end if;
  if public.reto_pedido_risk(new.payment_id) or not exists(select 1 from public.reto_pedido_atribucion(new.payment_id,new.physical_pairs)a where a.owner_id=new.modalidad_owner and a.sale_id=new.modalidad_sale) then raise exception 'shipping attribution requires review';end if;
  if new.estado in('enviado','en_camino') and (tg_op='INSERT' or old.estado not in('preparando','enviado','en_camino')) then raise exception 'prepare seller shipping first';end if;
 end if;
 if new.modalidad is distinct from 'vendedora' and new.estado in ('preparando','enviado','en_camino') and (tg_op='INSERT' or old.estado is distinct from new.estado) then
  select * into d from public.reto_whop_envio_datos where payment_id=new.payment_id order by revision desc limit 1;
  select * into proof from public.reto_envio_proof_actual(new.payment_id);
  if d.payment_id is null or not public.reto_envio_datos_validos(d.datos) or (d.cubierto_por is null and (proof.key is null or not proof.revisado
  or not exists(select 1 from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name=proof.key))) then raise exception 'shipping data and reviewed receipt required';end if;
 elsif new.estado='entregado' and (tg_op='INSERT' or old.estado not in ('listo_para_retirar','enviado','en_camino','entregado')) then
  raise exception 'shipping or pickup must be recorded before delivery';
 end if;
 return new;
end $$;

create or replace function public.guardar_reto_envio_datos_v3(p_actor uuid,p_session uuid,p_rol text,p_id text,p_expected integer,p_estado text,p_paid_at timestamptz,p_pairs text[],p_link_supplied boolean,p_enlace text,p_reviewed boolean,p_datos jsonb,p_origen text,p_digest text,p_key text,p_mime text,p_cubierto boolean)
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
 if t.modalidad='vendedora' and (p_rol<>'admin' or not exists(select 1 from public.reto_pedido_atribucion(pay,ordered)a where a.owner_id=t.modalidad_owner and a.sale_id=t.modalidad_sale) or changing_data or new_proof or p_cubierto is not null or p_reviewed or p_estado in('envio_pago_pendiente','envio_pago_informado') or p_enlace is not null) then return jsonb_build_object('status','review');end if;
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
   return jsonb_build_object('status','saved','id',p_id,'estado',t.estado,'revision',t.revision,'actualizadoAt',t.actualizado_at,'enlacePagoEnvio',t.enlace_pago_envio,'comprobanteDisponible',last_d.proof_key is not null,'comprobanteRevisado',last_d.proof_revisado_at is not null,'envioRevision',last_d.revision,'envioOrigen',last_d.origen,'envioCubierto',last_d.cubierto_por is not null,'modalidad',t.modalidad);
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
 if t.modalidad is distinct from 'vendedora' and needs_review and (changing_data or not has_data or (cubierto_por is null and (proof.key is null or (not proof.revisado and not p_reviewed)))) then return jsonb_build_object('status','review');end if;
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
 'envioRevision',case when changing_data then r else coalesce(last_d.revision,0) end,'envioOrigen',case when changing_data then p_origen else last_d.origen end,'envioCubierto',cubierto_por is not null,'modalidad',t.modalidad);
end $$;


create function public.leer_reto_pedidos_seguimiento_admin_v4(p_actor uuid,p_session uuid,p_orders jsonb)
returns table(payment_id text,estado text,revision integer,actualizado_at timestamptz,fecha timestamptz,bloqueado boolean,afiliada_nombre text,afiliada_whatsapp text,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean,comprobante_revisado boolean,envio_revision integer,envio_origen text,envio_cubierto boolean,envio_modalidad text)
language sql stable security definer set search_path='' as $$
 select v.*,t.modalidad from public.leer_reto_pedidos_seguimiento_admin_v3(p_actor,p_session,p_orders)v left join public.reto_whop_pedido_seguimiento t on t.payment_id=v.payment_id
$$;

create function public.leer_reto_mis_pedidos_v4(p_actor uuid,p_session uuid,p_pairs text[])
returns table(id uuid,fecha date,estado text,revision integer,actualizado_at timestamptz,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean,envio_revision integer,envio_origen text,envio_cubierto boolean,envio_modalidad text)
language sql stable security definer set search_path='' as $$
 select v.*,t.modalidad from public.leer_reto_mis_pedidos_v3(p_actor,p_session,p_pairs)v left join public.reto_whop_pedido_seguimiento t on t.modalidad_sale=v.id and t.modalidad_owner=p_actor
$$;

create function public.leer_reto_envio_datos_detalle_v4(p_actor uuid,p_session uuid,p_rol text,p_id text,p_pairs text[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare x jsonb; mode text;
begin
 x:=public.leer_reto_envio_datos_detalle(p_actor,p_session,p_rol,p_id,p_pairs);
 if x->>'status' is distinct from 'ready' then return x;end if;
 select t.modalidad into mode from public.reto_whop_pedido_seguimiento t where t.payment_id=x->>'payment_id' and (p_rol='admin' or (t.modalidad_owner=p_actor and t.modalidad_sale::text=p_id));
 return x||jsonb_build_object('modalidad',mode);
end $$;

revoke all on function public.elegir_reto_envio_modalidad(uuid,uuid,uuid,integer,text,timestamptz,text[]),public.leer_reto_pedidos_seguimiento_admin_v4(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v4(uuid,uuid,text[]),public.leer_reto_envio_datos_detalle_v4(uuid,uuid,text,text,text[]) from public,anon,authenticated,service_role;
grant execute on function public.elegir_reto_envio_modalidad(uuid,uuid,uuid,integer,text,timestamptz,text[]),public.leer_reto_pedidos_seguimiento_admin_v4(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v4(uuid,uuid,text[]),public.leer_reto_envio_datos_detalle_v4(uuid,uuid,text,text,text[]) to service_role;
commit;
