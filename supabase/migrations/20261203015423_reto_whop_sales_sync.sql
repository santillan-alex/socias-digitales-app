-- Conservative read-only Whop provider import into the append-only Reto ledger.
-- No checkouts, purchases, inventory, provider mutations, roles or access grants.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.reto_whop_sales_sync_state(
 singleton boolean primary key default true check(singleton),
 lease_id uuid,
 lease_mode text check(lease_mode in ('pilot','live')),
 dry_run boolean,
 started_at timestamptz,
 expires_at timestamptz,
 last_finished_at timestamptz,
 last_counts jsonb,
 check((lease_id is null and lease_mode is null and dry_run is null and expires_at is null)
    or (lease_id is not null and lease_mode is not null and dry_run is not null and started_at is not null and expires_at>started_at))
);
insert into public.reto_whop_sales_sync_state(singleton) values(true);

-- Private provider IDs, never included in the public/learner projections.
create table public.reto_whop_sales_imports(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 sale_id uuid unique references public.reto_business_sales(id) on delete restrict,
 owner_id uuid not null,
 affiliate_id text not null check(affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 product_id text not null check(product_id~'^prod_[A-Za-z0-9]{1,80}$'),
 variant_id text not null check(variant_id~'^plan_[A-Za-z0-9]{1,80}$'),
 is_test boolean not null,
 proof_digest text not null check(proof_digest~'^[a-f0-9]{64}$'),
 verified_at timestamptz not null default statement_timestamp(),
 review_reason text check(review_reason in ('manual_collision','not_paid','refund_or_dispute','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed')),
 review_required_at timestamptz,
 check ((review_reason is null)=(review_required_at is null)),
 check (sale_id is not null or review_reason is not distinct from 'manual_collision'),
 check(is_test=(owner_id in('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)))
);
alter table public.reto_whop_sales_sync_state enable row level security;
alter table public.reto_whop_sales_imports enable row level security;
revoke all on public.reto_whop_sales_sync_state,public.reto_whop_sales_imports from public,anon,authenticated,service_role;
grant select(last_counts,last_finished_at,started_at,expires_at) on public.reto_whop_sales_sync_state to service_role;
grant select(payment_id,review_reason,sale_id,is_test) on public.reto_whop_sales_imports to service_role;

create function public.claim_reto_whop_sales_sync(p_mode text,p_dry_run boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare token uuid;
begin
 if p_mode not in('pilot','live') or p_mode is null or p_dry_run is null then return null;end if;
 update public.reto_whop_sales_sync_state set lease_id=gen_random_uuid(),lease_mode=p_mode,dry_run=p_dry_run,
  started_at=statement_timestamp(),expires_at=statement_timestamp()+interval '3 minutes'
 where singleton and (lease_id is null or expires_at<=statement_timestamp())
  and (started_at is null or started_at<=statement_timestamp()-interval '2 minutes')
 returning lease_id into token;
 return token;
end $$;

create function public.finish_reto_whop_sales_sync(p_lease uuid,p_counts jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if jsonb_typeof(p_counts)<>'object' or p_counts is null or (select count(*) from jsonb_object_keys(p_counts))<>10 or octet_length(p_counts::text)>2000
  or exists(select 1 from jsonb_each(p_counts) where key not in ('status','dryRun','mode','seen','imported','wouldImport','alreadyImported','reviewRequired','manualCollision','skipped')
   or (key not in('status','dryRun','mode') and (jsonb_typeof(value)<>'number' or value::text!~'^\d{1,5}$')))
  or p_counts->>'status' not in ('lista','denegado','incompleto','error') or p_counts->>'mode' not in('pilot','live')
  or jsonb_typeof(p_counts->'dryRun')<>'boolean' then return false;end if;
 update public.reto_whop_sales_sync_state set lease_id=null,lease_mode=null,dry_run=null,expires_at=null,last_counts=p_counts,last_finished_at=statement_timestamp()
 where singleton and lease_id=p_lease and lease_mode=p_counts->>'mode' and dry_run=(p_counts->>'dryRun')::boolean and expires_at>statement_timestamp();
 return found;
end $$;

-- A review marker does NOT alter a paid sale or its commission: the existing
-- ledger requires exact provider-backed refund amounts before a reversal.
create function public.review_reto_whop_sales_payment(p_lease uuid,p_payment text,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare s public.reto_whop_sales_sync_state%rowtype; i public.reto_whop_sales_imports%rowtype;
begin
 select * into s from public.reto_whop_sales_sync_state where singleton and lease_id=p_lease and expires_at>statement_timestamp() for update;
 if not found or p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_reason is null
  or p_reason not in ('not_paid','refund_or_dispute','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed') then return 'invalid';end if;
 select * into i from public.reto_whop_sales_imports where payment_id=p_payment for update;
 if not found or i.sale_id is null or i.is_test<>(s.lease_mode='pilot') then return 'skipped';end if;
 if not s.dry_run then
  update public.reto_whop_sales_imports set review_reason=p_reason,review_required_at=coalesce(review_required_at,statement_timestamp())
  where payment_id=p_payment and (review_reason is null or review_reason<>'refund_or_dispute');
 end if;
 return 'review_required';
end $$;

-- Each candidate is the allowlisted, sanitized projection of payment +
-- membership + collected affiliate fees fetched by the service directly.
-- No code, customer email, price estimate or merchant-supplied transaction is
-- accepted from a browser. A stable payment ID and exact current account proof.
create function public.import_reto_whop_sales_payment(p_lease uuid,p_proof jsonb,p_digest text,p_client_id text)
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
  and ((c.proof_kind='legacy_affiliate' and c.affiliate_id=aff) or (c.proof_kind='product_affiliate' and c.proof_product_id=product));
 if owner is null or test<>(owner in('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)) then return 'skipped';end if;
 perform 1 from public.perfiles where id=owner and estado='activa' and rol='alumna' for update;
 if not found then return 'skipped';end if;
 perform 1 from auth.users where id=owner and email is not null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then return 'skipped';end if;
 perform 1 from public.whop_single_affiliate_connections c join public.whop_oauth_verified_identities i on i.owner_id=c.owner_id and i.whop_user_id=c.whop_user_id
 where c.owner_id=owner and c.state='revisada' and c.seller_id='biz_wCQ2aqZn3wJXuV' and c.whop_user_id=uid
 and ((c.proof_kind='legacy_affiliate' and c.affiliate_id=aff) or (c.proof_kind='product_affiliate' and c.proof_product_id=product))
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

revoke all on function public.claim_reto_whop_sales_sync(text,boolean),public.finish_reto_whop_sales_sync(uuid,jsonb),public.review_reto_whop_sales_payment(uuid,text,text),public.import_reto_whop_sales_payment(uuid,jsonb,text,text) from public,anon,authenticated,service_role;
grant execute on function public.claim_reto_whop_sales_sync(text,boolean),public.finish_reto_whop_sales_sync(uuid,jsonb),public.review_reto_whop_sales_payment(uuid,text,text),public.import_reto_whop_sales_payment(uuid,jsonb,text,text) to service_role;
comment on table public.reto_whop_sales_imports is 'Provider-verified Whop Reto sales audit and review flags; no customer PII, no commission estimates, no automatic refunds without exact reversals.';
commit;
