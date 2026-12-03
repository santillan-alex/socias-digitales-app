-- Proposed foundation; DO NOT apply or activate until the signed webhook
-- and exact provider pilot are verified. A future audited read-quarantine
-- migration must set quarantine_ready=true; no service RPC can set it.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.reto_whop_inbox_control(
 singleton boolean primary key default true check(singleton),
 quarantine_ready boolean not null default false
);
insert into public.reto_whop_inbox_control(singleton,quarantine_ready) values(true,false);

create table public.reto_whop_inbox_events(
 message_id text primary key check(message_id~'^msg_[A-Za-z0-9]{1,100}$'),
 account_id text not null check(account_id='biz_wCQ2aqZn3wJXuV'),
 event_type text not null check(event_type in ('payment.succeeded','refund.created','refund.updated','dispute_alert.created','dispute.created','dispute.updated','resolution_center_case.created','resolution_center_case.updated','resolution_center_case.decided')),
 payment_id text check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 body_digest text not null check(body_digest~'^[a-f0-9]{64}$'),
 event_at timestamptz not null,
 received_at timestamptz not null default statement_timestamp(),
 disposition text not null check(disposition in('queued','unmatched')),
 conflict_at timestamptz,
 check ((payment_id is null)=(disposition='unmatched')),
 check (event_type<>'payment.succeeded' or payment_id is not null)
);
create index reto_whop_inbox_events_payment on public.reto_whop_inbox_events(payment_id,received_at);

create table public.reto_whop_inbox_jobs(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 generation integer not null default 1 check(generation between 1 and 1000000000),
 latest_message_id text not null references public.reto_whop_inbox_events(message_id) on delete restrict,
 status text not null default 'pending' check(status in('pending','claimed','retry','done','held')),
 risk_reason text check(risk_reason in('refund_or_dispute','event_conflict')),
 attempts integer not null default 0 check(attempts between 0 and 8),
 next_attempt_at timestamptz not null default statement_timestamp(),
 claim_id uuid unique,
 claim_generation integer,
 sync_lease uuid,
 claim_expires_at timestamptz,
 last_reason text check(last_reason in('refund_or_dispute','event_conflict','not_paid','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed','provider_denied','provider_incomplete','provider_error','invalid_proof','provider_import_skipped','manual_collision','review_required','attempt_limit')),
 updated_at timestamptz not null default statement_timestamp(),
 check((status='claimed' and claim_id is not null and claim_generation is not null and sync_lease is not null and claim_expires_at is not null and claim_generation<=generation)
   or (status<>'claimed' and claim_id is null and claim_generation is null and sync_lease is null and claim_expires_at is null)),
 check(status<>'held' or last_reason is not null)
);
create index reto_whop_inbox_jobs_due on public.reto_whop_inbox_jobs(next_attempt_at,payment_id) where status in('pending','retry','claimed');

alter table public.reto_whop_inbox_control enable row level security;
alter table public.reto_whop_inbox_events enable row level security;
alter table public.reto_whop_inbox_jobs enable row level security;
revoke all on public.reto_whop_inbox_control,public.reto_whop_inbox_events,public.reto_whop_inbox_jobs from public,anon,authenticated,service_role;

-- Internal queue mutation. Only enqueue's security-definer body can call it.
-- New adverse events are sticky and increment generation even during a claim.
create function public.queue_reto_whop_inbox_payment(p_payment text,p_message text,p_risk text)
returns void language plpgsql security definer set search_path='' as $$
begin
 insert into public.reto_whop_inbox_jobs as j(payment_id,latest_message_id,risk_reason)
 values(p_payment,p_message,p_risk)
 on conflict(payment_id) do update set
  generation=j.generation+1,latest_message_id=excluded.latest_message_id,
  risk_reason=case when j.risk_reason='refund_or_dispute' or excluded.risk_reason='refund_or_dispute' then 'refund_or_dispute' else coalesce(j.risk_reason,excluded.risk_reason) end,
  status=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then 'claimed' else 'pending' end,
  attempts=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.attempts else 0 end,
  claim_id=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.claim_id else null end,
  claim_generation=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.claim_generation else null end,
  sync_lease=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.sync_lease else null end,
  claim_expires_at=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.claim_expires_at else null end,
  next_attempt_at=statement_timestamp(),last_reason=case when j.status='claimed' and j.claim_expires_at>statement_timestamp() then j.last_reason else null end,
  updated_at=statement_timestamp();
end $$;

-- Atomic durable receipt before acknowledging Whop; event retries do not
-- create a second job. Conflicting signed duplicates hold the original ID.
create function public.enqueue_reto_whop_inbox_event(p_message_id text,p_account_id text,p_type text,p_payment_id text,p_digest text,p_event_at timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare old_event public.reto_whop_inbox_events%rowtype;
begin
 if p_message_id is null or p_message_id!~'^msg_[A-Za-z0-9]{1,100}$' or p_account_id is distinct from 'biz_wCQ2aqZn3wJXuV'
  or p_type is null or p_type not in('payment.succeeded','refund.created','refund.updated','dispute_alert.created','dispute.created','dispute.updated','resolution_center_case.created','resolution_center_case.updated','resolution_center_case.decided')
  or p_payment_id is not null and p_payment_id!~'^pay_[A-Za-z0-9]{1,80}$' or p_type='payment.succeeded' and p_payment_id is null
  or p_digest is null or p_digest!~'^[a-f0-9]{64}$' or p_event_at is null or p_event_at>statement_timestamp()+interval '5 minutes' or p_event_at<timestamp with time zone '2026-01-01 00:00:00+00' then return 'invalid';end if;
 insert into public.reto_whop_inbox_events(message_id,account_id,event_type,payment_id,body_digest,event_at,disposition)
 values(p_message_id,p_account_id,p_type,p_payment_id,p_digest,p_event_at,case when p_payment_id is null then 'unmatched' else 'queued' end)
 on conflict(message_id) do nothing;
 if not found then
  select * into old_event from public.reto_whop_inbox_events where message_id=p_message_id for update;
  if not found then return 'invalid';end if;
  if old_event.body_digest=p_digest and old_event.event_type=p_type and old_event.payment_id is not distinct from p_payment_id and old_event.event_at=p_event_at then
   return case when old_event.conflict_at is null then 'duplicate' else 'conflict' end;
  end if;
  if old_event.conflict_at is null then
   update public.reto_whop_inbox_events set conflict_at=statement_timestamp() where message_id=p_message_id;
   if old_event.payment_id is not null then perform public.queue_reto_whop_inbox_payment(old_event.payment_id,p_message_id,'event_conflict');end if;
  end if;
  return 'conflict';
 end if;
 if p_payment_id is null then return 'unmatched';end if;
 perform public.queue_reto_whop_inbox_payment(p_payment_id,p_message_id,case when p_type='payment.succeeded' then null else 'refund_or_dispute' end);
 return 'queued';
end $$;

-- Claim only bounded due exact IDs. Reuse the existing global sync lease and
-- its cooldown, so manual and automatic paths cannot import concurrently.
-- Deliberately impossible to claim under this migration alone.
create function public.claim_reto_whop_inbox_batch(p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare token uuid;jobs jsonb;
begin
 if p_limit is null or p_limit<1 or p_limit>3 then return jsonb_build_object('status','disabled');end if;
 if not exists(select 1 from public.reto_whop_inbox_control where singleton and quarantine_ready) then return jsonb_build_object('status','disabled');end if;
 update public.reto_whop_inbox_jobs set status='held',last_reason='attempt_limit',claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp()
 where status='claimed' and claim_expires_at<=statement_timestamp() and attempts>=8 and claim_generation=generation;
 if not exists(select 1 from public.reto_whop_inbox_jobs where ((status in('pending','retry') and next_attempt_at<=statement_timestamp()) or (status='claimed' and claim_expires_at<=statement_timestamp())) and (attempts<8 or claim_generation is distinct from generation)) then return jsonb_build_object('status','empty');end if;
 token:=public.claim_reto_whop_sales_sync('live',false);
 if token is null then return jsonb_build_object('status','occupied');end if;
 with picked as (
  select payment_id from public.reto_whop_inbox_jobs
  where ((status in('pending','retry') and next_attempt_at<=statement_timestamp()) or (status='claimed' and claim_expires_at<=statement_timestamp())) and (attempts<8 or claim_generation is distinct from generation)
  order by (risk_reason is not null) desc,next_attempt_at,payment_id limit p_limit for update skip locked
 ), claimed as (
  update public.reto_whop_inbox_jobs j set status='claimed',claim_id=gen_random_uuid(),claim_generation=j.generation,sync_lease=token,
   claim_expires_at=statement_timestamp()+interval '3 minutes',attempts=case when j.status='claimed' and j.claim_generation is distinct from j.generation then 1 else j.attempts+1 end,updated_at=statement_timestamp()
  from picked p where j.payment_id=p.payment_id
  returning j.payment_id,j.generation,j.claim_id,j.attempts,j.risk_reason
 ) select coalesce(jsonb_agg(jsonb_build_object('paymentId',payment_id,'generation',generation,'claimId',claim_id,'attempts',attempts,'riskReason',risk_reason)),'[]'::jsonb) into jobs from claimed;
 if jsonb_array_length(jobs)=0 then
  perform public.finish_reto_whop_sales_sync(token,jsonb_build_object('status','lista','dryRun',false,'mode','live','seen',0,'imported',0,'wouldImport',0,'alreadyImported',0,'reviewRequired',0,'manualCollision',0,'skipped',0));
  return jsonb_build_object('status','empty');
 end if;
 return jsonb_build_object('status','claimed','syncLease',token,'jobs',jobs);
end $$;

-- Import and complete the current queue generation in the same transaction.
-- A newer adverse event can revoke the old claim's ability to award credit.
create function public.complete_reto_whop_inbox_import(p_claim_id uuid,p_generation integer,p_sync_lease uuid,p_proof jsonb,p_digest text,p_client_id text)
returns text language plpgsql security definer set search_path='' as $$
declare j public.reto_whop_inbox_jobs%rowtype;outcome text;why text;
begin
 if not exists(select 1 from public.reto_whop_inbox_control where singleton and quarantine_ready) then return 'invalid';end if;
 select * into j from public.reto_whop_inbox_jobs where claim_id=p_claim_id and sync_lease=p_sync_lease and status='claimed' and claim_expires_at>statement_timestamp() for update;
 if not found or j.claim_generation is distinct from p_generation then return 'stale';end if;
 if j.generation<>p_generation then
  update public.reto_whop_inbox_jobs set status='pending',attempts=0,next_attempt_at=statement_timestamp(),claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp() where payment_id=j.payment_id;
  return 'stale';
 end if;
 if j.risk_reason is not null or p_proof is null or p_proof->>'paymentId' is distinct from j.payment_id then return 'invalid';end if;
 if not exists(select 1 from public.reto_whop_sales_sync_state where singleton and lease_id=p_sync_lease and lease_mode='live' and not dry_run and expires_at>statement_timestamp()) then return 'invalid';end if;
 outcome:=public.import_reto_whop_sales_payment(p_sync_lease,p_proof,p_digest,p_client_id);
 if outcome in('imported','already_imported') then
  update public.reto_whop_inbox_jobs set status='done',last_reason=null,claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp() where payment_id=j.payment_id;
  return outcome;
 end if;
 why:=case outcome when 'manual_collision' then 'manual_collision' when 'review_required' then 'review_required' when 'skipped' then 'provider_import_skipped' else null end;
 if why is null then return 'invalid';end if;
 update public.reto_whop_inbox_jobs set status='held',last_reason=why,claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp() where payment_id=j.payment_id;
 return 'held';
end $$;

-- No credit, no fabricated refund. Transient reads retry with a bounded
-- attempt budget; adverse evidence is a durable, sticky review hold.
create function public.complete_reto_whop_inbox_noncredit(p_claim_id uuid,p_generation integer,p_sync_lease uuid,p_reason text,p_retry boolean)
returns text language plpgsql security definer set search_path='' as $$
declare j public.reto_whop_inbox_jobs%rowtype;why text;next_status text;review_outcome text;
begin
 if not exists(select 1 from public.reto_whop_inbox_control where singleton and quarantine_ready) then return 'invalid';end if;
 if p_reason is null or p_reason not in('refund_or_dispute','event_conflict','not_paid','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed','provider_denied','provider_incomplete','provider_error','invalid_proof') or p_retry is null then return 'invalid';end if;
 select * into j from public.reto_whop_inbox_jobs where claim_id=p_claim_id and sync_lease=p_sync_lease and status='claimed' and claim_expires_at>statement_timestamp() for update;
 if not found or j.claim_generation is distinct from p_generation then return 'stale';end if;
 if j.generation<>p_generation then
  update public.reto_whop_inbox_jobs set status='pending',attempts=0,next_attempt_at=statement_timestamp(),claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp() where payment_id=j.payment_id;
  return 'stale';
 end if;
 if not exists(select 1 from public.reto_whop_sales_sync_state where singleton and lease_id=p_sync_lease and lease_mode='live' and not dry_run and expires_at>statement_timestamp()) then return 'invalid';end if;
 why:=coalesce(j.risk_reason,p_reason);
 next_status:=case when j.risk_reason is null and p_retry and p_reason not in('refund_or_dispute','event_conflict','out_of_edition','currency_mismatch','invalid_proof') and j.attempts<8 then 'retry' else 'held' end;
 if next_status='held' then
  review_outcome:=public.review_reto_whop_sales_payment(p_sync_lease,j.payment_id,case when why in('not_paid','refund_or_dispute','out_of_edition','payment_incomplete','membership_unverified','affiliate_unverified','commission_unverified','currency_mismatch','provider_changed') then why else 'provider_changed' end);
  if review_outcome not in('review_required','skipped') or review_outcome is null then return 'invalid';end if;
 end if;
 update public.reto_whop_inbox_jobs set status=next_status,last_reason=why,
  risk_reason=case when why='refund_or_dispute' then why else j.risk_reason end,
  next_attempt_at=statement_timestamp()+make_interval(secs=>case j.attempts when 1 then 30 when 2 then 120 when 3 then 480 when 4 then 1800 when 5 then 3600 when 6 then 7200 else 21600 end),
  claim_id=null,claim_generation=null,sync_lease=null,claim_expires_at=null,updated_at=statement_timestamp()
 where payment_id=j.payment_id;
 return next_status;
end $$;

revoke all on function public.queue_reto_whop_inbox_payment(text,text,text),public.enqueue_reto_whop_inbox_event(text,text,text,text,text,timestamptz),
 public.claim_reto_whop_inbox_batch(integer),public.complete_reto_whop_inbox_import(uuid,integer,uuid,jsonb,text,text),
 public.complete_reto_whop_inbox_noncredit(uuid,integer,uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.enqueue_reto_whop_inbox_event(text,text,text,text,text,timestamptz),public.claim_reto_whop_inbox_batch(integer),
 public.complete_reto_whop_inbox_import(uuid,integer,uuid,jsonb,text,text),public.complete_reto_whop_inbox_noncredit(uuid,integer,uuid,text,boolean) to service_role;
comment on table public.reto_whop_inbox_control is 'Default-false deployment barrier. A later reviewed migration must implement atomic ranking/own totals/share quarantine before changing quarantine_ready. No runtime setter.';
comment on table public.reto_whop_inbox_events is 'Minimal signed Whop message evidence (IDs, digest, times); no buyer payload, personal information or secret.';
comment on table public.reto_whop_inbox_jobs is 'Durable exact pay-ID queue with generation CAS and sticky adverse-event hold; no financial reversal.';
commit;
