-- Internal exceptional commission declarations ONLY. Never create an attributed
-- Whop sale, change a provider payment, grant points, or execute a transfer.
-- All declaration amounts are expressed only in Argentine peso cents.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_internal_commission_adjustments(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 id uuid not null unique default gen_random_uuid(),
 owner_id uuid not null references public.perfiles(id) on delete restrict,
 recipient_whop_user_id text not null check(recipient_whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 approved_by uuid not null references public.perfiles(id) on delete restrict,
 source text not null default 'admin_declaration' check(source='admin_declaration'),
 signed_event_id text not null references public.reto_whop_inbox_events(message_id) on delete restrict,
 signed_event_digest text not null check(signed_event_digest~'^[0-9a-f]{64}$'),
 provider_proof_kind text not null default 'multi_line_no_affiliate_fee' check(provider_proof_kind='multi_line_no_affiliate_fee'),
 provider_proof_digest text not null check(provider_proof_digest~'^[0-9a-f]{64}$'),
 physical_line_count integer not null check(physical_line_count between 2 and 100),
 provider_gross_ars_minor bigint not null check(provider_gross_ars_minor between 1 and 100000000000),
 provider_gross_usd_minor bigint check(provider_gross_usd_minor between 1 and 100000000000),
 rate_bps integer not null check(rate_bps=3000),
 commission_ars_minor bigint generated always as ((provider_gross_ars_minor*rate_bps+5000)/10000) stored,
 provider_paid_at timestamptz not null,
 provider_updated_at timestamptz not null,
 declared_at timestamptz not null default statement_timestamp(),
 check(timezone('America/Argentina/Cordoba',provider_paid_at)::date between date '2026-12-01' and date '2026-12-31'),
 check(provider_paid_at<=provider_updated_at and provider_updated_at<=declared_at+interval '1 minute'),
 check(commission_ars_minor>0 and commission_ars_minor<=provider_gross_ars_minor)
);
alter table public.reto_internal_commission_adjustments enable row level security;
revoke all on public.reto_internal_commission_adjustments from public,anon,authenticated,service_role;
create index reto_internal_commission_owner_on_date on public.reto_internal_commission_adjustments(owner_id,declared_at,id);
-- Dynamic status makes an exception non-payable for future provider credit,
-- refund/dispute/conflict or duplicate manual entry. No ledger/rank is touched.
create function public.reto_internal_commission_state(p_row public.reto_internal_commission_adjustments)
returns text language sql stable security invoker set search_path='' as $$
 select case
  when exists(select 1 from public.reto_whop_inbox_jobs j where j.payment_id=p_row.payment_id and
   (j.risk_reason is not null or j.last_reason in('refund_or_dispute','event_conflict','not_paid','payment_incomplete','provider_changed') or j.status='held' and coalesce(j.last_reason not in('affiliate_unverified','attempt_limit'),true)))
   or exists(select 1 from public.reto_whop_inbox_events e where e.account_id='biz_wCQ2aqZn3wJXuV' and e.payment_id=p_row.payment_id and (e.event_type<>'payment.succeeded' or e.conflict_at is not null))
   then 'revision_pago'
  when exists(select 1 from public.reto_whop_sales_imports i where i.payment_id=p_row.payment_id) then
   case when exists(select 1 from public.reto_whop_sales_imports i where i.payment_id=p_row.payment_id and not i.is_test and i.owner_id=p_row.owner_id and i.sale_id is not null and i.review_reason is null) then 'atribucion_proveedor' else 'registro_existente' end
  when exists(select 1 from public.reto_business_sales s where not s.is_test and s.provider='whop' and (
   s.reference_digest=encode(sha256(convert_to('whop'||chr(10)||p_row.payment_id,'UTF8')),'hex') or (s.origin='manual' and s.owner_id=p_row.owner_id and s.sale_date=timezone('America/Argentina/Cordoba',p_row.provider_paid_at)::date and s.gross_currency='ARS' and s.claimed_gross_minor=p_row.provider_gross_ars_minor))) then 'registro_existente'
  else 'pendiente' end
$$;
-- Only an active verified admin session and a fresh exact successful payment
-- checked by trusted server code may declare the pending amount. The owner
-- association is the admin's express declaration, not provider attribution.
create function public.registrar_reto_comision_interna(p_actor uuid,p_session uuid,p_payment text,p_owner uuid,p_gross bigint,p_rate integer,p_paid_at timestamptz,p_updated_at timestamptz,p_subject text,p_line_count integer,p_proof_digest text,p_provider_gross_usd_minor bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare prior public.reto_internal_commission_adjustments%rowtype;j public.reto_whop_inbox_jobs%rowtype;e public.reto_whop_inbox_events%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_owner is null or p_owner=p_actor or p_gross is null or p_gross not between 1 and 100000000000 or p_rate is null or p_rate<>3000 or (p_gross*p_rate+5000)/10000<1
 or p_provider_gross_usd_minor is not null and p_provider_gross_usd_minor not between 1 and 100000000000
 or p_subject is null or p_subject!~'^user_[A-Za-z0-9]{1,80}$' or p_line_count is null or p_line_count not between 2 and 100 or p_proof_digest is null or p_proof_digest!~'^[0-9a-f]{64}$'
 or p_paid_at is null or p_updated_at is null or p_paid_at>p_updated_at or p_updated_at>statement_timestamp()+interval '1 minute' or timezone('America/Argentina/Cordoba',p_paid_at)::date not between date '2026-12-01' and date '2026-12-31' then return jsonb_build_object('status','invalid');end if;
 -- Lock the same inbox job used by provider import; unique payment key blocks
 -- duplicate declarations, including concurrent admin submissions.
 select * into j from public.reto_whop_inbox_jobs where payment_id=p_payment for update;
 if not found then return jsonb_build_object('status','review');end if;
 if not coalesce(public.reto_business_eligible(p_owner),false) or not exists(select 1 from public.catalogo_personal_aliases a join public.whop_single_affiliate_connections c on c.owner_id=a.owner_id and c.showcase_revision=a.revision_muestra where a.owner_id=p_owner and a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null and c.state='revisada' and c.seller_id='biz_wCQ2aqZn3wJXuV' and c.whop_user_id=p_subject) then return jsonb_build_object('status','denied');end if;
 select * into prior from public.reto_internal_commission_adjustments where payment_id=p_payment;
 if found then
  if prior.owner_id=p_owner and prior.recipient_whop_user_id=p_subject and prior.provider_gross_ars_minor=p_gross and prior.provider_gross_usd_minor is not distinct from p_provider_gross_usd_minor and prior.rate_bps=p_rate and prior.provider_paid_at=p_paid_at then return jsonb_build_object('status','existing','id',prior.id);end if;
  return jsonb_build_object('status','conflict');
 end if;
 if j.risk_reason is not null or j.status='done' or (j.last_reason is not null and j.last_reason not in('affiliate_unverified','attempt_limit')) then return jsonb_build_object('status','review');end if;

 select * into e from public.reto_whop_inbox_events where account_id='biz_wCQ2aqZn3wJXuV' and payment_id=p_payment and event_type='payment.succeeded' and conflict_at is null and disposition='queued' and event_at>=p_paid_at-interval '10 minutes' and event_at<=statement_timestamp()+interval '1 minute' order by event_at,message_id limit 1;
 if not found then return jsonb_build_object('status','review');end if;
 if exists(select 1 from public.reto_whop_inbox_events where account_id='biz_wCQ2aqZn3wJXuV' and payment_id=p_payment and(event_type<>'payment.succeeded' or conflict_at is not null)) or exists(select 1 from public.reto_whop_sales_imports where payment_id=p_payment) or exists(select 1 from public.reto_business_sales s where not s.is_test and s.provider='whop' and(s.reference_digest=encode(sha256(convert_to('whop'||chr(10)||p_payment,'UTF8')),'hex') or(s.origin='manual' and s.owner_id=p_owner and s.sale_date=timezone('America/Argentina/Cordoba',p_paid_at)::date and s.gross_currency='ARS' and s.claimed_gross_minor=p_gross))) then return jsonb_build_object('status','conflict');end if;
 insert into public.reto_internal_commission_adjustments(payment_id,owner_id,recipient_whop_user_id,approved_by,signed_event_id,signed_event_digest,provider_proof_digest,physical_line_count,provider_gross_ars_minor,provider_gross_usd_minor,rate_bps,provider_paid_at,provider_updated_at) values(p_payment,p_owner,p_subject,p_actor,e.message_id,e.body_digest,p_proof_digest,p_line_count,p_gross,p_provider_gross_usd_minor,p_rate,p_paid_at,p_updated_at) returning * into prior;
 return jsonb_build_object('status','saved','id',prior.id);
end $$;
create function public.leer_reto_comisiones_internas(p_actor uuid,p_session uuid,p_role text)
returns table(id uuid,owner_id uuid,payment_id text,provider_paid_at timestamptz,declared_at timestamptz,gross_ars_minor bigint,rate_bps integer,commission_ars_minor bigint,state text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_role not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_role),false) or p_role='alumna' and not coalesce(public.reto_business_eligible(p_actor),false) then raise exception 'denied' using errcode='42501';end if;
 return query select c.id,c.owner_id,case when p_role='admin' then c.payment_id else null end,c.provider_paid_at,c.declared_at,c.provider_gross_ars_minor,c.rate_bps,c.commission_ars_minor,public.reto_internal_commission_state(c) from public.reto_internal_commission_adjustments c where p_role='admin' or c.owner_id=p_actor order by c.declared_at desc,c.id;
end $$;
-- Only the admin's explicitly authorized selection list, never exposed to an alumna.
create function public.leer_reto_comisiones_internas_candidatas(p_actor uuid,p_session uuid)
returns table(id uuid,nombre text,alias text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then raise exception 'denied' using errcode='42501';end if;
 return query select p.id,coalesce(nullif(left(trim(p.nombre),120),''),'Alumna'),a.slug
 from public.perfiles p join public.catalogo_personal_aliases a on a.owner_id=p.id
 join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.showcase_revision=a.revision_muestra
 where a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null and c.state='revisada'
 and c.seller_id='biz_wCQ2aqZn3wJXuV' and public.reto_business_eligible(p.id)
 order by lower(coalesce(p.nombre,'')),p.id;
end $$;
revoke all on function public.leer_reto_comisiones_internas_candidatas(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_comisiones_internas_candidatas(uuid,uuid) to service_role;
revoke all on function public.reto_internal_commission_state(public.reto_internal_commission_adjustments),public.registrar_reto_comision_interna(uuid,uuid,text,uuid,bigint,integer,timestamptz,timestamptz,text,integer,text,bigint),public.leer_reto_comisiones_internas(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.registrar_reto_comision_interna(uuid,uuid,text,uuid,bigint,integer,timestamptz,timestamptz,text,integer,text,bigint),public.leer_reto_comisiones_internas(uuid,uuid,text) to service_role;
comment on table public.reto_internal_commission_adjustments is 'Private pending internal commission declared by admin; not provider affiliate attribution, not a sale or point, not a payout. Immutable exact payment/evidence and dynamic duplicate/adverse hold.';
commit;
