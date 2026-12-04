-- Record an ALREADY COMPLETED, manually confirmed transfer; this is not a
-- provider reward, new commission, FX quote or payout instruction.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_internal_commission_settlements(
 commission_id uuid primary key references public.reto_internal_commission_adjustments(id) on delete restrict,
 recipient_whop_user_id text not null check(recipient_whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 actual_currency text not null check(actual_currency='USD'),
 actual_minor bigint not null check(actual_minor between 1 and 100000000000),
 actual_paid_at timestamptz not null,
 method text not null check(method='whop_transfer_manual'),
 evidence_kind text not null check(evidence_kind='whop_system_dm'),
 evidence_digest text not null unique check(evidence_digest~'^[0-9a-f]{64}$'),
 recorded_by uuid not null references public.perfiles(id) on delete restrict,
 recorded_at timestamptz not null default statement_timestamp(),
 check(actual_paid_at=date_trunc('minute',actual_paid_at) and actual_paid_at<=recorded_at+interval '1 minute')
);
alter table public.reto_internal_commission_settlements enable row level security;
revoke all on public.reto_internal_commission_settlements from public,anon,authenticated,service_role;
-- Preserve risk rules from the original declaration. Older readers must never
-- see a settled record as pending, even during an application rollback.
alter function public.reto_internal_commission_state(public.reto_internal_commission_adjustments)
 rename to reto_internal_commission_risk_state;
create function public.reto_internal_commission_state(p_row public.reto_internal_commission_adjustments)
returns text language sql stable security invoker set search_path='' as $$
 select case when exists(select 1 from public.reto_internal_commission_settlements t where t.commission_id=p_row.id)
 then case when public.reto_internal_commission_risk_state(p_row)='pendiente'
 -- Representability guard only: the existing mixed-currency business read
 -- rejects aggregate commission > ranking-referenced gross. Never derive a
 -- transfer amount/rate from 1700; keep the actual paid audit and withhold
 -- an unrepresentable recognition from all financial projections.
 and exists(select 1 from public.reto_internal_commission_settlements t where t.commission_id=p_row.id and t.actual_minor::numeric*1700<=p_row.provider_gross_ars_minor and (p_row.provider_gross_usd_minor is null or t.actual_minor<=p_row.provider_gross_usd_minor))
 and public.reto_business_eligible(p_row.owner_id) and exists(
 select 1 from public.catalogo_personal_aliases a join public.whop_single_affiliate_connections l on l.owner_id=a.owner_id and l.showcase_revision=a.revision_muestra
 where a.owner_id=p_row.owner_id and a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null and l.state='revisada' and l.seller_id='biz_wCQ2aqZn3wJXuV' and l.whop_user_id=p_row.recipient_whop_user_id)
 then 'pagada' else 'pagada_en_revision' end
 else public.reto_internal_commission_risk_state(p_row) end
$$;
revoke all on function public.reto_internal_commission_state(public.reto_internal_commission_adjustments),public.reto_internal_commission_risk_state(public.reto_internal_commission_adjustments) from public,anon,authenticated,service_role;

create function public.registrar_reto_liquidacion_interna(p_actor uuid,p_session uuid,p_commission uuid,p_payment text,p_owner uuid,p_subject text,p_currency text,p_actual_minor bigint,p_actual_paid_at timestamptz,p_method text,p_evidence text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.reto_internal_commission_adjustments%rowtype;t public.reto_internal_commission_settlements%rowtype; j public.reto_whop_inbox_jobs%rowtype; proof text;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_commission is null or p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_owner is null or p_owner=p_actor
 or p_subject is null or p_subject!~'^user_[A-Za-z0-9]{1,80}$' or p_currency is null or p_currency<>'USD'
 or p_actual_minor is null or p_actual_minor not between 1 and 100000000000 or p_actual_paid_at is null or p_actual_paid_at<>date_trunc('minute',p_actual_paid_at) or p_actual_paid_at>statement_timestamp()+interval '1 minute'
 or p_method is distinct from 'whop_transfer_manual' or p_evidence is distinct from 'whop_system_dm' then return jsonb_build_object('status','invalid');end if;
 -- Same lock order as the declaration/Whop importer; never mutate either.
 select * into j from public.reto_whop_inbox_jobs where payment_id=p_payment for update;
 if not found then return jsonb_build_object('status','review');end if;
 select * into c from public.reto_internal_commission_adjustments where id=p_commission and payment_id=p_payment and owner_id=p_owner for update;
 if not found then return jsonb_build_object('status','conflict');end if;
 if c.provider_gross_usd_minor is not null and p_actual_minor>c.provider_gross_usd_minor then return jsonb_build_object('status','invalid');end if;
 if c.recipient_whop_user_id is distinct from p_subject then return jsonb_build_object('status','conflict');end if;
 if p_actual_paid_at<date_trunc('minute',c.provider_paid_at) then return jsonb_build_object('status','invalid');end if;
 -- No free-text screenshot/reference or PII: unique fingerprint of the exact
 -- system-notice facts affirmed by the administrator. Two identical transfers
 -- in the same minute are deliberately ambiguous and require separate review.
 proof:=encode(sha256(convert_to(concat_ws(chr(10),'biz_wCQ2aqZn3wJXuV','whop_transfer_manual','whop_system_dm',p_subject,p_currency,p_actual_minor::text,to_char(p_actual_paid_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI')), 'UTF8')),'hex');
 select * into t from public.reto_internal_commission_settlements where commission_id=c.id;
 if found then
  if t.evidence_digest=proof and t.recipient_whop_user_id=p_subject and t.actual_currency=p_currency and t.actual_minor=p_actual_minor and t.actual_paid_at=p_actual_paid_at then return jsonb_build_object('status','existing','id',c.id);end if;
  return jsonb_build_object('status','conflict');
 end if;
 if not coalesce(public.reto_business_eligible(p_owner),false) or not exists(select 1 from public.catalogo_personal_aliases a join public.whop_single_affiliate_connections l on l.owner_id=a.owner_id and l.showcase_revision=a.revision_muestra where a.owner_id=p_owner and a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null and l.state='revisada' and l.seller_id='biz_wCQ2aqZn3wJXuV' and l.whop_user_id=p_subject) then return jsonb_build_object('status','denied');end if;
 if public.reto_internal_commission_risk_state(c) is distinct from 'pendiente' then return jsonb_build_object('status','review');end if;
 insert into public.reto_internal_commission_settlements(commission_id,recipient_whop_user_id,actual_currency,actual_minor,actual_paid_at,method,evidence_kind,evidence_digest,recorded_by)
 values(c.id,p_subject,p_currency,p_actual_minor,p_actual_paid_at,p_method,p_evidence,proof,p_actor)
 on conflict do nothing returning * into t;
 if not found then return jsonb_build_object('status','conflict');end if;
 return jsonb_build_object('status','saved','id',c.id);
end $$;
-- Re-create the original reader against the new wrapper, preserving its
-- signature and grants; old application readers fail closed on settled states.
create or replace function public.leer_reto_comisiones_internas(p_actor uuid,p_session uuid,p_role text)
returns table(id uuid,owner_id uuid,payment_id text,provider_paid_at timestamptz,declared_at timestamptz,gross_ars_minor bigint,rate_bps integer,commission_ars_minor bigint,state text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_role not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_role),false) or p_role='alumna' and not coalesce(public.reto_business_eligible(p_actor),false) then raise exception 'denied' using errcode='42501';end if;
 return query select c.id,c.owner_id,case when p_role='admin' then c.payment_id else null end,c.provider_paid_at,c.declared_at,c.provider_gross_ars_minor,c.rate_bps,c.commission_ars_minor,public.reto_internal_commission_state(c) from public.reto_internal_commission_adjustments c where p_role='admin' or c.owner_id=p_actor order by c.declared_at desc,c.id;
end $$;
create function public.leer_reto_comisiones_internas_v2(p_actor uuid,p_session uuid,p_role text)
returns table(id uuid,owner_id uuid,payment_id text,provider_paid_at timestamptz,declared_at timestamptz,gross_ars_minor bigint,provider_gross_usd_minor bigint,rate_bps integer,commission_ars_minor bigint,state text,actual_currency text,actual_minor bigint,actual_paid_at timestamptz,actual_method text,evidence_kind text,evidence_digest text)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_role not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_role),false) or p_role='alumna' and not coalesce(public.reto_business_eligible(p_actor),false) then raise exception 'denied' using errcode='42501';end if;
 return query select c.id,c.owner_id,case when p_role='admin' then c.payment_id else null end,c.provider_paid_at,c.declared_at,c.provider_gross_ars_minor,c.provider_gross_usd_minor,c.rate_bps,c.commission_ars_minor,public.reto_internal_commission_state(c),t.actual_currency,t.actual_minor,t.actual_paid_at,t.method,t.evidence_kind,case when p_role='admin' then t.evidence_digest else null end
 from public.reto_internal_commission_adjustments c left join public.reto_internal_commission_settlements t on t.commission_id=c.id where p_role='admin' or c.owner_id=p_actor order by c.declared_at desc,c.id;
end $$;
revoke all on function public.registrar_reto_liquidacion_interna(uuid,uuid,uuid,text,uuid,text,text,bigint,timestamptz,text,text),public.leer_reto_comisiones_internas_v2(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.registrar_reto_liquidacion_interna(uuid,uuid,uuid,text,uuid,text,text,bigint,timestamptz,text,text),public.leer_reto_comisiones_internas_v2(uuid,uuid,text) to service_role;
comment on table public.reto_internal_commission_settlements is 'Append-only, actual previously executed manual Whop transfer affirmed by active admin from a system DM. No native affiliate reward, FX conversion, points or payout. Evidence digest prevents reuse.';
commit;
