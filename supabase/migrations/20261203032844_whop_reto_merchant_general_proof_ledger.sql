-- Preserve original reviewed product binding for historical and future
-- source-product sales; append exact provider-read account-wide evidence.
-- Nothing here enables the worker, modifies connections, or writes credits.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.whop_reto_merchant_general_proofs(
 owner_id uuid not null,
 connection_revision integer not null check(connection_revision between 2 and 999999998),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 client_id text not null check(client_id~'^app_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 reference text not null check(length(reference) between 1 and 300),
 source_affiliate_id text not null check(source_affiliate_id~'^apaf_[A-Za-z0-9]{1,80}$'),
 source_product_id text not null check(source_product_id~'^prod_[A-Za-z0-9]{1,80}$'),
 general_affiliate_id text not null check(general_affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'),
 attempt_id uuid not null unique references public.whop_reto_merchant_approval_attempts(attempt_id),
 verified_by uuid not null,
 verified_at timestamptz not null default statement_timestamp(),
 primary key(owner_id,connection_revision),
 unique(seller_id,general_affiliate_id)
);
alter table public.whop_reto_merchant_general_proofs enable row level security;
revoke all on public.whop_reto_merchant_general_proofs from public,anon,authenticated,service_role;

-- Both recording and read-only retry share the independently validated
-- original reviewed product/consent context, same successful merchant
-- attempt for this revision, and currently live administrator session.
create function public.whop_reto_merchant_general_proof_context(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb;c public.whop_single_affiliate_connections%rowtype;a public.whop_reto_merchant_approval_attempts%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return null;end if;
 ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);if ctx is null then return null;end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_owner and revision=p_expected for share;
 if not found or c.state<>'revisada' or c.proof_kind is distinct from 'product_affiliate'
  or c.affiliate_id is null or c.affiliate_id!~'^apaf_[A-Za-z0-9]{1,80}$'
  or c.proof_product_id is null or c.proof_product_id!~'^prod_[A-Za-z0-9]{1,80}$'
  or c.whop_user_id is distinct from ctx->>'user_id' then return null;end if;
 select * into a from public.whop_reto_merchant_approval_attempts where owner_id=p_owner and seller_id=c.seller_id
  and connection_revision=c.revision and showcase_revision=c.showcase_revision and whop_user_id=c.whop_user_id
  and client_id=p_client_id and code=c.code and reference=c.reference and outcome in('already_active','created')
  and finished_at is not null and claimed_at>=c.reviewed_at and finished_at<=statement_timestamp() for share;
 if not found then return null;end if;
 return ctx||jsonb_build_object('attempt_id',a.attempt_id,'source_affiliate_id',c.affiliate_id,'source_product_id',c.proof_product_id);
end $$;

create function public.read_whop_reto_merchant_general_proof_status(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb;g public.whop_reto_merchant_general_proofs%rowtype;
begin
 ctx:=public.whop_reto_merchant_general_proof_context(p_actor,p_session,p_owner,p_expected,p_client_id);
 if ctx is null then return jsonb_build_object('status','not_applicable');end if;
 select * into g from public.whop_reto_merchant_general_proofs where owner_id=p_owner and connection_revision=p_expected;
 if not found then return ctx||jsonb_build_object('status','pending');end if;
 if g.attempt_id::text=ctx->>'attempt_id' and g.source_affiliate_id=ctx->>'source_affiliate_id'
  and g.source_product_id=ctx->>'source_product_id' and g.whop_user_id=ctx->>'user_id'
  and g.client_id=p_client_id and g.code=ctx->>'code' and g.reference=ctx->>'reference'
  and g.showcase_revision=(ctx->>'showcase_revision')::integer then return jsonb_build_object('status','recorded');end if;
 return jsonb_build_object('status','blocked');
end $$;

-- Only the server invokes this RPC after a fresh provider GET proved a
-- unique active exact general affiliate for the same seller/subject/name.
-- The browser never supplies an affiliate id or revises the existing binding.
create function public.record_whop_reto_merchant_general_proof(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text,p_attempt uuid,p_general_affiliate_id text)
returns text language plpgsql security definer set search_path='' as $$
declare ctx jsonb;g public.whop_reto_merchant_general_proofs%rowtype;
begin
 if p_general_affiliate_id is null or p_general_affiliate_id!~'^aff_[A-Za-z0-9]{1,80}$' or p_attempt is null then return 'invalid';end if;
 ctx:=public.whop_reto_merchant_general_proof_context(p_actor,p_session,p_owner,p_expected,p_client_id);
 if ctx is null or ctx->>'attempt_id' is distinct from p_attempt::text then return 'blocked';end if;
 if exists(select 1 from public.whop_single_affiliate_connections where owner_id<>p_owner
  and seller_id='biz_wCQ2aqZn3wJXuV' and state='revisada' and affiliate_id=p_general_affiliate_id) then return 'blocked';end if;
 insert into public.whop_reto_merchant_general_proofs(owner_id,connection_revision,showcase_revision,seller_id,whop_user_id,client_id,code,reference,source_affiliate_id,source_product_id,general_affiliate_id,attempt_id,verified_by)
 values(p_owner,p_expected,(ctx->>'showcase_revision')::integer,'biz_wCQ2aqZn3wJXuV',ctx->>'user_id',p_client_id,ctx->>'code',ctx->>'reference',
  ctx->>'source_affiliate_id',ctx->>'source_product_id',p_general_affiliate_id,p_attempt,p_actor)
 on conflict do nothing;
 -- Idempotent only for the exact immutable proof; no overwrite or adoption
 -- of an independently used affiliate ID, changed source, or stale attempt.
 select * into g from public.whop_reto_merchant_general_proofs where owner_id=p_owner and connection_revision=p_expected;
 if not found or g.attempt_id<>p_attempt or g.source_affiliate_id is distinct from ctx->>'source_affiliate_id'
  or g.source_product_id is distinct from ctx->>'source_product_id' or g.whop_user_id is distinct from ctx->>'user_id'
  or g.client_id<>p_client_id or g.code is distinct from ctx->>'code' or g.reference is distinct from ctx->>'reference'
  or g.showcase_revision<>(ctx->>'showcase_revision')::integer or g.general_affiliate_id<>p_general_affiliate_id then return 'blocked';end if;
 return 'recorded';
end $$;

-- Internal importer predicate. Even durable evidence applies only to the
-- unchanged reviewed product connection and exact currently consented
-- request/attempt. The import RPC separately checks live OAuth, ownership,
-- profile, alias consent, Reto enrollment, payment, collected fee and dedupe.
create function public.reto_whop_general_proof_matches(p_connection public.whop_single_affiliate_connections,p_client_id text,p_affiliate_id text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from public.whop_reto_merchant_general_proofs g
  join public.whop_reto_merchant_requests r on r.owner_id=g.owner_id and r.seller_id=g.seller_id and r.whop_user_id=g.whop_user_id
    and r.client_id=g.client_id and r.code=g.code and r.reference=g.reference and r.connection_revision=g.connection_revision-1
    and r.showcase_revision=g.showcase_revision and r.consent_version=1
  join public.whop_reto_merchant_approval_attempts a on a.attempt_id=g.attempt_id and a.owner_id=g.owner_id and a.seller_id=g.seller_id
    and a.whop_user_id=g.whop_user_id and a.client_id=g.client_id and a.code=g.code and a.reference=g.reference
    and a.connection_revision=g.connection_revision and a.showcase_revision=g.showcase_revision
    and a.outcome in('already_active','created') and a.finished_at is not null
  where (p_connection).state='revisada' and (p_connection).proof_kind='product_affiliate' and (p_connection).consent_version=2
   and (p_connection).reviewed_by is null and r.consented_at<=(p_connection).reviewed_at
   and g.owner_id=(p_connection).owner_id and g.seller_id=(p_connection).seller_id and g.whop_user_id=(p_connection).whop_user_id
   and g.connection_revision=(p_connection).revision and g.showcase_revision=(p_connection).showcase_revision
   and g.code=(p_connection).code and g.reference=(p_connection).reference and g.source_affiliate_id=(p_connection).affiliate_id
   and g.source_product_id=(p_connection).proof_product_id and g.client_id=p_client_id and g.general_affiliate_id=p_affiliate_id
   and a.claimed_at >= (p_connection).reviewed_at and a.finished_at<=g.verified_at and g.verified_at<=statement_timestamp()
 )
$$;
revoke all on function public.whop_reto_merchant_general_proof_context(uuid,uuid,uuid,integer,text),public.read_whop_reto_merchant_general_proof_status(uuid,uuid,uuid,integer,text),public.record_whop_reto_merchant_general_proof(uuid,uuid,uuid,integer,text,uuid,text),public.reto_whop_general_proof_matches(public.whop_single_affiliate_connections,text,text) from public,anon,authenticated,service_role;
grant execute on function public.read_whop_reto_merchant_general_proof_status(uuid,uuid,uuid,integer,text),public.record_whop_reto_merchant_general_proof(uuid,uuid,uuid,integer,text,uuid,text) to service_role;

-- Replace only the binding predicates in the established audited importer.
-- All payment, fee, pilot, eligibility and immutable-credit logic is intact.
create or replace function public.import_reto_whop_sales_payment(p_lease uuid,p_proof jsonb,p_digest text,p_client_id text)
returns text language plpgsql security definer set search_path='' as $$
declare sync public.reto_whop_sales_sync_state%rowtype; prior public.reto_whop_sales_imports%rowtype;
 owner uuid; matches integer; test boolean;
 sale uuid; reference text; event text; product text; variant text; payment text; uid text; aff text;
 gross bigint; commission bigint; gc text; cc text; paid timestamptz; observed timestamptz; d date;
begin
 select * into sync from public.reto_whop_sales_sync_state where singleton and lease_id=p_lease and expires_at>statement_timestamp() for update;
 if not found then return 'invalid';end if;
 if jsonb_typeof(p_proof)<>'object' or p_proof is null or octet_length(p_proof::text)>4096
  or (select count(*) from jsonb_object_keys(p_proof))<>15
  or not(p_proof ?& array['paymentId','merchantId','productId','variantId','membershipId','affiliateId','affiliateUserId','saleDate','grossCurrency','grossMinor','commissionCurrency','commissionMinor','paidAt','updatedAt','verifiedKind'])
  or p_proof->>'verifiedKind' is distinct from 'whop_paid_membership_fee'
  or p_digest is null or p_digest!~'^[a-f0-9]{64}$' or p_client_id is null or p_client_id!~'^app_[A-Za-z0-9]{1,80}$'
  or p_proof->>'merchantId' is distinct from 'biz_wCQ2aqZn3wJXuV'
  or coalesce(p_proof->>'paymentId','')!~'^pay_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'productId','')!~'^prod_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'variantId','')!~'^plan_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'membershipId','')!~'^mem_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'affiliateId','')!~'^aff_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'affiliateUserId','')!~'^user_[A-Za-z0-9]{1,80}$'
  or coalesce(p_proof->>'grossCurrency','') not in('ARS','USD') or coalesce(p_proof->>'commissionCurrency','') not in('ARS','USD')
  or jsonb_typeof(p_proof->'grossMinor')<>'number' or coalesce(p_proof->>'grossMinor','')!~'^[1-9][0-9]{0,11}$'
  or jsonb_typeof(p_proof->'commissionMinor')<>'number' or coalesce(p_proof->>'commissionMinor','')!~'^[1-9][0-9]{0,11}$'
  or coalesce(p_proof->>'saleDate','')!~'^2026-12-[0-9]{2}$'
  or coalesce(p_proof->>'paidAt','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}T' or coalesce(p_proof->>'updatedAt','')!~'^20[0-9]{2}-[0-9]{2}-[0-9]{2}T'
 then return 'invalid';end if;
 begin
  paid:=(p_proof->>'paidAt')::timestamptz; observed:=(p_proof->>'updatedAt')::timestamptz;d:=(p_proof->>'saleDate')::date;
 exception when data_exception then return 'invalid';
 end;
 if d<>timezone('America/Argentina/Cordoba',paid)::date or d<date '2026-12-01' or d>date '2026-12-31'
 or paid>statement_timestamp()+interval '1 minute' or observed<paid or observed>statement_timestamp()+interval '1 minute' then return 'invalid';end if;
 gross:=(p_proof->>'grossMinor')::bigint;commission:=(p_proof->>'commissionMinor')::bigint;gc:=p_proof->>'grossCurrency';cc:=p_proof->>'commissionCurrency';
 if gross>100000000000 or commission>100000000000 or commission*(case cc when 'USD' then 1700 else 1 end)>gross*(case gc when 'USD' then 1700 else 1 end)
 then return 'invalid';end if;
 product:=p_proof->>'productId';variant:=p_proof->>'variantId';payment:=p_proof->>'paymentId';uid:=p_proof->>'affiliateUserId';aff:=p_proof->>'affiliateId';
 test:= (product='prod_ufavRQrOYmJtU' and variant='plan_PBNsRiBM6CtHw') or (product='prod_ocZucfjy5TLeg' and variant='plan_WfXisau6HybsW');
 if test<>(sync.lease_mode='pilot') or (not test and product in('prod_ufavRQrOYmJtU','prod_ocZucfjy5TLeg')) then return 'skipped';end if;
 select * into prior from public.reto_whop_sales_imports where payment_id=payment for update;
 if found then
  if prior.is_test<>test then return 'skipped';end if;
  if prior.sale_id is null then return 'manual_collision';end if;
  if prior.review_reason is not null then return 'review_required';end if;
  if prior.proof_digest=p_digest and prior.whop_user_id=uid and prior.affiliate_id=aff and prior.product_id=product and prior.variant_id=variant then return 'already_imported';end if;
  if not sync.dry_run then update public.reto_whop_sales_imports set review_reason='provider_changed',review_required_at=statement_timestamp() where payment_id=payment;end if;
  return 'review_required';
 end if;
 -- Real sales only for the current verified public catalog. Test products
 -- never enter this branch and never qualify for a real ranking.
 if not test then
  perform 1 from public.whop_catalogo_public_snapshot m where m.key='mujerblack'
   and m.observed_at between statement_timestamp()-interval '48 hours' and statement_timestamp()+interval '1 minute'
   and (select count(*) from jsonb_array_elements(m.items) x where x->>'productId'=product and x->>'variantId'=variant)=1 for share;
  if not found then return 'skipped';end if;
 end if;
 -- Resolve owner server-side from exact seller, stable Whop subject, and
 -- account-level affiliate ID (or exact product-specific binding + subject).
 select count(*) into matches from public.whop_single_affiliate_connections c
 where c.seller_id='biz_wCQ2aqZn3wJXuV' and c.whop_user_id=uid and c.state='revisada';
 if matches<>1 then return 'skipped';end if;
 select c.owner_id into owner from public.whop_single_affiliate_connections c
 where c.seller_id='biz_wCQ2aqZn3wJXuV' and c.whop_user_id=uid and c.state='revisada'
  and ((c.proof_kind='legacy_affiliate' and c.affiliate_id=aff) or (c.proof_kind='product_affiliate' and c.proof_product_id=product) or public.reto_whop_general_proof_matches(c,p_client_id,aff));
 if owner is null or test<>(owner in('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)) then return 'skipped';end if;
 perform 1 from public.perfiles where id=owner and estado='activa' and rol='alumna' for update;
 if not found then return 'skipped';end if;
 perform 1 from auth.users where id=owner and email is not null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then return 'skipped';end if;
 perform 1 from public.whop_single_affiliate_connections c join public.whop_oauth_verified_identities i on i.owner_id=c.owner_id and i.whop_user_id=c.whop_user_id
 where c.owner_id=owner and c.state='revisada' and c.seller_id='biz_wCQ2aqZn3wJXuV' and c.whop_user_id=uid
 and ((c.proof_kind='legacy_affiliate' and c.affiliate_id=aff) or (c.proof_kind='product_affiliate' and c.proof_product_id=product) or public.reto_whop_general_proof_matches(c,p_client_id,aff))
 and c.consent_version=2 and i.issuer='https://api.whop.com' and i.client_id=p_client_id and i.revoked_at is null and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
 for share of c,i;
 if not found then return 'skipped';end if;
 perform 1 from public.catalogo_personal_aliases a join public.whop_single_affiliate_connections c on c.owner_id=a.owner_id and c.showcase_revision=a.revision_muestra
 where a.owner_id=owner and a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null for share of a;
 if not found then return 'skipped';end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=owner and estado='aprobada' for share;
 if not found then return 'skipped';end if;
 perform 1 from public.reto_encuesta_respuestas e join public.reto_encuesta_versiones v on v.id=e.version_id and v.version=e.version and v.edicion=e.edicion and v.estado='publicada'
 where e.usuaria_id=owner and e.edicion='reto-diciembre-2026' and e.completado_at is not null and e.completado_at<=statement_timestamp() for share of e,v;
 if not found then return 'skipped';end if;
 if (test and not public.reto_business_test_eligible(owner)) or (not test and not public.reto_business_eligible(owner)) then return 'skipped';end if;
 reference:=encode(sha256(convert_to('whop'||chr(10)||payment,'UTF8')),'hex'); event:='whop:'||payment||':credit';
 if exists(select 1 from public.reto_business_sales where is_test=test and provider='whop' and
  (reference_digest=reference or (origin='manual' and owner_id=owner and sale_date=d and gross_currency=gc and claimed_gross_minor=gross))) then
  if not sync.dry_run then
   insert into public.reto_whop_sales_imports(payment_id,owner_id,affiliate_id,whop_user_id,product_id,variant_id,is_test,proof_digest,review_reason,review_required_at)
   values(payment,owner,aff,uid,product,variant,test,p_digest,'manual_collision',statement_timestamp()) on conflict do nothing;
  end if;
  return 'manual_collision';
 end if;
 if sync.dry_run then return 'would_import';end if;
 sale:=gen_random_uuid();
 insert into public.reto_business_sales(id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,commission_currency,claimed_commission_minor)
 values(sale,owner,'whop',test,'whop',reference,d,gc,gross,cc,commission) on conflict do nothing;
 if not found then return 'manual_collision';end if;
 insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,provider_event_id,provider_payload_digest,provider_verified_at)
 values(event,sale,owner,'credit','whop',case gc when 'ARS' then gross else 0 end,case gc when 'USD' then gross else 0 end,
  case cc when 'ARS' then commission else 0 end,case cc when 'USD' then commission else 0 end,true,cc,event,p_digest,statement_timestamp());
 insert into public.reto_business_reviews(sale_id,revision,action,origin,provider_event_id) values(sale,2,'approved','whop',event);
 update public.reto_business_sales set state='approved',revision=2 where id=sale and state='pending' and revision=1;
 insert into public.reto_whop_sales_imports(payment_id,sale_id,owner_id,affiliate_id,whop_user_id,product_id,variant_id,is_test,proof_digest)
 values(payment,sale,owner,aff,uid,product,variant,test,p_digest);
 return 'imported';
end $$;

comment on table public.whop_reto_merchant_general_proofs is 'Immutable same-subject account permission from exact provider read after explicit merchant approval. Does not alter product proof or financial ledger.';
commit;
