-- Separately authorized third attempt for the same exact identity.
-- Both prior audits remain intact; only two definite provider write denials
-- from the same active administrator can unlock this action.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_explicit_second_test_affiliate_third (
 owner_id uuid primary key references public.whop_explicit_second_test_affiliate_retry(owner_id) check (owner_id='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid),
 claimed_by uuid not null,
 claimed_at timestamptz not null default statement_timestamp(),
 outcome text not null default 'claimed' check(outcome in('claimed','created','already_active','blocked','identity_unconfirmed','read_unavailable','write_denied','write_unconfirmed')),
 finished_at timestamptz,
 check ((outcome='claimed' and finished_at is null) or (outcome<>'claimed' and finished_at is not null and finished_at>=claimed_at))
);
alter table public.whop_explicit_second_test_affiliate_third enable row level security;
revoke all on public.whop_explicit_second_test_affiliate_third from public,anon,authenticated,service_role;
grant select on public.whop_explicit_second_test_affiliate_third to service_role;
grant update(outcome,finished_at) on public.whop_explicit_second_test_affiliate_third to service_role;

-- Claim the irreversible external attempt atomically; all checks use the
-- actual records, not client-supplied owner, affiliate, identity or consent.
-- The auth schema is only accessed through this narrow service-only bridge.
create function public.claim_whop_explicit_second_test_affiliate_third(p_actor uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 target constant uuid='7113b596-5e18-4a72-822e-21b85d8c611c';
 c public.whop_single_affiliate_connections%rowtype;
 uid text;
begin
 if p_actor is null or p_session is null then return jsonb_build_object('status','denied');end if;
 perform 1 from public.perfiles where id=p_actor and rol='admin' and estado='activa' for share;
 if not found then return jsonb_build_object('status','denied');end if;
 perform 1 from auth.users where id=p_actor and email is not null and email_confirmed_at is not null
  and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found or not public.whop_oauth_session_is_active(p_actor,p_session) then return jsonb_build_object('status','denied');end if;
 -- Preserve both terminal audit rows. Each must contain a definite denial
 -- and belong to the same currently authenticated administrator.
 perform 1 from public.whop_explicit_second_test_affiliate_attempt where owner_id=target and claimed_by=p_actor
  and outcome='write_denied' and finished_at is not null for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.whop_explicit_second_test_affiliate_retry where owner_id=target and claimed_by=p_actor
  and outcome='write_denied' and finished_at is not null for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 if exists(select 1 from public.whop_explicit_second_test_affiliate_third where owner_id=target) then return jsonb_build_object('status','attempt_exists');end if;
 perform 1 from public.perfiles where id=target and estado='activa' and rol='alumna' and tipo_usuario='gratuito' for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from auth.users where id=target and email is not null and email_confirmed_at is not null
  and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.reto_encuesta_respuestas e join public.reto_encuesta_versiones v
  on v.id=e.version_id and v.version=e.version and v.edicion=e.edicion and v.estado='publicada'
  where e.usuaria_id=target and e.edicion='reto-diciembre-2026' and e.completado_at is not null and e.completado_at<=statement_timestamp() for share of e,v;
 if not found then return jsonb_build_object('status','blocked');end if;
 select whop_user_id into uid from public.whop_oauth_verified_identities where owner_id=target
  and issuer='https://api.whop.com' and client_id='app_QNNmSWRkPNwTr1' and revoked_at is null
  and verified_at<=statement_timestamp() and expires_at>statement_timestamp()
  and expires_at<=verified_at+interval '30 days' for share;
 if not found or uid is null or uid !~ '^user_[A-Za-z0-9]{1,80}$' then return jsonb_build_object('status','blocked');end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=target for share;
 if not found or c.revision<>1 or c.state<>'pendiente' or c.seller_id<>'biz_wCQ2aqZn3wJXuV'
  or c.code is distinct from 'surecombine9b' or c.reference is distinct from 'https://whop.com/mujerblack/tote-tommy-hilfiger-darby-black?a=surecombine9b'
  or c.consent_version<>2 or c.affiliate_id is not null or c.whop_user_id is not null or c.reviewed_at is not null or c.reviewed_by is not null
  or c.proof_kind is not null or c.proof_product_id is not null then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.catalogo_personal_aliases where owner_id=target and muestra_publica and version_consentimiento_muestra=3
  and revision_muestra=c.showcase_revision and slug='prueba-reto-diciembre' for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=target and estado='pendiente' for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 if exists(select 1 from public.whop_single_affiliate_connections where owner_id<>target and seller_id=c.seller_id and state='revisada'
  and (lower(code)='surecombine9b' or whop_user_id=uid))
 or exists(select 1 from public.reto_business_sales where owner_id=target) then return jsonb_build_object('status','blocked');end if;
 insert into public.whop_explicit_second_test_affiliate_third(owner_id,claimed_by)
 values(target,p_actor) on conflict do nothing;
 if not found then return jsonb_build_object('status','attempt_exists');end if;
 return jsonb_build_object('status','claimed','user_id',uid);
end $$;
revoke all on function public.claim_whop_explicit_second_test_affiliate_third(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.claim_whop_explicit_second_test_affiliate_third(uuid,uuid) to service_role;
comment on table public.whop_explicit_second_test_affiliate_third is 'Durable third separately authorized attempt; only after two definite provider write denials. Both prior audits retained; service-only, no delete/insert grant, never retries an uncertain write.';
commit;
