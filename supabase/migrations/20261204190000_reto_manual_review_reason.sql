begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- Add only review metadata to the existing append-only audit table. Historic
-- reviews may have NULL metadata; no row or ledger is rewritten.
alter table public.reto_business_reviews add column rejection_reason text;
alter table public.reto_business_reviews add column verified_externally boolean;
create function public.reto_manual_review_reason_valido(p_reason text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select p_reason is not null and p_reason=btrim(p_reason) and char_length(p_reason) between 3 and 300
  and p_reason !~ '[[:cntrl:]]' and p_reason !~ '^([[:space:]])*$';
$$;
alter table public.reto_business_reviews add constraint reto_business_review_reason_valid
check(rejection_reason is null or origin='manual' and action='rejected' and public.reto_manual_review_reason_valido(rejection_reason));
alter table public.reto_business_reviews add constraint reto_business_review_verified_valid
check(verified_externally is null or origin='manual' and verified_externally=(action='approved'));

-- Old client or legacy RPC attempting an approval/rejection cannot bypass
-- the new metadata or Whop restriction; reversal and native Whop events are
-- unchanged. Exception rolls back the entire transaction, including any ledger
-- insert before review. No broadening of authenticated access.
create function public.reto_manual_review_new_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare provider text;
begin
 if new.origin='manual' and new.action='approved' then
  select s.provider into provider from public.reto_business_sales s where s.id=new.sale_id and s.origin='manual';
  if not found or provider='whop' or new.verified_externally is distinct from true or new.rejection_reason is not null then raise exception 'External verification required' using errcode='23514';end if;
 elsif new.origin='manual' and new.action='rejected' then
  if not coalesce(public.reto_manual_review_reason_valido(new.rejection_reason),false) or new.verified_externally is distinct from false then raise exception 'Rejection reason required' using errcode='23514';end if;
 end if;
 return new;
end $$;
create trigger reto_manual_review_new_guard before insert on public.reto_business_reviews for each row execute function public.reto_manual_review_new_guard();

-- Whop missing-sale reports now belong to private support/native verification.
-- A new screenshot-only Whop declaration could reserve the provider reference
-- or suppress an already reconciled exact payment. Do not create such rows.
create function public.reto_manual_whop_submit_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.origin='manual' and new.provider='whop' then raise exception 'Whop provider verification required' using errcode='23514';end if;
 return new;
end $$;
create trigger reto_manual_whop_submit_guard before insert on public.reto_business_sales for each row execute function public.reto_manual_whop_submit_guard();

create function public.reto_business_review_manual_v2(p_actor uuid,p_session uuid,p_id uuid,p_revision integer,p_action text,p_reference_digest text,p_gross_minor bigint,p_commission_currency text,p_commission_minor bigint,p_reason text,p_verified_external boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare s public.reto_business_sales; e public.reto_business_ledger; r public.reto_business_reviews; g_ars bigint; g_usd bigint; c_ars bigint; c_usd bigint; known boolean;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return 'denied'; end if;
 if p_action is null or p_action not in ('approved','rejected','reversed') or p_revision is null or p_revision not between 1 and 999999998
 or p_verified_external is distinct from (p_action='approved')
 or (p_action='rejected' and not coalesce(public.reto_manual_review_reason_valido(p_reason),false))
 or (p_action<>'rejected' and p_reason is not null) then return 'invalid'; end if;
 if p_action<>'approved' and (p_reference_digest is not null or p_gross_minor is not null or p_commission_currency is not null or p_commission_minor is not null) then return 'invalid';end if;
 select * into s from public.reto_business_sales where id=p_id for update;
 if not found or s.origin<>'manual' then return 'not_found'; end if;
 if p_action='approved' and s.provider='whop' then return 'provider_verification_required'; end if;
 if s.state=p_action and s.revision=p_revision+1 then
  select * into r from public.reto_business_reviews where sale_id=s.id and revision=s.revision and action=p_action and origin='manual';
  if not found or r.actor_id is distinct from p_actor or r.rejection_reason is distinct from p_reason or r.verified_externally is distinct from p_verified_external then return 'conflict';end if;
  if p_action<>'approved' then return s.state; end if;
  select * into e from public.reto_business_ledger where sale_id=s.id and kind='credit';
  if e.gross_ars_minor+e.gross_usd_minor=p_gross_minor and e.commission_known=(p_commission_minor is not null)
   and (p_commission_minor is null or e.commission_ars_minor+e.commission_usd_minor=p_commission_minor and ((p_commission_currency='ARS' and e.commission_usd_minor=0) or (p_commission_currency='USD' and e.commission_ars_minor=0)))
   and p_reference_digest=s.reference_digest then return s.state; end if;
  return 'conflict';
 end if;
 if s.revision<>p_revision then return 'conflict'; end if;
 if p_action='approved' then
  if s.state<>'pending' or not (public.reto_business_eligible(s.owner_id) or s.is_test and public.reto_business_test_eligible(s.owner_id)) then return 'denied'; end if;
  if p_reference_digest is distinct from s.reference_digest or p_gross_minor is null or p_gross_minor not between 1 and 100000000000
   or (p_commission_currency is null)<>(p_commission_minor is null) or p_commission_currency is not null and p_commission_currency not in ('ARS','USD')
   or p_commission_minor is not null and (p_commission_minor not between 0 and 100000000000
   or p_commission_minor*(case p_commission_currency when 'USD' then 1700 else 1 end)>p_gross_minor*(case s.gross_currency when 'USD' then 1700 else 1 end)) then return 'invalid'; end if;
  if not exists(select 1 from storage.objects where bucket_id='resultados' and name=s.proof_key) then return 'proof_missing'; end if;
  insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,actor_id)
   values('manual:'||s.id::text||':approved',s.id,s.owner_id,'credit','manual',case s.gross_currency when 'ARS' then p_gross_minor else 0 end,case s.gross_currency when 'USD' then p_gross_minor else 0 end,case p_commission_currency when 'ARS' then p_commission_minor else 0 end,case p_commission_currency when 'USD' then p_commission_minor else 0 end,p_commission_minor is not null,p_commission_currency,p_actor);
 elsif p_action='rejected' then
  if s.state<>'pending' then return 'conflict'; end if;
  if p_reference_digest is not null or p_gross_minor is not null or p_commission_currency is not null or p_commission_minor is not null then return 'invalid'; end if;
 else
  if s.state<>'approved' then return 'conflict'; end if;
  if p_reference_digest is not null or p_gross_minor is not null or p_commission_currency is not null or p_commission_minor is not null then return 'invalid'; end if;
  select sum(gross_ars_minor),sum(gross_usd_minor),sum(commission_ars_minor),sum(commission_usd_minor) into g_ars,g_usd,c_ars,c_usd from public.reto_business_ledger where sale_id=s.id;
  select commission_known into known from public.reto_business_ledger where sale_id=s.id and kind='credit';
  if g_ars+g_usd>0 then
   insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,actor_id)
    values('manual:'||s.id::text||':reversed',s.id,s.owner_id,'refund','manual',-g_ars,-g_usd,-c_ars,-c_usd,known,(select commission_currency from public.reto_business_ledger where sale_id=s.id and kind='credit'),p_actor);
  end if;
 end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then raise exception 'Active reviewer required' using errcode='42501';end if;
 insert into public.reto_business_reviews(sale_id,revision,action,actor_id,rejection_reason,verified_externally) values(s.id,s.revision+1,p_action,p_actor,p_reason,p_verified_external);
 update public.reto_business_sales set state=p_action,revision=s.revision+1 where id=s.id and revision=s.revision;
 return p_action;
end $$;

revoke all on function public.reto_manual_review_reason_valido(text),public.reto_manual_review_new_guard(),public.reto_manual_whop_submit_guard(),public.reto_business_review_manual_v2(uuid,uuid,uuid,integer,text,text,bigint,text,bigint,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.reto_manual_review_reason_valido(text),public.reto_business_review_manual_v2(uuid,uuid,uuid,integer,text,text,bigint,text,bigint,text,boolean) to service_role;
-- Existing table grants, RLS, private receipts and append-only audit stay.
comment on column public.reto_business_reviews.rejection_reason is 'Private administrative decision reason, visible only in authorized owner/admin history.';
comment on column public.reto_business_reviews.verified_externally is 'Human attestation that the operation was checked at a non-Whop provider, never inferred from a screenshot.';
commit;
