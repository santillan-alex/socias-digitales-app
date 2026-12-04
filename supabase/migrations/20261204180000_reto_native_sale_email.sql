-- One private confirmation per NEW, exact native Whop credit. No historical
-- backfill, no manual commissions, no payment/stock/ranking mutations.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_whop_venta_email_outbox(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 sale_id uuid unique not null,
 owner_id uuid not null,
 affiliate_id text not null check(affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 product_id text not null check(product_id~'^prod_[A-Za-z0-9]{1,80}$'),
 variant_id text not null check(variant_id~'^plan_[A-Za-z0-9]{1,80}$'),
 proof_digest text not null check(proof_digest~'^[a-f0-9]{64}$'),
 state text not null default 'pending' check(state in('pending','claimed','dispatch','sent','held')),
 created_at timestamptz not null default statement_timestamp(),
 next_at timestamptz not null default statement_timestamp(),
 claim_id uuid,
 claim_until timestamptz,
 claim_count integer not null default 0 check(claim_count between 0 and 8),
 first_dispatch_at timestamptz,
 payload_digest text check(payload_digest is null or payload_digest~'^[a-f0-9]{64}$'),
 sent_at timestamptz,
 provider_message_id text check(provider_message_id is null or provider_message_id~'^[A-Za-z0-9_-]{1,128}$'),
 failure text check(failure is null or failure in('eligible_changed','provider_unknown','address_unverified','payload_changed','dispatch_unknown','provider_rejected','expired','budget_hold')),
 check((claim_id is null)=(claim_until is null)),
 check((state in('claimed','dispatch'))=(claim_id is not null)),
 check((first_dispatch_at is null)=(payload_digest is null)),
 check((state='sent')=(sent_at is not null and provider_message_id is not null))
);
create index reto_whop_venta_email_due on public.reto_whop_venta_email_outbox(next_at) where state in('pending','claimed','dispatch');
create index reto_whop_venta_email_budget on public.reto_whop_venta_email_outbox(first_dispatch_at) where first_dispatch_at is not null;
alter table public.reto_whop_venta_email_outbox enable row level security;
revoke all on public.reto_whop_venta_email_outbox from public,anon,authenticated,service_role;

create function public.encolar_reto_whop_venta_email_v1() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.is_test or new.product_id in('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg') or new.sale_id is null or new.review_reason is not null or not exists(
  select 1 from public.reto_whop_inbox_jobs j where j.payment_id=new.payment_id and j.status='claimed' and j.risk_reason is null
 ) or not exists(
  select 1 from public.reto_whop_inbox_events e where e.payment_id=new.payment_id and e.event_type='payment.succeeded' and e.account_id='biz_wCQ2aqZn3wJXuV' and e.disposition='queued'
 ) or not exists(
  select 1 from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.id=new.sale_id and s.owner_id=new.owner_id and not s.is_test and s.origin='whop' and s.provider='whop' and s.state='approved'
   and l.kind='credit' and l.origin='whop' and l.commission_known and l.provider_event_id='whop:'||new.payment_id||':credit' and l.provider_payload_digest=new.proof_digest
 ) then return new;end if;
 insert into public.reto_whop_venta_email_outbox(payment_id,sale_id,owner_id,affiliate_id,whop_user_id,product_id,variant_id,proof_digest)
 values(new.payment_id,new.sale_id,new.owner_id,new.affiliate_id,new.whop_user_id,new.product_id,new.variant_id,new.proof_digest) on conflict do nothing;
 return new;
end $$;
create trigger reto_venta_email_after_native_import after insert on public.reto_whop_sales_imports for each row execute function public.encolar_reto_whop_venta_email_v1();

-- Private service-role verification of the exact native sale and its owner.
-- No address, email, customer identity or receipt leaves this SQL projection.
create function public.reto_whop_venta_email_contexto_v1(o public.reto_whop_venta_email_outbox)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('paymentId',o.payment_id,'saleId',o.sale_id,'ownerId',o.owner_id,'affiliateId',o.affiliate_id,'affiliateUserId',o.whop_user_id,
 'productId',o.product_id,'variantId',o.variant_id,'proofDigest',o.proof_digest,'grossCurrency',s.gross_currency,'grossMinor',s.claimed_gross_minor,
 'commissionCurrency',s.commission_currency,'commissionMinor',s.claimed_commission_minor,'saleDate',s.sale_date,'claimId',o.claim_id)
 from public.reto_whop_sales_imports i
 join public.reto_business_sales s on s.id=i.sale_id and s.owner_id=i.owner_id
 join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
 join public.reto_whop_inbox_jobs j on j.payment_id=i.payment_id
 where i.payment_id=o.payment_id and i.sale_id=o.sale_id and i.owner_id=o.owner_id and i.affiliate_id=o.affiliate_id and i.whop_user_id=o.whop_user_id
 and i.product_id=o.product_id and i.product_id not in('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg') and i.variant_id=o.variant_id and i.proof_digest=o.proof_digest and i.review_reason is null and not i.is_test
 and s.origin='whop' and s.provider='whop' and not s.is_test and s.state='approved' and s.edition='2026-12'
 and s.gross_currency=s.commission_currency and s.claimed_gross_minor>0 and s.claimed_commission_minor>0 and s.claimed_commission_minor<=s.claimed_gross_minor
 and l.kind='credit' and l.origin='whop' and l.commission_known and l.commission_currency=s.commission_currency and l.provider_event_id='whop:'||i.payment_id||':credit' and l.provider_payload_digest=o.proof_digest
 and l.gross_ars_minor=case s.gross_currency when 'ARS' then s.claimed_gross_minor else 0 end and l.gross_usd_minor=case s.gross_currency when 'USD' then s.claimed_gross_minor else 0 end
 and l.commission_ars_minor=case s.commission_currency when 'ARS' then s.claimed_commission_minor else 0 end and l.commission_usd_minor=case s.commission_currency when 'USD' then s.claimed_commission_minor else 0 end
 and j.status='done' and j.risk_reason is null and public.reto_whop_sale_review_reason(s.id)='clear' and not public.reto_pedido_risk(i.payment_id)
 and not exists(select 1 from public.reto_business_ledger reversal where reversal.sale_id=s.id and reversal.kind='refund')
 and public.reto_business_eligible(o.owner_id)
 and exists(select 1 from public.preferencias_email p where p.usuaria_id=o.owner_id and p.acepta_email is true)
 and exists(select 1 from public.whop_single_affiliate_connections b where b.owner_id=o.owner_id and b.seller_id='biz_wCQ2aqZn3wJXuV' and b.state='revisada' and b.whop_user_id=o.whop_user_id and b.affiliate_id=o.affiliate_id)
 and exists(select 1 from auth.users u where u.id=o.owner_id and u.email_confirmed_at is not null and u.email is not null and u.is_anonymous is false and (u.banned_until is null or u.banned_until<=statement_timestamp()))
$$;

create function public.tomar_reto_whop_venta_email_v1(p_claim uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare o public.reto_whop_venta_email_outbox%rowtype;x jsonb;
begin
 if p_claim is null then return jsonb_build_object('status','invalid');end if;
 -- Bounded stale cleanup and lease recovery. Never retry after Resend's
 -- documented key retention period (20h local maximum vs 24h provider).
 update public.reto_whop_venta_email_outbox set state='held',failure='expired',claim_id=null,claim_until=null
 where payment_id in(select payment_id from public.reto_whop_venta_email_outbox
 where state in('pending','claimed','dispatch') and (claim_until is null or claim_until<=statement_timestamp())
 and ((first_dispatch_at is not null and first_dispatch_at<=statement_timestamp()-interval '20 hours') or created_at<=statement_timestamp()-interval '48 hours' or claim_count>=8)
 order by created_at limit 100 for update skip locked);
 for o in select * from public.reto_whop_venta_email_outbox where state in('pending','claimed','dispatch')
  and next_at<=statement_timestamp() and (claim_until is null or claim_until<=statement_timestamp()) and claim_count<8
  order by next_at,created_at limit 10 for update skip locked
 loop
  x:=public.reto_whop_venta_email_contexto_v1(o);
  if x is null then
   update public.reto_whop_venta_email_outbox set state='held',failure='eligible_changed',claim_id=null,claim_until=null where payment_id=o.payment_id;
   continue;
  end if;
  update public.reto_whop_venta_email_outbox set state='claimed',claim_id=p_claim,claim_until=statement_timestamp()+interval '3 minutes',claim_count=claim_count+1 where payment_id=o.payment_id returning * into o;
  return jsonb_build_object('status','claimed','job',public.reto_whop_venta_email_contexto_v1(o));
 end loop;
 return jsonb_build_object('status','empty');
end $$;

-- Recheck exact current sale immediately before the only outbound operation.
-- Only hashes (not email plaintext) are retained/compared. The reservation
-- counts a potential provider acceptance; a retry reuses the same immutable
-- payload/key and cannot consume another new-email budget.
create function public.reservar_reto_whop_venta_email_v1(p_payment text,p_claim uuid,p_proof_digest text,p_email_digest text,p_payload_digest text,p_daily integer,p_monthly integer)
returns text language plpgsql security definer set search_path='' as $$
declare o public.reto_whop_venta_email_outbox%rowtype;d timestamptz;m timestamptz;
begin
 if p_payment is null or p_claim is null or p_proof_digest is null or p_proof_digest!~'^[a-f0-9]{64}$' or p_email_digest is null or p_email_digest!~'^[a-f0-9]{64}$' or p_payload_digest is null or p_payload_digest!~'^[a-f0-9]{64}$' or p_daily is null or p_daily not between 1 and 100 or p_monthly is null or p_monthly not between 1 and 3000 then return 'invalid';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-venta-email-budget',0));
 select * into o from public.reto_whop_venta_email_outbox where payment_id=p_payment and state='claimed' and claim_id=p_claim and claim_until>statement_timestamp() for update;
 if o.payment_id is null or o.proof_digest<>p_proof_digest then return 'stale';end if;
 perform 1 from public.reto_whop_sales_imports where payment_id=p_payment for share;
 perform 1 from public.reto_whop_inbox_jobs where payment_id=p_payment for share;
 perform 1 from public.preferencias_email where usuaria_id=o.owner_id for share;
 if public.reto_whop_venta_email_contexto_v1(o) is null then
  update public.reto_whop_venta_email_outbox set state='held',failure='eligible_changed',claim_id=null,claim_until=null where payment_id=p_payment;return 'held';
 end if;
 if not exists(select 1 from auth.users u where u.id=o.owner_id and u.email_confirmed_at is not null and encode(sha256(convert_to(lower(btrim(u.email)),'UTF8')),'hex')=p_email_digest) then
  update public.reto_whop_venta_email_outbox set state='held',failure='address_unverified',claim_id=null,claim_until=null where payment_id=p_payment;return 'held';
 end if;
 if o.first_dispatch_at is not null then
  if o.first_dispatch_at<=statement_timestamp()-interval '20 hours' or o.payload_digest<>p_payload_digest then
   update public.reto_whop_venta_email_outbox set state='held',failure='payload_changed',claim_id=null,claim_until=null where payment_id=p_payment;return 'held';
  end if;
 else
  d:=date_trunc('day',statement_timestamp() at time zone 'UTC') at time zone 'UTC';
  m:=date_trunc('month',statement_timestamp() at time zone 'UTC') at time zone 'UTC';
  if (select count(*) from public.reto_whop_venta_email_outbox where first_dispatch_at>=d)>=p_daily or (select count(*) from public.reto_whop_venta_email_outbox where first_dispatch_at>=m)>=p_monthly then
   update public.reto_whop_venta_email_outbox set state='pending',failure='budget_hold',next_at=least(d+interval '1 day',m+interval '1 month'),claim_id=null,claim_until=null where payment_id=p_payment;return 'budget';
  end if;
 end if;
 update public.reto_whop_venta_email_outbox set state='dispatch',first_dispatch_at=coalesce(first_dispatch_at,statement_timestamp()),payload_digest=coalesce(payload_digest,p_payload_digest),failure=null where payment_id=p_payment;
 return 'reserved';
end $$;

create function public.finalizar_reto_whop_venta_email_v1(p_payment text,p_claim uuid,p_result text,p_reason text,p_message_id text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.reto_whop_venta_email_outbox%rowtype;
begin
 if p_payment is null or p_claim is null or p_result is null or p_result not in('sent','retry','held') or (p_result='sent' and (p_message_id is null or p_message_id!~'^[A-Za-z0-9_-]{1,128}$' or p_reason is not null)) or (p_result<>'sent' and (p_message_id is not null or p_reason is null or p_reason not in('eligible_changed','provider_unknown','address_unverified','payload_changed','dispatch_unknown','provider_rejected','budget_hold'))) then return 'invalid';end if;
 select * into o from public.reto_whop_venta_email_outbox where payment_id=p_payment and claim_id=p_claim and state in('claimed','dispatch') for update;
 if o.payment_id is null then return 'stale';end if;
 if p_result='sent' then
  if o.state<>'dispatch' then return 'invalid';end if;
  update public.reto_whop_venta_email_outbox set state='sent',sent_at=statement_timestamp(),provider_message_id=p_message_id,claim_id=null,claim_until=null,failure=null where payment_id=p_payment;return 'sent';
 elsif p_result='retry' and o.claim_count<8 and o.created_at>statement_timestamp()-interval '48 hours' and (o.first_dispatch_at is null or o.first_dispatch_at>statement_timestamp()-interval '20 hours') then
  update public.reto_whop_venta_email_outbox set state='pending',failure=p_reason,next_at=statement_timestamp()+case when p_reason='budget_hold' then interval '2 hours' else interval '4 minutes' end,claim_id=null,claim_until=null where payment_id=p_payment;return 'retry';
 else
  update public.reto_whop_venta_email_outbox set state='held',failure=p_reason,claim_id=null,claim_until=null where payment_id=p_payment;return 'held';
 end if;
end $$;

revoke all on function public.encolar_reto_whop_venta_email_v1(),public.reto_whop_venta_email_contexto_v1(public.reto_whop_venta_email_outbox),public.tomar_reto_whop_venta_email_v1(uuid),public.reservar_reto_whop_venta_email_v1(text,uuid,text,text,text,integer,integer),public.finalizar_reto_whop_venta_email_v1(text,uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.tomar_reto_whop_venta_email_v1(uuid),public.reservar_reto_whop_venta_email_v1(text,uuid,text,text,text,integer,integer),public.finalizar_reto_whop_venta_email_v1(text,uuid,text,text,text) to service_role;
commit;
