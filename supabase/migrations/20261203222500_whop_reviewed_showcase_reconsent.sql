-- Explicit own re-consent for a previously verified general affiliate whose
-- public showcase was renewed. No merchant grant, affiliate identity, alias,
-- old consent/attempt/proof, sale/commission or ranking mutation.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_reto_showcase_revalidations(
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 old_connection_revision integer not null check(old_connection_revision between 1 and 999999998),
 new_connection_revision integer not null check(new_connection_revision=old_connection_revision+1),
 old_showcase_revision integer not null check(old_showcase_revision between 1 and 999999999),
 new_showcase_revision integer not null check(new_showcase_revision>old_showcase_revision and new_showcase_revision<=999999999),
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 affiliate_id text not null check(affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 reference text not null check(length(reference) between 1 and 300),
 alias text not null check(length(alias) between 1 and 200),
 consent_version integer not null default 1 check(consent_version=1),
 revalidated_at timestamptz not null default statement_timestamp(),
 primary key(owner_id,new_connection_revision)
);
alter table public.whop_reto_showcase_revalidations enable row level security;
revoke all on public.whop_reto_showcase_revalidations from public,anon,authenticated,service_role;

create function public.revalidar_reto_whop_showcase_propio(
 p_actor uuid,p_session uuid,p_expected integer,p_old_showcase integer,p_new_showcase integer,p_alias text,p_client_id text,
 p_user text,p_code text,p_affiliate text,p_reference text,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid text; c public.whop_single_affiliate_connections%rowtype; n integer;
begin
 if p_confirmed is distinct from true or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) then return jsonb_build_object('status','denied');end if;
 if p_expected is null or p_expected not between 1 and 999999998 or p_old_showcase is null or p_old_showcase not between 1 and 999999999
 or p_new_showcase is null or p_new_showcase<=p_old_showcase or p_new_showcase>999999999
 or p_alias is null or length(p_alias) not between 1 and 200 or p_code is null or p_code!~'^[A-Za-z0-9-]{1,80}$'
 or p_affiliate is null or p_affiliate!~'^aff_[A-Za-z0-9]{1,80}$' or p_user is null or p_user!~'^user_[A-Za-z0-9]{1,80}$'
 or p_reference is null or length(p_reference) not between 1 and 300 then return jsonb_build_object('status','invalid');end if;
 -- Shared current owner/session/survey/OAuth identity checks and lock order.
 uid:=public.whop_reto_merchant_owner_identity(p_actor,p_client_id);
 if uid is null or uid is distinct from p_user then return jsonb_build_object('status','denied');end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_actor for update;
 if not found or c.revision is distinct from p_expected or c.showcase_revision is distinct from p_old_showcase then return jsonb_build_object('status','stale');end if;
 if c.state<>'revisada' or c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.consent_version<>2
 or c.proof_kind is distinct from 'legacy_affiliate' or c.proof_product_id is not null
 or c.whop_user_id is distinct from uid or c.code is distinct from p_code or c.affiliate_id is distinct from p_affiliate or c.reference is distinct from p_reference
 or c.reviewed_at is null or c.submitted_at is null or c.reviewed_at<c.submitted_at then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.catalogo_personal_aliases where owner_id=p_actor and muestra_publica and version_consentimiento_muestra=3
  and revision_muestra=p_new_showcase and slug=p_alias for share;
 if not found then return jsonb_build_object('status','stale');end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado='aprobada' for share;
 if not found or exists(select 1 from public.whop_single_affiliate_connections x where x.owner_id<>p_actor and x.state='revisada' and x.seller_id=c.seller_id
  and (lower(x.code)=lower(c.code) or x.whop_user_id=uid or x.affiliate_id=c.affiliate_id)) then return jsonb_build_object('status','blocked');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) then return jsonb_build_object('status','denied');end if;
 update public.whop_single_affiliate_connections set revision=p_expected+1,showcase_revision=p_new_showcase
 where owner_id=p_actor and revision=p_expected and showcase_revision=p_old_showcase and state='revisada' returning revision into n;
 if n is null then return jsonb_build_object('status','stale');end if;
 insert into public.whop_reto_showcase_revalidations(owner_id,old_connection_revision,new_connection_revision,old_showcase_revision,new_showcase_revision,seller_id,whop_user_id,affiliate_id,code,reference,alias)
 values(p_actor,p_expected,n,p_old_showcase,p_new_showcase,c.seller_id,c.whop_user_id,c.affiliate_id,c.code,c.reference,p_alias);
 return jsonb_build_object('status','ok','revision',n,'showcase_revision',p_new_showcase);
end $$;

-- Independent read-only check for an already submitted pending request. It
-- never claims an attempt, reserves a dispatch or updates any business row.
-- Browser receives only the server's sanitized result, not this private DTO.
create function public.leer_whop_reto_pendiente_verificacion(
 p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.whop_single_affiliate_connections%rowtype; a public.whop_reto_merchant_approval_attempts%rowtype; ctx jsonb;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_owner is null or p_expected is null or p_expected not between 1 and 999999998 then return jsonb_build_object('status','invalid');end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_owner;
 if not found or c.revision is distinct from p_expected then return jsonb_build_object('status','stale');end if;
 if c.state<>'pendiente' then return jsonb_build_object('status','blocked');end if;
 ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);
 if ctx is null then return jsonb_build_object('status','blocked');end if;
 -- The context locked the owner, current consent, identity and connection.
 select * into a from public.whop_reto_merchant_approval_attempts where owner_id=p_owner for share;
 if a.attempt_id is not null and (a.dispatch_reserved_at is not null or a.outcome is distinct from 'read_unavailable'
  or a.connection_revision is distinct from p_expected or a.showcase_revision is distinct from (ctx->>'showcase_revision')::integer
  or a.whop_user_id is distinct from (ctx->>'user_id') or a.code is distinct from (ctx->>'code') or a.reference is distinct from (ctx->>'reference')) then return jsonb_build_object('status','blocked');end if;
 if exists(select 1 from public.whop_reto_merchant_general_proofs g where g.owner_id=p_owner and g.connection_revision=p_expected) then return jsonb_build_object('status','blocked');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 return ctx||jsonb_build_object('status','ready','revision',p_expected);
end $$;

revoke all on function public.revalidar_reto_whop_showcase_propio(uuid,uuid,integer,integer,integer,text,text,text,text,text,text,boolean),public.leer_whop_reto_pendiente_verificacion(uuid,uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.revalidar_reto_whop_showcase_propio(uuid,uuid,integer,integer,integer,text,text,text,text,text,text,boolean),public.leer_whop_reto_pendiente_verificacion(uuid,uuid,uuid,integer,text) to service_role;
commit;
