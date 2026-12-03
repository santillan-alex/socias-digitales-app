-- Explicit student request + one durable merchant approval. No provider write,
-- membership approval, commission, product or payment is performed in SQL.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.whop_reto_merchant_requests (
 owner_id uuid primary key,
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 client_id text not null check(client_id~'^app_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 reference text not null check(length(reference) between 1 and 300),
 connection_revision integer not null check(connection_revision between 1 and 999999998),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 consent_version integer not null check(consent_version=1),
 consented_at timestamptz not null default statement_timestamp()
);
create table public.whop_reto_merchant_approval_attempts (
 owner_id uuid primary key,
 attempt_id uuid not null unique default gen_random_uuid(),
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 client_id text not null check(client_id~'^app_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 reference text not null check(length(reference) between 1 and 300),
 connection_revision integer not null check(connection_revision between 1 and 999999998),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 claimed_by uuid not null,
 claimed_at timestamptz not null default statement_timestamp(),
 outcome text not null default 'claimed' check(outcome in('claimed','created','already_active','blocked','identity_unconfirmed','read_unavailable','write_denied','write_unconfirmed')),
 dispatch_reserved_at timestamptz,
 finished_at timestamptz,
 unique(seller_id,whop_user_id),
 check(dispatch_reserved_at is null or dispatch_reserved_at>=claimed_at),
 check(outcome<>'created' or dispatch_reserved_at is not null),
 check((outcome='claimed' and finished_at is null) or (outcome<>'claimed' and finished_at is not null and finished_at>=claimed_at))
);
create unique index whop_reto_merchant_attempt_code_unique on public.whop_reto_merchant_approval_attempts(seller_id,lower(code));
alter table public.whop_reto_merchant_requests enable row level security;
alter table public.whop_reto_merchant_approval_attempts enable row level security;
revoke all on public.whop_reto_merchant_requests,public.whop_reto_merchant_approval_attempts from public,anon,authenticated,service_role;
grant select on public.whop_reto_merchant_requests,public.whop_reto_merchant_approval_attempts to service_role;
grant update(outcome,finished_at) on public.whop_reto_merchant_approval_attempts to service_role;

-- Internal definer helpers only inspect the actual confirmed account/session.
-- Lock owner/profile before dependent rows, matching the Reto activation RPC.
create function public.whop_reto_merchant_live_session(p_actor uuid,p_session uuid,p_role text)
returns boolean language sql security definer set search_path='' as $$
 select p_role in ('admin','alumna') and exists(select 1 from public.perfiles p join auth.users u on u.id=p.id
  where p.id=p_actor and p.rol=p_role and p.estado='activa' and u.email is not null and u.email_confirmed_at is not null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=statement_timestamp()))
  and public.whop_oauth_session_is_active(p_actor,p_session);
$$;
create function public.whop_reto_merchant_owner_identity(p_owner uuid,p_client_id text)
returns text language plpgsql security definer set search_path='' as $$
declare uid text;
begin
 if p_owner is null or p_client_id is null or p_client_id !~ '^app_[A-Za-z0-9]{1,80}$' then return null;end if;
 perform 1 from public.perfiles where id=p_owner and rol='alumna' and estado='activa' for update;
 if not found then return null;end if;
 perform 1 from auth.users where id=p_owner and email is not null and email_confirmed_at is not null
  and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then return null;end if;
 perform 1 from public.reto_encuesta_respuestas e join public.reto_encuesta_versiones v
  on v.id=e.version_id and v.version=e.version and v.edicion=e.edicion and v.estado='publicada'
  where e.usuaria_id=p_owner and e.edicion='reto-diciembre-2026' and e.completado_at is not null and e.completado_at<=statement_timestamp() for share of e,v;
 if not found then return null;end if;
 select whop_user_id into uid from public.whop_oauth_verified_identities where owner_id=p_owner and issuer='https://api.whop.com'
  and client_id=p_client_id and revoked_at is null and verified_at<=statement_timestamp() and expires_at>statement_timestamp()
  and expires_at<=verified_at+interval '30 days' for share;
 return case when uid~'^user_[A-Za-z0-9]{1,80}$' then uid else null end;
end $$;

-- The server obtains the username from Whop's GET user endpoint, using the
-- verified OAuth subject. A browser cannot supply p_code or p_whop_user_id.
-- Native-link fallback preserves the actual submitted link if it has that code.
create function public.request_whop_reto_merchant_approval(p_actor uuid,p_session uuid,p_expected integer,p_client_id text,p_whop_user_id text,p_code text,p_consent_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.whop_single_affiliate_connections%rowtype; uid text; muestra integer; rev integer; ref text; existed boolean;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or p_consent_version is distinct from 1
  or p_code is null or p_code !~ '^[A-Za-z0-9-]{1,80}$' or (p_expected is not null and p_expected not between 1 and 999999998)
 then return jsonb_build_object('status','denied');end if;
 uid:=public.whop_reto_merchant_owner_identity(p_actor,p_client_id);
 if uid is null or uid is distinct from p_whop_user_id then return jsonb_build_object('status','blocked');end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_actor for update; existed:=found;
 if (existed and (p_expected is null or c.revision<>p_expected or c.revision>=999999998)) or (not existed and p_expected is not null)
 then return jsonb_build_object('status','stale');end if;
 select revision_muestra into muestra from public.catalogo_personal_aliases where owner_id=p_actor and muestra_publica
  and version_consentimiento_muestra=3 and slug is not null for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado in ('pendiente','aprobada') for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 if existed and (c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.consent_version<>2 or c.state='revisada') then return jsonb_build_object('status','blocked');end if;
 if existed and c.state='pendiente' then
  if c.code is distinct from p_code or c.showcase_revision<>muestra or c.reference is null or c.affiliate_id is not null or c.whop_user_id is not null
   or c.proof_kind is not null or c.proof_product_id is not null or c.reviewed_at is not null or c.reviewed_by is not null
  then return jsonb_build_object('status','blocked');end if;
  rev:=c.revision;ref:=c.reference;
 else
  rev:=coalesce(c.revision,0)+1;ref:=p_code;
  if existed then
   update public.whop_single_affiliate_connections set code=p_code,reference=p_code,affiliate_id=null,whop_user_id=null,
    proof_kind=null,proof_product_id=null,showcase_revision=muestra,state='pendiente',revision=rev,submitted_at=statement_timestamp(),reviewed_at=null,reviewed_by=null
    where owner_id=p_actor and revision=p_expected and state in ('retirada','rechazada');
  else
   insert into public.whop_single_affiliate_connections(owner_id,seller_id,code,reference,showcase_revision,consent_version,state,revision)
    values(p_actor,'biz_wCQ2aqZn3wJXuV',p_code,p_code,muestra,2,'pendiente',rev) on conflict(owner_id) do nothing;
  end if;
  if not found then return jsonb_build_object('status','stale');end if;
 end if;
 insert into public.whop_reto_merchant_requests(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version)
 values(p_actor,'biz_wCQ2aqZn3wJXuV',uid,p_client_id,p_code,ref,rev,muestra,1)
 on conflict(owner_id) do update set whop_user_id=excluded.whop_user_id,client_id=excluded.client_id,code=excluded.code,reference=excluded.reference,
  connection_revision=excluded.connection_revision,showcase_revision=excluded.showcase_revision,consented_at=statement_timestamp();
 return jsonb_build_object('status','requested','revision',rev);
end $$;

-- Exact current request context, not a permission to create on its own.
create function public.whop_reto_merchant_request_context(p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid text;c public.whop_single_affiliate_connections%rowtype;
begin
 if p_expected is null or p_expected not between 1 and 999999998 then return null;end if;
 uid:=public.whop_reto_merchant_owner_identity(p_owner,p_client_id);if uid is null then return null;end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_owner for share;
 if not found or c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.state<>'pendiente' or c.revision<>p_expected or c.consent_version<>2
  or c.code is null or c.reference is null or c.affiliate_id is not null or c.whop_user_id is not null or c.proof_kind is not null
  or c.proof_product_id is not null or c.reviewed_at is not null or c.reviewed_by is not null then return null;end if;
 perform 1 from public.catalogo_personal_aliases where owner_id=p_owner and muestra_publica and version_consentimiento_muestra=3
  and revision_muestra=c.showcase_revision and slug is not null for share;
 if not found then return null;end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_owner and estado in ('pendiente','aprobada') for share;
 if not found then return null;end if;
 perform 1 from public.whop_reto_merchant_requests where owner_id=p_owner and seller_id=c.seller_id and client_id=p_client_id
  and whop_user_id=uid and code=c.code and reference=c.reference and consent_version=1 and connection_revision=c.revision and showcase_revision=c.showcase_revision for share;
 if not found or exists(select 1 from public.whop_single_affiliate_connections x where x.owner_id<>p_owner and x.seller_id=c.seller_id
  and x.state='revisada' and (lower(x.code)=lower(c.code) or x.whop_user_id=uid)) then return null;end if;
 return jsonb_build_object('user_id',uid,'code',c.code,'reference',c.reference,'showcase_revision',c.showcase_revision);
end $$;

create function public.read_whop_reto_merchant_approval(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns text language plpgsql security definer set search_path='' as $$
declare resultado text;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return 'denied';end if;
 select outcome into resultado from public.whop_reto_merchant_approval_attempts where owner_id=p_owner;
 if found then return resultado;end if;
 return case when public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id) is null then 'waiting' else 'ready' end;
end $$;

-- Durable claim keyed by owner AND provider subject/code. No retry or delete
-- after uncertainty, even if a new link is supplied or approval is withdrawn.
create function public.claim_whop_reto_merchant_approval(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb; aid uuid;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);
 if ctx is null then return jsonb_build_object('status','blocked');end if;
 insert into public.whop_reto_merchant_approval_attempts(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,claimed_by)
 values(p_owner,'biz_wCQ2aqZn3wJXuV',ctx->>'user_id',p_client_id,ctx->>'code',ctx->>'reference',p_expected,(ctx->>'showcase_revision')::integer,p_actor)
 on conflict do nothing returning attempt_id into aid;
 if not found then return jsonb_build_object('status','attempt_exists');end if;
 return ctx||jsonb_build_object('status','claimed','attempt_id',aid);
end $$;

-- Re-read all prerequisites after the slow provider preflight. The operator
-- may have revoked the cohort/consent or the student withdrawn their request.
-- The two enrolled QA identities can read existing proof only, never POST.
create function public.confirm_whop_reto_merchant_write(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text,p_attempt uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare ctx jsonb;
begin
 if p_owner in ('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)
  or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return false;end if;
 ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);if ctx is null then return false;end if;
 update public.whop_reto_merchant_approval_attempts set dispatch_reserved_at=statement_timestamp() where attempt_id=p_attempt and owner_id=p_owner and claimed_by=p_actor and outcome='claimed' and dispatch_reserved_at is null
  and seller_id='biz_wCQ2aqZn3wJXuV' and client_id=p_client_id and connection_revision=p_expected and whop_user_id=ctx->>'user_id'
  and code=ctx->>'code' and reference=ctx->>'reference' and showcase_revision=(ctx->>'showcase_revision')::integer;
 return found;
end $$;

revoke all on function public.whop_reto_merchant_live_session(uuid,uuid,text),public.whop_reto_merchant_owner_identity(uuid,text),public.whop_reto_merchant_request_context(uuid,integer,text),
 public.request_whop_reto_merchant_approval(uuid,uuid,integer,text,text,text,integer),public.read_whop_reto_merchant_approval(uuid,uuid,uuid,integer,text),
 public.claim_whop_reto_merchant_approval(uuid,uuid,uuid,integer,text),public.confirm_whop_reto_merchant_write(uuid,uuid,uuid,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.request_whop_reto_merchant_approval(uuid,uuid,integer,text,text,text,integer),public.read_whop_reto_merchant_approval(uuid,uuid,uuid,integer,text),
 public.claim_whop_reto_merchant_approval(uuid,uuid,uuid,integer,text),public.confirm_whop_reto_merchant_write(uuid,uuid,uuid,integer,text,uuid) to service_role;
comment on table public.whop_reto_merchant_approval_attempts is 'Explicit Reto Diciembre merchant creation audit. One durable attempt per owner, merchant subject and code; no provider retries after uncertainty, no plans or sales.';
commit;
