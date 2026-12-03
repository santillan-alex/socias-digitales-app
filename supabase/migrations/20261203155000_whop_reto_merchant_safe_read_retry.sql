-- A failed preflight is retryable only when no provider dispatch was ever
-- reserved. The original attempt is preserved in a separate private history;
-- ordinary approvals, uncertain/written attempts, sales and affiliate proofs
-- remain unchanged. Nothing in this migration creates an affiliation.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.whop_reto_merchant_read_retry_history (
 attempt_id uuid primary key,
 owner_id uuid not null,
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 client_id text not null check(client_id~'^app_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 reference text not null check(length(reference) between 1 and 300),
 connection_revision integer not null check(connection_revision between 1 and 999999998),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 claimed_by uuid not null,
 claimed_at timestamptz not null,
 outcome text not null check(outcome='read_unavailable'),
 dispatch_reserved_at timestamptz check(dispatch_reserved_at is null),
 finished_at timestamptz not null check(finished_at>=claimed_at),
 retried_by uuid not null,
 retried_at timestamptz not null check(retried_at>=finished_at+interval '60 seconds')
);
create index whop_reto_merchant_read_retry_history_owner on public.whop_reto_merchant_read_retry_history(owner_id);
create index whop_reto_merchant_read_retry_history_subject on public.whop_reto_merchant_read_retry_history(seller_id,whop_user_id);
create index whop_reto_merchant_read_retry_history_code on public.whop_reto_merchant_read_retry_history(seller_id,lower(code));
alter table public.whop_reto_merchant_read_retry_history enable row level security;
revoke all on public.whop_reto_merchant_read_retry_history from public,anon,authenticated,service_role;

-- Internal helper; both UI availability and the actual claim require the
-- same currently valid exact consent and independently verified identity.
-- It never authorizes a provider call by itself.
create function public.whop_reto_merchant_read_retry_allowed(
 p_old public.whop_reto_merchant_approval_attempts,p_ctx jsonb,p_expected integer,p_client_id text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_old.outcome='read_unavailable' and p_old.dispatch_reserved_at is null
 and p_old.finished_at is not null and p_old.finished_at<=statement_timestamp()-interval '60 seconds'
 and p_old.owner_id not in ('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)
 and p_old.seller_id='biz_wCQ2aqZn3wJXuV' and p_old.client_id=p_client_id and p_old.connection_revision=p_expected
 and p_ctx is not null and p_old.whop_user_id=p_ctx->>'user_id' and p_old.code=p_ctx->>'code'
 and p_old.reference=p_ctx->>'reference' and p_old.showcase_revision=(p_ctx->>'showcase_revision')::integer
 and not exists(select 1 from public.whop_reto_merchant_general_proofs g where g.attempt_id=p_old.attempt_id
  or (g.owner_id=p_old.owner_id and g.connection_revision=p_expected))
 -- At most two explicit retries (three attempts total); use owner, exact
 -- subject and code so a recycled alias cannot reset the durable limit.
 and (select count(*) from public.whop_reto_merchant_read_retry_history h where h.owner_id=p_old.owner_id
  or (h.seller_id=p_old.seller_id and (h.whop_user_id=p_old.whop_user_id or lower(h.code)=lower(p_old.code))))<2,false)
$$;

-- Existing read/normal-claim RPCs stay backward compatible. Only a proven
-- retryable pre-dispatch failure obtains the new UI state.
create or replace function public.read_whop_reto_merchant_approval(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text)
returns text language plpgsql security definer set search_path='' as $$
declare old public.whop_reto_merchant_approval_attempts%rowtype;ctx jsonb;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return 'denied';end if;
 select * into old from public.whop_reto_merchant_approval_attempts where owner_id=p_owner;
 if found then
  if old.outcome='read_unavailable' and old.dispatch_reserved_at is null and old.finished_at is not null then
   ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);
   if public.whop_reto_merchant_read_retry_allowed(old,ctx,p_expected,p_client_id) then return 'read_retry_ready';end if;
  end if;
  return old.outcome;
 end if;
 return case when public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id) is null then 'waiting' else 'ready' end;
end $$;

-- Separate explicit action; an existing/legacy ordinary claim never retries.
-- Lock the owner through request_context, then the exact old attempt. Rotate
-- attempt_id only after archiving its complete read-failure audit atomically.
-- Late calls carrying the old UUID cannot reserve or finish the fresh claim.
create function public.claim_whop_reto_merchant_read_retry(p_actor uuid,p_session uuid,p_owner uuid,p_expected integer,p_client_id text,p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ctx jsonb;old public.whop_reto_merchant_approval_attempts%rowtype;aid uuid;
begin
 if p_confirmed is distinct from true or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 ctx:=public.whop_reto_merchant_request_context(p_owner,p_expected,p_client_id);
 if ctx is null then return jsonb_build_object('status','blocked');end if;
 select * into old from public.whop_reto_merchant_approval_attempts where owner_id=p_owner for update;
 if not found or not public.whop_reto_merchant_read_retry_allowed(old,ctx,p_expected,p_client_id) then return jsonb_build_object('status','attempt_exists');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 insert into public.whop_reto_merchant_read_retry_history(attempt_id,owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,claimed_by,claimed_at,outcome,dispatch_reserved_at,finished_at,retried_by,retried_at)
 values(old.attempt_id,old.owner_id,old.seller_id,old.whop_user_id,old.client_id,old.code,old.reference,old.connection_revision,old.showcase_revision,old.claimed_by,old.claimed_at,old.outcome,old.dispatch_reserved_at,old.finished_at,p_actor,statement_timestamp());
 update public.whop_reto_merchant_approval_attempts set attempt_id=gen_random_uuid(),claimed_by=p_actor,claimed_at=statement_timestamp(),outcome='claimed',finished_at=null
 where owner_id=p_owner and attempt_id=old.attempt_id and outcome='read_unavailable' and finished_at=old.finished_at and dispatch_reserved_at is null returning attempt_id into aid;
 if not found then raise exception 'changed pre-dispatch attempt';end if;
 return ctx||jsonb_build_object('status','claimed','attempt_id',aid);
end $$;

revoke all on function public.whop_reto_merchant_read_retry_allowed(public.whop_reto_merchant_approval_attempts,jsonb,integer,text),public.claim_whop_reto_merchant_read_retry(uuid,uuid,uuid,integer,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.claim_whop_reto_merchant_read_retry(uuid,uuid,uuid,integer,text,boolean) to service_role;
comment on table public.whop_reto_merchant_read_retry_history is 'Append-only exact pre-dispatch failures superseded by explicit administrator read retries; any reserved/uncertain provider write remains terminal.';
commit;
