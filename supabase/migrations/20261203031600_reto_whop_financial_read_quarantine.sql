-- Proposed read-only financial quarantine; depends on 20261203031500 inbox.
-- Do NOT apply/activate until reviewed with the inbox and application release.
-- This migration does NOT set quarantine_ready, start a worker, alter an order,
-- create a refund, delete immutable credit, or change any manual sale.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

do $baseline$
declare fn regprocedure;
begin
 if not exists(select 1 from public.reto_whop_inbox_control where singleton and not quarantine_ready) then
  raise exception 'Inbox must exist and its automatic activation barrier must remain closed';
 end if;
 if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_totals(uuid)')) is distinct from '8b916c6ed4ce80e147fc5e7abf66858d'
 or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_platform_totals(uuid,boolean)')) is distinct from 'bf93596eb5c84befa505b7b296cefe1c'
 or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_test_totals(uuid)')) is distinct from 'a640aa9d95ac8c681ec9505c4e21d612'
 then raise exception 'Existing real, per-provider or test totals differ from reviewed baseline';end if;
 foreach fn in array array['public.reto_business_totals(uuid)'::regprocedure,'public.reto_business_platform_totals(uuid,boolean)'::regprocedure,'public.reto_business_test_totals(uuid)'::regprocedure] loop
  if exists(select 1 from pg_proc p where p.oid=fn and (p.prosecdef or p.provolatile<>'s' or pg_get_userbyid(p.proowner)<>'postgres'))
  or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE')
  or not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'Unexpected totals function security/ACL';end if;
 end loop;
 if has_table_privilege('anon','public.reto_whop_inbox_jobs','SELECT') or has_table_privilege('authenticated','public.reto_whop_inbox_jobs','SELECT')
 or has_table_privilege('service_role','public.reto_whop_inbox_jobs','SELECT') then raise exception 'Inbox rows must remain private';end if;
end $baseline$;

-- A minimal boolean/reason for one exact immutable provider sale. No provider
-- ID, code, fee evidence, buyer data, event or job metadata are returned.
-- The same statement snapshot reads the exact import and sticky inbox risk.
create function public.reto_whop_sale_review_reason(p_sale_id uuid)
returns text language sql stable security definer set search_path='' as $$
 select coalesce((
  select case
   when i.sale_id is null or i.owner_id is distinct from s.owner_id or i.is_test is distinct from s.is_test
    or s.reference_digest is distinct from encode(sha256(convert_to('whop'||chr(10)||i.payment_id,'UTF8')),'hex')
    or not exists(select 1 from public.reto_business_ledger l where l.sale_id=s.id and l.owner_id=s.owner_id and l.origin='whop' and l.kind='credit'
      and l.provider_event_id='whop:'||i.payment_id||':credit' and l.provider_payload_digest=i.proof_digest)
   then 'import_unverified'
   when i.review_reason='refund_or_dispute' or j.risk_reason='refund_or_dispute' or j.last_reason='refund_or_dispute' then 'refund_or_dispute'
   when j.risk_reason='event_conflict' or j.last_reason='event_conflict' then 'event_conflict'
   when i.review_reason is not null or j.status='held' then 'provider_review'
   when j.payment_id is not null and j.status<>'done' then 'verification_pending'
   else 'clear'
  end
  from public.reto_business_sales s
  left join public.reto_whop_sales_imports i on i.sale_id=s.id
  left join public.reto_whop_inbox_jobs j on j.payment_id=i.payment_id
  where s.id=p_sale_id and s.origin='whop' and s.provider='whop'
 ),'import_unverified');
$$;

-- All requested IDs must come from the already authorized and bounded own/admin
-- history. The optional owner is an additional service-side scope check.
-- Callers require exact one-to-one readback; absent/duplicate IDs fail closed.
create function public.reto_whop_sales_review_flags(p_sale_ids uuid[],p_owner uuid default null)
returns table(sale_id uuid,reason text)
language sql stable security definer set search_path='' as $$
 select s.id,public.reto_whop_sale_review_reason(s.id)
 from public.reto_business_sales s
 where cardinality(p_sale_ids) between 1 and 100
 and cardinality(p_sale_ids)=(select count(distinct x) from unnest(p_sale_ids) x)
 and s.id=any(p_sale_ids) and s.origin='whop' and s.provider='whop' and (p_owner is null or s.owner_id=p_owner);
$$;

-- Only aggregate counts for Flor. The review card/data label stays separate
-- from the immutable sale/ledger approval state.
create function public.reto_whop_sales_review_count(p_test boolean)
returns bigint language sql stable security definer set search_path='' as $$
 select
  (select count(*) from public.reto_business_sales s where s.origin='whop' and s.provider='whop' and s.is_test=p_test
   and public.reto_whop_sale_review_reason(s.id)<>'clear')
  +(select count(*) from public.reto_whop_sales_imports i where i.sale_id is null and i.is_test=p_test and i.review_reason='manual_collision');
$$;

-- Existing signatures and result columns stay identical. A held Whop origin
-- contributes neither facturación, points, commission, nor unknown-commission
-- count; manual declarations preserve the old approval/reversal semantics.
create or replace function public.reto_business_totals(p_owner uuid default null)
returns table(owner_id uuid,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with eligible as (
  select p.id from public.perfiles p where (p_owner is null or p.id=p_owner) and public.reto_business_eligible(p.id)
 ), balances as (
  select s.owner_id,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.edition='2026-12' and not s.is_test and s.state in ('approved','reversed') and (p_owner is null or s.owner_id=p_owner) and public.reto_business_eligible(s.owner_id)
   and (s.origin='manual' or (s.origin='whop' and public.reto_whop_sale_review_reason(s.id)='clear'))
  group by s.owner_id,s.id
 ) select e.id,coalesce(sum(b.g_ars),0)::text,coalesce(sum(b.g_usd),0)::text,coalesce(sum(b.c_ars),0)::text,coalesce(sum(b.c_usd),0)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from eligible e left join balances b on b.owner_id=e.id group by e.id;
$$;

create or replace function public.reto_business_platform_totals(p_owner uuid,p_test boolean default false)
returns table(provider text,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with balances as (
  select s.provider,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.owner_id=p_owner and s.is_test=p_test and s.state in ('approved','reversed')
   and ((not p_test and public.reto_business_eligible(p_owner)) or (p_test and public.reto_business_test_eligible(p_owner)))
   and (s.origin='manual' or (s.origin='whop' and public.reto_whop_sale_review_reason(s.id)='clear'))
  group by s.provider,s.id
 ) select b.provider,sum(b.g_ars)::text,sum(b.g_usd)::text,sum(b.c_ars)::text,sum(b.c_usd)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from balances b group by b.provider;
$$;
-- The original test totals delegate to platform totals with p_test=true.
-- Keep their explicit eligibility and output shape unmodified.

-- Read schema presence marker, distinct from the inbox's durable activation
-- barrier. A code release can fail closed if automation is enabled without
-- the corresponding financial projection migration.
create function public.reto_whop_financial_reads_ready()
returns boolean language sql stable security invoker set search_path='' as $$ select true; $$;

revoke all on function public.reto_whop_sale_review_reason(uuid),public.reto_whop_sales_review_flags(uuid[],uuid),public.reto_whop_sales_review_count(boolean),public.reto_whop_financial_reads_ready() from public,anon,authenticated,service_role;
grant execute on function public.reto_whop_sale_review_reason(uuid),public.reto_whop_sales_review_flags(uuid[],uuid),public.reto_whop_sales_review_count(boolean),public.reto_whop_financial_reads_ready() to service_role;
do $verify$
declare fn regprocedure;
begin
 foreach fn in array array['public.reto_whop_sale_review_reason(uuid)'::regprocedure,'public.reto_whop_sales_review_flags(uuid[],uuid)'::regprocedure,'public.reto_whop_sales_review_count(boolean)'::regprocedure,'public.reto_whop_financial_reads_ready()'::regprocedure,'public.reto_business_totals(uuid)'::regprocedure,'public.reto_business_platform_totals(uuid,boolean)'::regprocedure,'public.reto_business_test_totals(uuid)'::regprocedure] loop
  if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') or not has_function_privilege('service_role',fn,'EXECUTE')
  then raise exception 'Unexpected quarantine/financial read ACL';end if;
 end loop;
 if not exists(select 1 from public.reto_whop_inbox_control where singleton and not quarantine_ready) then raise exception 'Do not activate the inbox worker in a read migration';end if;
end $verify$;
comment on function public.reto_whop_sale_review_reason(uuid) is 'Provider read quarantine only; no reversal or credit mutation. Whop-origin sales without exact clear proof contribute nothing; manual history unchanged.';
commit;
