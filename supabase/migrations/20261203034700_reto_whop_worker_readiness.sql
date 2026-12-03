-- Activate the tested database barrier only after real signed merchant receipt
-- and the canonical financial-quarantine read projection are available.
-- Runtime environment flags and scheduled invocations remain separate controls.
-- No sale, affiliate, prize or payment is created or updated here.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$
begin
 if not public.reto_whop_financial_reads_ready() then
  raise exception 'Financial read protection is not ready';
 end if;
 if not exists(select 1 from public.reto_whop_inbox_events where account_id='biz_wCQ2aqZn3wJXuV'
   and event_type='payment.succeeded' and payment_id is not null and conflict_at is null) then
  raise exception 'A signed real merchant payment receipt must be present';
 end if;
 update public.reto_whop_inbox_control set quarantine_ready=true where singleton and not quarantine_ready;
 if not found then raise exception 'Unexpected inbox worker barrier state';end if;
end $$;
commit;
