-- Proposed additive private delivery capability; do not expose through Data API.
-- Never modify Whop, payments, sales, stock, commission or ranking. Existing
-- recipient/receipt review remains the sole path to real fulfillment.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_whop_envio_cliente_solicitudes(
 id uuid primary key,
 payment_id text not null unique references public.reto_whop_pedido_seguimiento(payment_id) on delete restrict,
 sale_id uuid not null unique references public.reto_business_sales(id) on delete restrict,
 owner_id uuid not null references public.perfiles(id) on delete restrict,
 order_revision integer not null check(order_revision between 1 and 999999998),
 paid_at timestamptz not null,
 physical_pairs text[] not null check(public.reto_pedido_valid_pairs(physical_pairs,100)),
 provider_digest text not null check(provider_digest~'^[a-f0-9]{64}$'),
 revision integer not null default 0 check(revision between 0 and 2),
 datos jsonb check(datos is null or public.reto_envio_datos_validos(datos)),
 datos_at timestamptz,
 proof_key text unique,
 proof_digest text check(proof_digest is null or proof_digest~'^[a-f0-9]{64}$'),
 proof_mime text check(proof_mime is null or proof_mime in('image/webp','application/pdf')),
 proof_at timestamptz,
 created_at timestamptz not null default statement_timestamp(),
 adopted_at timestamptz,
 adopted_by uuid references public.perfiles(id) on delete restrict,
 adopted_revision integer,
 retention_started_at timestamptz,
 retention_claim uuid,
 retention_lease_until timestamptz,
 check((retention_claim is null)=(retention_lease_until is null)),
 check(retention_claim is null or retention_started_at is not null),
 check((datos is null)=(datos_at is null)),
 check((proof_key is null)=(proof_digest is null) and (proof_key is null)=(proof_mime is null) and (proof_key is null)=(proof_at is null)),
 check((revision=0 and datos is null and proof_key is null) or (revision=1 and datos is not null and proof_key is null) or (revision=2 and datos is not null and proof_key is not null)),
 check(proof_at is null or proof_at>=datos_at),
 check((adopted_at is null and adopted_by is null and adopted_revision is null) or (adopted_at is not null and adopted_by is not null and adopted_revision=order_revision+1 and datos is not null))
);
create table public.reto_whop_envio_cliente_invitaciones(
 id uuid primary key,
 solicitud_id uuid not null references public.reto_whop_envio_cliente_solicitudes(id) on delete restrict,
 token_digest text not null unique check(token_digest~'^[a-f0-9]{64}$'),
 emitted_by uuid not null references public.perfiles(id) on delete restrict,
 emitted_at timestamptz not null default statement_timestamp(),
 expires_at timestamptz not null default statement_timestamp()+interval '48 hours',
 revoked_at timestamptz,
 consumed_at timestamptz,
 check(expires_at=emitted_at+interval '48 hours'),
 check(revoked_at is null or revoked_at>=emitted_at),
 check(consumed_at is null or consumed_at>=emitted_at)
);
create unique index reto_cliente_invite_one_active on public.reto_whop_envio_cliente_invitaciones(solicitud_id) where revoked_at is null and consumed_at is null;
create table public.reto_whop_envio_cliente_rate(scope text primary key check(scope in('global','ingress') or scope~'^[a-f0-9]{64}$' or scope~'^ingress:[a-f0-9]{64}$'),window_started timestamptz not null,n integer not null check(n between 0 and 120));
-- Sensitive staged data and hashes: nobody, including ordinary service role,
-- may read/write tables directly; only tightly scoped definer RPCs execute.
alter table public.reto_whop_envio_cliente_solicitudes enable row level security;
alter table public.reto_whop_envio_cliente_invitaciones enable row level security;
alter table public.reto_whop_envio_cliente_rate enable row level security;
revoke all on public.reto_whop_envio_cliente_solicitudes,public.reto_whop_envio_cliente_invitaciones,public.reto_whop_envio_cliente_rate from public,anon,authenticated,service_role;

create function public.reto_cliente_link_contexto_vigente(s public.reto_whop_envio_cliente_solicitudes)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(s.id is not null and s.adopted_at is null and s.retention_started_at is null and public.reto_business_eligible(s.owner_id)
 and not public.reto_pedido_risk(s.payment_id)
 and exists(select 1 from public.reto_pedido_atribucion(s.payment_id,s.physical_pairs)a where a.sale_id=s.sale_id and a.owner_id=s.owner_id)
 and exists(select 1 from public.reto_whop_pedido_seguimiento t where t.payment_id=s.payment_id and t.revision=s.order_revision and t.paid_at=s.paid_at and t.physical_pairs=s.physical_pairs
 and t.modalidad='clienta' and t.modalidad_sale=s.sale_id and t.modalidad_owner=s.owner_id and t.estado in('recibido','envio_pago_pendiente'))
 and not exists(select 1 from public.reto_whop_envio_datos d where d.payment_id=s.payment_id)
 and not exists(select 1 from public.reto_envio_proof_actual(s.payment_id)p where p.key is not null),false)
$$;
create function public.reto_cliente_link_archivo_valido(s uuid,k text,d text,m text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(s is not null and d~'^[a-f0-9]{64}$' and m in('image/webp','application/pdf')
 and k='cliente-link/'||s::text||'/'||d||case when m='image/webp' then '.webp' else '.pdf' end
 and exists(select 1 from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name=k),false)
$$;
-- Global + per-source ingress before multipart allocation. The source key
-- is a rotating server-keyed HMAC; SQL never receives an IP or bearer.
-- Global admission is checked BEFORE inserting a new source counter.
create function public.reservar_reto_envio_cliente_ingreso_v1(p_fuente text) returns boolean language plpgsql security definer set search_path='' as $$
declare w timestamptz:=date_trunc('minute',clock_timestamp());r public.reto_whop_envio_cliente_rate%rowtype;src public.reto_whop_envio_cliente_rate%rowtype;k text;
begin
 if p_fuente is null or p_fuente!~'^[a-f0-9]{64}$' then return false;end if;
 k:='ingress:'||p_fuente;
 insert into public.reto_whop_envio_cliente_rate(scope,window_started,n) values('ingress',w,0) on conflict(scope)do nothing;
 select * into r from public.reto_whop_envio_cliente_rate where scope='ingress' for update;
 if r.window_started>w or r.window_started=w and r.n>=120 then return false;end if;
 if r.window_started<w then delete from public.reto_whop_envio_cliente_rate where scope like 'ingress:%' and window_started<=w-interval '1 hour';end if;
 insert into public.reto_whop_envio_cliente_rate(scope,window_started,n) values(k,w,0) on conflict(scope)do nothing;
 select * into src from public.reto_whop_envio_cliente_rate where scope=k for update;
 if src.window_started>w or src.window_started=w and src.n>=20 then return false;end if;
 update public.reto_whop_envio_cliente_rate set n=case when window_started=w then n+1 else 1 end,window_started=w where scope in('ingress',k);
 return true;
end $$;
create function public.reservar_reto_envio_cliente_rate_v1(p_digest text) returns boolean language plpgsql security definer set search_path='' as $$
declare w timestamptz:=date_trunc('minute',clock_timestamp());k text[];r record;
begin
 if p_digest is null or p_digest!~'^[a-f0-9]{64}$' then return false;end if;
 k:=case when exists(select 1 from public.reto_whop_envio_cliente_invitaciones i where i.token_digest=p_digest) then array['global',p_digest] else array['global'] end;
 insert into public.reto_whop_envio_cliente_rate(scope,window_started,n) select v,w,0 from unnest(k)v order by v on conflict(scope)do nothing;
 for r in select scope,window_started,n from public.reto_whop_envio_cliente_rate where scope=any(k) order by scope for update loop
 if r.window_started>w or r.window_started=w and r.n>=(case when r.scope='global' then 120 else 12 end) then return false;end if;
 end loop;
 update public.reto_whop_envio_cliente_rate set n=case when window_started=w then n+1 else 1 end,window_started=w where scope=any(k);
 return cardinality(k)=2;
end $$;

create function public.emitir_reto_envio_cliente_link_v1(p_actor uuid,p_session uuid,p_sale uuid,p_expected integer,p_paid_at timestamptz,p_pairs text[],p_provider_digest text,p_token_digest text,p_solicitud uuid,p_invite uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.reto_whop_envio_cliente_solicitudes%rowtype;t public.reto_whop_pedido_seguimiento%rowtype;pay text;ordered text[];stamp timestamptz:=statement_timestamp(); exp timestamptz;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_sale is null or p_expected is null or p_expected not between 1 and 999999998 or p_paid_at is null or not public.reto_pedido_valid_pairs(p_pairs,100) or p_provider_digest is null or p_provider_digest!~'^[a-f0-9]{64}$' or p_token_digest is null or p_token_digest!~'^[a-f0-9]{64}$' or p_solicitud is null or p_invite is null then return jsonb_build_object('status','invalid');end if;
 select i.payment_id into pay from public.reto_whop_sales_imports i where i.sale_id=p_sale and i.owner_id=p_actor and not i.is_test;
 if pay is null then return jsonb_build_object('status','denied');end if;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if exists(select 1 from unnest(ordered)v where split_part(v,':',1) in('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg')) then return jsonb_build_object('status','review');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||pay,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=pay for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=pay for share;
 select * into t from public.reto_whop_pedido_seguimiento where payment_id=pay for update;
 if t.payment_id is null or t.revision<>p_expected or t.paid_at is distinct from p_paid_at or t.physical_pairs is distinct from ordered or t.modalidad is distinct from 'clienta' or t.modalidad_sale is distinct from p_sale or t.modalidad_owner is distinct from p_actor or t.estado not in('recibido','envio_pago_pendiente') then return jsonb_build_object('status','review');end if;
 select * into s from public.reto_whop_envio_cliente_solicitudes where payment_id=pay for update;
 if s.id is null then
  s.id:=p_solicitud;s.payment_id:=pay;s.sale_id:=p_sale;s.owner_id:=p_actor;s.order_revision:=p_expected;s.paid_at:=p_paid_at;s.physical_pairs:=ordered;s.provider_digest:=p_provider_digest;s.revision:=0;
  if not public.reto_cliente_link_contexto_vigente(s) then return jsonb_build_object('status','review');end if;
  insert into public.reto_whop_envio_cliente_solicitudes(id,payment_id,sale_id,owner_id,order_revision,paid_at,physical_pairs,provider_digest) values(s.id,pay,p_sale,p_actor,p_expected,p_paid_at,ordered,p_provider_digest) returning * into s;
 else
  if s.owner_id<>p_actor or s.sale_id<>p_sale or s.paid_at is distinct from p_paid_at or s.physical_pairs is distinct from ordered or s.revision=2 or s.adopted_at is not null or s.retention_started_at is not null then return jsonb_build_object('status','review');end if;
  if s.order_revision<>p_expected or s.provider_digest<>p_provider_digest then
   -- Only empty invitations may rebind to an exact newly verified snapshot.
   -- Never discard a staged recipient or proof to regenerate an old link.
   if s.revision<>0 or s.datos is not null or s.proof_key is not null then return jsonb_build_object('status','review');end if;
   s.order_revision:=p_expected;s.provider_digest:=p_provider_digest;
   if not public.reto_cliente_link_contexto_vigente(s) then return jsonb_build_object('status','review');end if;
   update public.reto_whop_envio_cliente_solicitudes set order_revision=p_expected,provider_digest=p_provider_digest where id=s.id returning * into s;
  elsif not public.reto_cliente_link_contexto_vigente(s) then return jsonb_build_object('status','review');end if;
 end if;
 update public.reto_whop_envio_cliente_invitaciones set revoked_at=stamp where solicitud_id=s.id and revoked_at is null and consumed_at is null;
 insert into public.reto_whop_envio_cliente_invitaciones(id,solicitud_id,token_digest,emitted_by) values(p_invite,s.id,p_token_digest,p_actor) returning expires_at into exp;
 return jsonb_build_object('status','ready','expiresAt',exp,'revision',s.revision);
end $$;
create function public.revocar_reto_envio_cliente_link_v1(p_actor uuid,p_session uuid,p_sale uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.reto_whop_envio_cliente_solicitudes%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) then return jsonb_build_object('status','denied');end if;
 select * into s from public.reto_whop_envio_cliente_solicitudes where sale_id=p_sale and owner_id=p_actor;
 if s.id is null then return jsonb_build_object('status','denied');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||s.payment_id,0));
 update public.reto_whop_envio_cliente_invitaciones set revoked_at=statement_timestamp() where solicitud_id=s.id and revoked_at is null;
 return jsonb_build_object('status','revoked');
end $$;

-- Internal context uses a digest, never a raw bearer. Public server response
-- deliberately projects only stage, not these exact private IDs/timestamps.
create function public.leer_reto_envio_cliente_contexto_v1(p_digest text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare i public.reto_whop_envio_cliente_invitaciones%rowtype;s public.reto_whop_envio_cliente_solicitudes%rowtype;
begin
 select * into i from public.reto_whop_envio_cliente_invitaciones where token_digest=p_digest and revoked_at is null and expires_at>statement_timestamp();
 if i.id is null then return jsonb_build_object('status','unavailable');end if;
 select * into s from public.reto_whop_envio_cliente_solicitudes where id=i.solicitud_id;
 if not public.reto_cliente_link_contexto_vigente(s) then return jsonb_build_object('status','unavailable');end if;
 return jsonb_build_object('status','ready','id',s.id,'paymentId',s.payment_id,'revision',s.revision,'orderRevision',s.order_revision,'paidAt',s.paid_at,'pairs',s.physical_pairs,'providerDigest',s.provider_digest,'proofDigest',s.proof_digest);
end $$;
create function public.guardar_reto_envio_cliente_v1(p_digest text,p_revision integer,p_paid_at timestamptz,p_pairs text[],p_provider_digest text,p_datos jsonb,p_key text,p_proof_digest text,p_mime text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare i public.reto_whop_envio_cliente_invitaciones%rowtype;s public.reto_whop_envio_cliente_solicitudes%rowtype;ordered text[];
begin
 if p_digest is null or p_digest!~'^[a-f0-9]{64}$' or p_revision is null or p_revision not between 0 and 2 or p_paid_at is null or not public.reto_pedido_valid_pairs(p_pairs,100) or p_provider_digest is null or p_provider_digest!~'^[a-f0-9]{64}$' or (p_datos is not null and not public.reto_envio_datos_validos(p_datos)) or ((p_key is null)<>(p_proof_digest is null)) or ((p_key is null)<>(p_mime is null)) or (p_datos is null and p_key is null) then return jsonb_build_object('status','invalid');end if;
 select * into i from public.reto_whop_envio_cliente_invitaciones where token_digest=p_digest and revoked_at is null and expires_at>statement_timestamp();
 if i.id is null then return jsonb_build_object('status','unavailable');end if;
 select * into s from public.reto_whop_envio_cliente_solicitudes where id=i.solicitud_id;
 if s.id is null then return jsonb_build_object('status','unavailable');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||s.payment_id,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=s.payment_id for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=s.payment_id for share;
 perform 1 from public.reto_whop_pedido_seguimiento where payment_id=s.payment_id for update;
 select * into i from public.reto_whop_envio_cliente_invitaciones where id=i.id and revoked_at is null and expires_at>statement_timestamp() for update;
 if i.id is null then return jsonb_build_object('status','unavailable');end if;
 select * into s from public.reto_whop_envio_cliente_solicitudes where id=i.solicitud_id for update;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if not public.reto_cliente_link_contexto_vigente(s) or s.paid_at is distinct from p_paid_at or s.physical_pairs is distinct from ordered or s.provider_digest<>p_provider_digest then return jsonb_build_object('status','unavailable');end if;
 if p_key is not null and not public.reto_cliente_link_archivo_valido(s.id,p_key,p_proof_digest,p_mime) then return jsonb_build_object('status','invalid');end if;
 -- Exact same immutable payload retry without recreating or changing stage.
 if p_revision<>s.revision or i.consumed_at is not null then
  if p_datos is not null and p_datos=s.datos and p_key is null and s.revision=1 and p_revision=0 then return jsonb_build_object('status','ready','revision',1);end if;
  if s.revision=2 and p_key is not null and p_key=s.proof_key and p_proof_digest=s.proof_digest and p_mime=s.proof_mime and (p_datos is null or p_datos=s.datos) then return jsonb_build_object('status','ready','revision',2);end if;
  return jsonb_build_object('status','stale');
 end if;
 if s.revision=0 and p_datos is not null then
  update public.reto_whop_envio_cliente_solicitudes set datos=p_datos,datos_at=statement_timestamp(),revision=case when p_key is null then 1 else 2 end,proof_key=p_key,proof_digest=p_proof_digest,proof_mime=p_mime,proof_at=case when p_key is not null then statement_timestamp() end where id=s.id returning * into s;
 elsif s.revision=1 and p_datos is null and p_key is not null then
  update public.reto_whop_envio_cliente_solicitudes set revision=2,proof_key=p_key,proof_digest=p_proof_digest,proof_mime=p_mime,proof_at=statement_timestamp() where id=s.id returning * into s;
 else return jsonb_build_object('status','invalid');end if;
 if s.revision=2 then update public.reto_whop_envio_cliente_invitaciones set consumed_at=statement_timestamp() where id=i.id;end if;
 return jsonb_build_object('status','ready','revision',s.revision);
end $$;

create function public.leer_reto_envio_cliente_privado_v1(p_actor uuid,p_session uuid,p_role text,p_id text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.reto_whop_envio_cliente_solicitudes%rowtype; exp timestamptz;
begin
 if p_role not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_role),false) then return jsonb_build_object('status','denied');end if;
 if p_role='alumna' then
  if not coalesce(public.reto_business_eligible(p_actor),false) or p_id is null or p_id!~'^[0-9a-f-]{36}$' then return jsonb_build_object('status','denied');end if;
  select * into s from public.reto_whop_envio_cliente_solicitudes where sale_id::text=p_id and owner_id=p_actor;
 else
  if p_id is null or p_id!~'^pay_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','invalid');end if;
  select * into s from public.reto_whop_envio_cliente_solicitudes where payment_id=p_id;
 end if;
 if s.id is null then return jsonb_build_object('status','empty');end if;
 if s.retention_started_at is not null then return jsonb_build_object('status','review');end if;
 if not exists(select 1 from public.reto_pedido_atribucion(s.payment_id,s.physical_pairs)a where a.sale_id=s.sale_id and a.owner_id=s.owner_id) then return jsonb_build_object('status','review');end if;
 if s.adopted_at is null and not public.reto_cliente_link_contexto_vigente(s) then
  if p_role='alumna' and s.revision=0 and s.datos is null and s.proof_key is null and not public.reto_pedido_risk(s.payment_id) then return jsonb_build_object('status','empty');end if;
  return jsonb_build_object('status','review');
 end if;
 select max(expires_at) into exp from public.reto_whop_envio_cliente_invitaciones where solicitud_id=s.id and revoked_at is null and consumed_at is null and expires_at>statement_timestamp();
 if p_role='alumna' then return jsonb_build_object('status','ready','revision',s.revision,'adopted',s.adopted_at is not null,'expiresAt',exp);end if;
 return jsonb_build_object('status','ready','id',s.id,'revision',s.revision,'orderRevision',s.order_revision,'adopted',s.adopted_at is not null,'expiresAt',exp,'paymentId',s.payment_id,'providerDigest',s.provider_digest,'paidAt',s.paid_at,'pairs',s.physical_pairs,'datos',s.datos,'proofKey',s.proof_key,'proofDigest',s.proof_digest,'proofMime',s.proof_mime);
end $$;
-- Flor adopts the exact staged revision explicitly. Existing admin RPC keeps
-- its audit role, existing canonical proof validation and dispatch guard.
create function public.adoptar_reto_envio_cliente_admin_v1(p_actor uuid,p_session uuid,p_payment text,p_id uuid,p_expected_order integer,p_expected_submission integer,p_paid_at timestamptz,p_pairs text[],p_provider_digest text,p_confirmado boolean,p_cubierto boolean,p_canonical_key text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.reto_whop_envio_cliente_solicitudes%rowtype;ordered text[];r jsonb;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_id is null or p_expected_order is null or p_expected_submission is null or p_confirmado is distinct from true or p_cubierto is null or p_paid_at is null or not public.reto_pedido_valid_pairs(p_pairs,100) or p_provider_digest is null or p_provider_digest!~'^[a-f0-9]{64}$' then return jsonb_build_object('status','invalid');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||p_payment,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=p_payment for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=p_payment for share;
 perform 1 from public.reto_whop_pedido_seguimiento where payment_id=p_payment for update;
 select * into s from public.reto_whop_envio_cliente_solicitudes where id=p_id and payment_id=p_payment for update;
 if s.id is null or s.revision<>p_expected_submission or s.order_revision<>p_expected_order or s.provider_digest<>p_provider_digest or s.paid_at is distinct from p_paid_at or s.datos is null then return jsonb_build_object('status','review');end if;
 if s.adopted_at is not null then return jsonb_build_object('status','already_adopted');end if;
 select array_agg(v order by v) into ordered from unnest(p_pairs)v;
 if s.physical_pairs is distinct from ordered or not public.reto_cliente_link_contexto_vigente(s) then return jsonb_build_object('status','review');end if;
 if p_cubierto then
  if s.proof_key is not null or p_canonical_key is not null then return jsonb_build_object('status','invalid');end if;
 elsif s.proof_key is null or not public.reto_cliente_link_archivo_valido(s.id,s.proof_key,s.proof_digest,s.proof_mime) or not public.reto_envio_archivo_valido(p_canonical_key,s.proof_digest,s.proof_mime,p_payment,p_expected_order+1) then return jsonb_build_object('status','review');end if;
 r:=public.guardar_reto_envio_datos_v3(p_actor,p_session,'admin',p_payment,p_expected_order,'envio_pago_informado',p_paid_at,ordered,false,null,false,s.datos,'manual',s.proof_digest,p_canonical_key,s.proof_mime,case when p_cubierto then true else null end);
 if r->>'status' is distinct from 'saved' then return jsonb_build_object('status','review');end if;
 if (r->>'revision')::integer is distinct from p_expected_order+1 then raise exception 'canonical adoption did not confirm exact revision';end if;
 update public.reto_whop_envio_cliente_solicitudes set adopted_at=statement_timestamp(),adopted_by=p_actor,adopted_revision=p_expected_order+1 where id=s.id;
 update public.reto_whop_envio_cliente_invitaciones set revoked_at=statement_timestamp() where solicitud_id=s.id and revoked_at is null and consumed_at is null;
 return jsonb_build_object('status','adopted','revision',p_expected_order+1);
end $$;

-- Retention audit contains no shipping data, buyer identifiers or proof keys.
create table public.reto_whop_envio_cliente_retention_audit(
 solicitud_id uuid primary key,
 reason text not null check(reason in('expired','adopted')),
 had_proof boolean not null,
 cleaned_at timestamptz not null default statement_timestamp()
);
alter table public.reto_whop_envio_cliente_retention_audit enable row level security;
revoke all on public.reto_whop_envio_cliente_retention_audit from public,anon,authenticated,service_role;

-- A due provisional record must have no live token or provider risk. A copied
-- recipient is purgeable only iff the exact immutable canonical revision and
-- private canonical proof are still present. Never return recipient data.
create function public.reto_envio_cliente_retention_candidate(s public.reto_whop_envio_cliente_solicitudes)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare d public.reto_whop_envio_datos%rowtype;closed timestamptz;canonical text;objects text[];
begin
 if s.id is null or public.reto_pedido_risk(s.payment_id)
 or not exists(select 1 from public.reto_whop_inbox_jobs j where j.payment_id=s.payment_id and j.status='done' and j.risk_reason is null)
 or not exists(select 1 from public.reto_pedido_atribucion(s.payment_id,s.physical_pairs)a where a.sale_id=s.sale_id and a.owner_id=s.owner_id)
 or not exists(select 1 from public.reto_whop_pedido_seguimiento t where t.payment_id=s.payment_id and t.paid_at=s.paid_at and t.physical_pairs=s.physical_pairs)
 or exists(select 1 from public.reto_whop_envio_cliente_invitaciones i where i.solicitud_id=s.id and i.revoked_at is null and i.consumed_at is null and i.expires_at>statement_timestamp()) then return null;end if;
 select max(i.expires_at) into closed from public.reto_whop_envio_cliente_invitaciones i where i.solicitud_id=s.id;
 if s.adopted_at is not null then
  if s.adopted_at>statement_timestamp()-interval '30 days' then return null;end if;
  select * into d from public.reto_whop_envio_datos where payment_id=s.payment_id and revision=s.adopted_revision;
  if d.payment_id is null or d.datos is distinct from s.datos or d.owner_id is distinct from s.owner_id or d.sale_id is distinct from s.sale_id or d.actor_id is distinct from s.adopted_by or d.actor_role<>'admin' then return null;end if;
  if s.proof_key is not null then
   if d.proof_digest is distinct from s.proof_digest or d.proof_mime is distinct from s.proof_mime or d.proof_nuevo is distinct from true or not public.reto_envio_archivo_valido(d.proof_key,s.proof_digest,s.proof_mime,s.payment_id,s.adopted_revision) then return null;end if;
   canonical:=d.proof_key;
  elsif d.proof_key is not null or d.cubierto_por is distinct from s.adopted_by then return null;end if;
 elsif closed is null or closed>statement_timestamp()-interval '30 days' then return null;end if;
 if s.proof_key is not null and (s.proof_digest is null or s.proof_mime not in('image/webp','application/pdf') or s.proof_key<>'cliente-link/'||s.id::text||'/'||s.proof_digest||case when s.proof_mime='application/pdf' then '.pdf' else '.webp' end) then return null;end if;
 select coalesce(array_agg(q.name order by q.name),array[]::text[]) into objects from (
  select o.name from storage.objects o where o.bucket_id='reto-envio-comprobantes' and o.name like 'cliente-link/'||s.id::text||'/%'
   and substring(o.name from length('cliente-link/'||s.id::text||'/')+1)~'^[a-f0-9]{64}\.(pdf|webp)$'
  order by o.name limit 20
 )q;
 return jsonb_build_object('status','ready','id',s.id,'paymentId',s.payment_id,'paidAt',s.paid_at,'pairs',s.physical_pairs,'stageObjects',objects,'proofKey',s.proof_key,'proofDigest',s.proof_digest,'proofMime',s.proof_mime,'canonicalKey',canonical,'reason',case when s.adopted_at is null then 'expired' else 'adopted' end);
end $$;

-- Mark a due row inaccessible before storage work. Claim bounded, lease permits
-- retry after worker loss, and the existing fulfillment lock serializes writers.
create function public.reclamar_reto_envio_cliente_retention_v1(p_claim uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v record;s public.reto_whop_envio_cliente_solicitudes%rowtype;r jsonb;
begin
 if p_claim is null then return jsonb_build_object('status','invalid');end if;
 for v in select id,payment_id from public.reto_whop_envio_cliente_solicitudes x
  where (x.retention_lease_until is null or x.retention_lease_until<=statement_timestamp())
  and coalesce(x.adopted_at,(select max(i.expires_at) from public.reto_whop_envio_cliente_invitaciones i where i.solicitud_id=x.id))<=statement_timestamp()-interval '30 days'
  and public.reto_envio_cliente_retention_candidate(x) is not null
  order by x.created_at limit 20
 loop
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||v.payment_id,0)) then continue;end if;
  perform 1 from public.reto_whop_sales_imports where payment_id=v.payment_id for share;
  perform 1 from public.reto_whop_inbox_jobs where payment_id=v.payment_id for share;
  select * into s from public.reto_whop_envio_cliente_solicitudes where id=v.id for update;
  if s.id is null or s.retention_lease_until>statement_timestamp() then continue;end if;
  r:=public.reto_envio_cliente_retention_candidate(s);if r is null then continue;end if;
  update public.reto_whop_envio_cliente_solicitudes set retention_started_at=coalesce(retention_started_at,statement_timestamp()),retention_claim=p_claim,retention_lease_until=statement_timestamp()+interval '15 minutes' where id=s.id;
  update public.reto_whop_envio_cliente_invitaciones set revoked_at=statement_timestamp() where solicitud_id=s.id and revoked_at is null;
  return r||jsonb_build_object('claim',p_claim);
 end loop;
 return jsonb_build_object('status','empty');
end $$;
create function public.comprobar_reto_envio_cliente_retention_v1(p_id uuid,p_claim uuid,p_complete boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.reto_whop_envio_cliente_solicitudes%rowtype;pay text;r jsonb;
begin
 if p_id is null or p_claim is null or p_complete is null then return jsonb_build_object('status','invalid');end if;
 select payment_id into pay from public.reto_whop_envio_cliente_solicitudes where id=p_id;
 if pay is null then
  if p_complete and exists(select 1 from public.reto_whop_envio_cliente_retention_audit where solicitud_id=p_id) then return jsonb_build_object('status','cleaned');end if;
  return jsonb_build_object('status','review');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||pay,0));
 perform 1 from public.reto_whop_sales_imports where payment_id=pay for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=pay for share;
 select * into s from public.reto_whop_envio_cliente_solicitudes where id=p_id for update;
 if s.id is null or s.retention_claim is distinct from p_claim or s.retention_lease_until<=statement_timestamp() then return jsonb_build_object('status','review');end if;
 r:=public.reto_envio_cliente_retention_candidate(s);if r is null then return jsonb_build_object('status','review');end if;
 if not p_complete then return r||jsonb_build_object('claim',p_claim);end if;
 -- Object deletion is through authenticated storage API, not SQL metadata. A
 -- crash after removal is retry-safe: finish only if the staging object is gone.
 if jsonb_array_length(r->'stageObjects')<>0 then return jsonb_build_object('status','review');end if;
 insert into public.reto_whop_envio_cliente_retention_audit(solicitud_id,reason,had_proof) values(s.id,r->>'reason',s.proof_key is not null) on conflict do nothing;
 delete from public.reto_whop_envio_cliente_rate where scope in(select token_digest from public.reto_whop_envio_cliente_invitaciones where solicitud_id=s.id);
 delete from public.reto_whop_envio_cliente_invitaciones where solicitud_id=s.id;
 delete from public.reto_whop_envio_cliente_solicitudes where id=s.id;
 return jsonb_build_object('status','cleaned');
end $$;

-- Earlier revoked/expired hashes on a still-retained request can be removed
-- after 30 days; keep the most recent invitation until the staged row is due.
create function public.limpiar_reto_envio_cliente_tokens_v1()
returns integer language plpgsql security definer set search_path='' as $$
declare ids uuid[];n integer;
begin
 delete from public.reto_whop_envio_cliente_rate where scope like 'ingress:%' and window_started<date_trunc('minute',statement_timestamp());
 select array_agg(q.id) into ids from (
 select i.id from public.reto_whop_envio_cliente_invitaciones i join public.reto_whop_envio_cliente_solicitudes s on s.id=i.solicitud_id
 where i.expires_at<=statement_timestamp()-interval '30 days' and not public.reto_pedido_risk(s.payment_id)
 and exists(select 1 from public.reto_whop_inbox_jobs j where j.payment_id=s.payment_id and j.status='done' and j.risk_reason is null)
 and exists(select 1 from public.reto_pedido_atribucion(s.payment_id,s.physical_pairs)a where a.sale_id=s.sale_id and a.owner_id=s.owner_id)
 and exists(select 1 from public.reto_whop_envio_cliente_invitaciones newer where newer.solicitud_id=i.solicitud_id and (newer.emitted_at,newer.id)>(i.emitted_at,i.id))
 order by i.expires_at limit 100 for update of i skip locked
 )q;
 delete from public.reto_whop_envio_cliente_rate where scope in(select token_digest from public.reto_whop_envio_cliente_invitaciones where id=any(ids));
 delete from public.reto_whop_envio_cliente_invitaciones where id=any(ids);get diagnostics n=row_count;return n;
end $$;
revoke all on function public.reto_envio_cliente_retention_candidate(public.reto_whop_envio_cliente_solicitudes),public.reclamar_reto_envio_cliente_retention_v1(uuid),public.comprobar_reto_envio_cliente_retention_v1(uuid,uuid,boolean),public.limpiar_reto_envio_cliente_tokens_v1() from public,anon,authenticated,service_role;
grant execute on function public.reclamar_reto_envio_cliente_retention_v1(uuid),public.comprobar_reto_envio_cliente_retention_v1(uuid,uuid,boolean),public.limpiar_reto_envio_cliente_tokens_v1() to service_role;
revoke all on function public.reto_cliente_link_contexto_vigente(public.reto_whop_envio_cliente_solicitudes),public.reto_cliente_link_archivo_valido(uuid,text,text,text),public.reservar_reto_envio_cliente_ingreso_v1(text),public.reservar_reto_envio_cliente_rate_v1(text),public.emitir_reto_envio_cliente_link_v1(uuid,uuid,uuid,integer,timestamptz,text[],text,text,uuid,uuid),public.revocar_reto_envio_cliente_link_v1(uuid,uuid,uuid),public.leer_reto_envio_cliente_contexto_v1(text),public.guardar_reto_envio_cliente_v1(text,integer,timestamptz,text[],text,jsonb,text,text,text),public.leer_reto_envio_cliente_privado_v1(uuid,uuid,text,text),public.adoptar_reto_envio_cliente_admin_v1(uuid,uuid,text,uuid,integer,integer,timestamptz,text[],text,boolean,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.reservar_reto_envio_cliente_ingreso_v1(text),public.reservar_reto_envio_cliente_rate_v1(text),public.emitir_reto_envio_cliente_link_v1(uuid,uuid,uuid,integer,timestamptz,text[],text,text,uuid,uuid),public.revocar_reto_envio_cliente_link_v1(uuid,uuid,uuid),public.leer_reto_envio_cliente_contexto_v1(text),public.guardar_reto_envio_cliente_v1(text,integer,timestamptz,text[],text,jsonb,text,text,text),public.leer_reto_envio_cliente_privado_v1(uuid,uuid,text,text),public.adoptar_reto_envio_cliente_admin_v1(uuid,uuid,text,uuid,integer,integer,timestamptz,text[],text,boolean,boolean,text) to service_role;
commit;
