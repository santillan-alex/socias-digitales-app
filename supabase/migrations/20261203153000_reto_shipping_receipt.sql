-- Private, operational shipping-payment evidence only. No payment, commission,
-- sales ledger, stock, Whop operation, ranking or automatic shipment.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('reto-envio-comprobantes','reto-envio-comprobantes',false,3145728,array['image/webp'])
on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='reto-envio-comprobantes' and public=false and file_size_limit=3145728 and allowed_mime_types=array['image/webp']) then raise exception 'private receipt bucket inconsistent';end if;
end$$;
create policy "Reto shipping receipt service only" on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'reto-envio-comprobantes') with check(bucket_id<>'reto-envio-comprobantes');

create table public.reto_whop_envio_comprobantes(
 payment_id text not null references public.reto_whop_pedido_seguimiento(payment_id) on delete restrict,
 sale_id uuid not null references public.reto_business_sales(id) on delete restrict,
 owner_id uuid not null,
 report_revision integer not null check(report_revision between 1 and 999999999),
 digest text not null check(digest~'^[a-f0-9]{64}$'),
 proof_key text not null unique check(proof_key=owner_id::text||'/'||sale_id::text||'/'||report_revision::text||'/'||digest||'.webp'),
 created_at timestamptz not null default statement_timestamp(),
 reviewed_at timestamptz,
 reviewed_by uuid,
 primary key(payment_id,report_revision),
 unique(sale_id,report_revision),
 check((reviewed_at is null)=(reviewed_by is null)),
 check(reviewed_at is null or reviewed_at>=created_at)
);
alter table public.reto_whop_envio_comprobantes enable row level security;
revoke all on public.reto_whop_envio_comprobantes from public,anon,authenticated,service_role;

-- Protect review even if an older admin client still calls the legacy RPC.
-- A reviewed receipt remains in history; a new report revision supersedes it.
create function public.reto_envio_comprobante_guard()
returns trigger language plpgsql set search_path='' as $$
declare latest public.reto_whop_envio_comprobantes%rowtype;
begin
 if tg_op='UPDATE' and new.estado in ('preparando','listo_para_retirar','enviado','en_camino','entregado') then
  select * into latest from public.reto_whop_envio_comprobantes e where e.payment_id=new.payment_id order by report_revision desc limit 1;
  if (latest.payment_id is not null and latest.reviewed_at is null) or (old.estado='envio_pago_informado' and latest.payment_id is null) then raise exception 'shipping receipt review required';end if;
 end if;
 return new;
end $$;
create trigger reto_envio_comprobante_guard before update on public.reto_whop_pedido_seguimiento for each row execute function public.reto_envio_comprobante_guard();

-- Only the confirmed current owner is permitted to resolve the provider
-- payment internally. No buyer, foreign owner or payment ID crosses the UI.
create function public.leer_reto_envio_pago_target(p_actor uuid,p_session uuid,p_sale_id uuid,p_expected integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare i public.reto_whop_sales_imports%rowtype; t public.reto_whop_pedido_seguimiento%rowtype; existing public.reto_whop_envio_comprobantes%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_sale_id is null or p_expected is null or p_expected not between 0 and 999999998 then return jsonb_build_object('status','invalid');end if;
 select imp.* into i from public.reto_whop_sales_imports imp join public.reto_business_sales s on s.id=imp.sale_id and s.owner_id=imp.owner_id
 where s.id=p_sale_id and s.owner_id=p_actor and s.edition='2026-12' and not s.is_test and not imp.is_test and s.origin='whop' and s.provider='whop' and s.state='approved';
 if i.payment_id is null or not exists(select 1 from public.reto_pedido_atribucion(i.payment_id,array[i.product_id||':'||i.variant_id]) a where a.owner_id=p_actor and a.sale_id=p_sale_id) then return jsonb_build_object('status','denied');end if;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=i.payment_id;
 if coalesce(t.revision,0)=p_expected and coalesce(t.estado,'recibido') in ('recibido','envio_pago_pendiente') then null;
 elsif t.estado='envio_pago_informado' and t.revision=p_expected+1 then
  select * into existing from public.reto_whop_envio_comprobantes where payment_id=i.payment_id and report_revision=t.revision and sale_id=p_sale_id and owner_id=p_actor;
  if existing.payment_id is null then return jsonb_build_object('status','stale');end if;
 else return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','ready','payment_id',i.payment_id,'pair',i.product_id||':'||i.variant_id,'existing_digest',existing.digest);
end $$;

-- Atomic CAS + proof metadata. Current paid/pair read comes from Whop on the
-- server; the exact eligible import and risk are rechecked in SQL.
create function public.informar_reto_pago_envio_comprobante(p_actor uuid,p_session uuid,p_sale_id uuid,p_expected integer,p_paid_at timestamptz,p_pairs text[],p_digest text,p_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.reto_whop_sales_imports%rowtype; t public.reto_whop_pedido_seguimiento%rowtype; existing public.reto_whop_envio_comprobantes%rowtype; ordered text[]; r integer; momento timestamptz;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_sale_id is null or p_expected is null or p_expected not between 0 and 999999998 or p_paid_at is null or p_paid_at>statement_timestamp()+interval '1 minute'
 or not public.reto_pedido_valid_pairs(p_pairs,100) or p_digest is null or p_digest!~'^[a-f0-9]{64}$'
 or p_key is distinct from p_actor::text||'/'||p_sale_id::text||'/'||(p_expected+1)::text||'/'||p_digest||'.webp' then return jsonb_build_object('status','invalid');end if;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if exists(select 1 from unnest(ordered)v where split_part(v,':',1) in ('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg')) then return jsonb_build_object('status','review');end if;
 select imp.* into i from public.reto_whop_sales_imports imp join public.reto_business_sales s on s.id=imp.sale_id and s.owner_id=imp.owner_id
 where s.id=p_sale_id and s.owner_id=p_actor and s.edition='2026-12' and not s.is_test and not imp.is_test and s.origin='whop' and s.provider='whop' and s.state='approved';
 if i.payment_id is null then return jsonb_build_object('status','denied');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||i.payment_id,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=i.payment_id for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=i.payment_id for share;
 if not exists(select 1 from public.reto_pedido_atribucion(i.payment_id,ordered) a where a.owner_id=p_actor and a.sale_id=p_sale_id)
 or public.reto_pedido_risk(i.payment_id) then return jsonb_build_object('status','review');end if;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=i.payment_id for update;
 if t.payment_id is not null and (t.paid_at is distinct from p_paid_at or t.physical_pairs is distinct from ordered) then return jsonb_build_object('status','review');end if;
 if not exists(select 1 from storage.objects where bucket_id='reto-envio-comprobantes' and name=p_key) then return jsonb_build_object('status','proof_missing');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if t.estado='envio_pago_informado' and t.revision=p_expected+1 then
  select * into existing from public.reto_whop_envio_comprobantes where payment_id=i.payment_id and report_revision=t.revision and sale_id=p_sale_id and owner_id=p_actor;
  if existing.proof_key=p_key and existing.digest=p_digest then return jsonb_build_object('status','saved','id',p_sale_id,'estado',t.estado,'revision',t.revision,'actualizadoAt',t.actualizado_at,'enlacePagoEnvio',null,'comprobanteDisponible',true);end if;
  return jsonb_build_object('status','stale');
 end if;
 if coalesce(t.revision,0)<>p_expected or coalesce(t.estado,'recibido') not in ('recibido','envio_pago_pendiente') then return jsonb_build_object('status','stale');end if;
 if t.payment_id is null then
  insert into public.reto_whop_pedido_seguimiento(payment_id,estado,revision,paid_at,physical_pairs,actualizado_por,enlace_pago_envio)
  values(i.payment_id,'envio_pago_informado',1,p_paid_at,ordered,p_actor,null) returning revision,actualizado_at into r,momento;
 else
  update public.reto_whop_pedido_seguimiento set estado='envio_pago_informado',revision=revision+1,actualizado_at=statement_timestamp(),actualizado_por=p_actor,enlace_pago_envio=null
  where payment_id=i.payment_id and revision=p_expected returning revision,actualizado_at into r,momento;
 end if;
 if r is null then return jsonb_build_object('status','stale');end if;
 insert into public.reto_whop_envio_comprobantes(payment_id,sale_id,owner_id,report_revision,digest,proof_key) values(i.payment_id,p_sale_id,p_actor,r,p_digest,p_key);
 return jsonb_build_object('status','saved','id',p_sale_id,'estado','envio_pago_informado','revision',r,'actualizadoAt',momento,'enlacePagoEnvio',null,'comprobanteDisponible',true);
end $$;

create function public.leer_reto_pedidos_seguimiento_admin_v2(p_actor uuid,p_session uuid,p_orders jsonb)
returns table(payment_id text,estado text,revision integer,actualizado_at timestamptz,fecha timestamptz,bloqueado boolean,afiliada_nombre text,afiliada_whatsapp text,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean,comprobante_revisado boolean)
language sql stable security definer set search_path='' as $$
 select p.*,(r.payment_id is not null),(r.reviewed_at is not null)
 from public.leer_reto_pedidos_seguimiento_admin(p_actor,p_session,p_orders) p
 left join lateral(select e.payment_id,e.reviewed_at from public.reto_whop_envio_comprobantes e where e.payment_id=p.payment_id order by e.report_revision desc limit 1)r on true
$$;

create function public.leer_reto_mis_pedidos_v2(p_actor uuid,p_session uuid,p_pairs text[])
returns table(id uuid,fecha date,estado text,revision integer,actualizado_at timestamptz,producto_titulo text,enlace_pago_envio text,comprobante_disponible boolean)
language sql stable security definer set search_path='' as $$
 select p.*,exists(select 1 from public.reto_whop_envio_comprobantes e where e.sale_id=p.id and e.owner_id=p_actor)
 from public.leer_reto_mis_pedidos(p_actor,p_session,p_pairs) p
$$;

-- Flor explicitly acknowledges the latest private evidence before continuing.
-- A subtransaction rolls back the acknowledgement if the original CAS fails.
create function public.guardar_reto_pedido_seguimiento_v2(p_actor uuid,p_session uuid,p_payment text,p_expected integer,p_estado text,p_paid_at timestamptz,p_pairs text[],p_link_supplied boolean,p_enlace text,p_reviewed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.reto_whop_pedido_seguimiento%rowtype; latest public.reto_whop_envio_comprobantes%rowtype; result jsonb; avanzar boolean;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_expected is null or p_expected not between 0 and 999999998 or p_reviewed is null or p_estado='envio_pago_informado' then return jsonb_build_object('status','invalid');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||p_payment,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=p_payment for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=p_payment for share;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=p_payment for update;
 if coalesce(t.revision,0)<>p_expected then return jsonb_build_object('status','stale');end if;
 select * into latest from public.reto_whop_envio_comprobantes where payment_id=p_payment order by report_revision desc limit 1 for update;
 avanzar:=p_estado in ('preparando','listo_para_retirar','enviado','en_camino','entregado');
 if avanzar and ((latest.payment_id is not null and latest.reviewed_at is null) or (t.estado='envio_pago_informado' and latest.payment_id is null)) then
  if latest.payment_id is null or not p_reviewed or not exists(select 1 from storage.objects where bucket_id='reto-envio-comprobantes' and name=latest.proof_key) then return jsonb_build_object('status','review');end if;
 elsif p_reviewed then return jsonb_build_object('status','invalid');end if;
 begin
  if p_reviewed then update public.reto_whop_envio_comprobantes set reviewed_at=statement_timestamp(),reviewed_by=p_actor where payment_id=p_payment and report_revision=latest.report_revision and reviewed_at is null;end if;
  result:=public.guardar_reto_pedido_seguimiento(p_actor,p_session,p_payment,p_expected,p_estado,p_paid_at,p_pairs,p_link_supplied,p_enlace);
  if result->>'status' is distinct from 'saved' then raise exception 'receipt CAS not saved' using errcode='P0001';end if;
 exception when raise_exception then
  if result is not null and result->>'status' is distinct from 'saved' then return result;end if;
  return jsonb_build_object('status','review');
 end;
 return result||jsonb_build_object('comprobanteDisponible',latest.payment_id is not null,'comprobanteRevisado',latest.reviewed_at is not null or p_reviewed);
end $$;

create function public.leer_reto_envio_comprobante_admin(p_actor uuid,p_session uuid,p_payment text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.reto_whop_envio_comprobantes%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','not_found');end if;
 select * into r from public.reto_whop_envio_comprobantes where payment_id=p_payment order by report_revision desc limit 1;
 if r.payment_id is null then return jsonb_build_object('status','not_found');end if;
 return jsonb_build_object('status','ready','key',r.proof_key,'digest',r.digest,'owner_id',r.owner_id,'sale_id',r.sale_id,'revision',r.report_revision);
end $$;

revoke all on function public.reto_envio_comprobante_guard(),public.leer_reto_envio_pago_target(uuid,uuid,uuid,integer),public.informar_reto_pago_envio_comprobante(uuid,uuid,uuid,integer,timestamptz,text[],text,text),public.leer_reto_pedidos_seguimiento_admin_v2(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v2(uuid,uuid,text[]),public.guardar_reto_pedido_seguimiento_v2(uuid,uuid,text,integer,text,timestamptz,text[],boolean,text,boolean),public.leer_reto_envio_comprobante_admin(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_envio_pago_target(uuid,uuid,uuid,integer),public.informar_reto_pago_envio_comprobante(uuid,uuid,uuid,integer,timestamptz,text[],text,text),public.leer_reto_pedidos_seguimiento_admin_v2(uuid,uuid,jsonb),public.leer_reto_mis_pedidos_v2(uuid,uuid,text[]),public.guardar_reto_pedido_seguimiento_v2(uuid,uuid,text,integer,text,timestamptz,text[],boolean,text,boolean),public.leer_reto_envio_comprobante_admin(uuid,uuid,text) to service_role;

-- A new report always needs private evidence. Preserve old behavior until the
-- new schema is applied, then deny legacy no-proof reports without changing
-- existing evidence or shipment states.
create or replace function public.informar_reto_pago_envio(p_actor uuid,p_session uuid,p_sale_id uuid,p_expected integer)
returns jsonb language sql security definer set search_path='' as $$select jsonb_build_object('status','review')$$;
commit;
