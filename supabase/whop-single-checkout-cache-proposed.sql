-- PROPOSED ONLY; apply after one-field connection table is reviewed.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_single_checkout_cache(
 cache_key text primary key check(cache_key~'^[0-9a-f]{64}$'),
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 affiliate_id text not null check(affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'),
 whop_user_id text not null check(whop_user_id~'^user_[A-Za-z0-9]{1,80}$'),
 code text not null check(code~'^[A-Za-z0-9-]{1,80}$'),
 product_id text not null check(product_id~'^prod_[A-Za-z0-9]{1,80}$'),
 variant_id text not null check(variant_id~'^plan_[A-Za-z0-9]{1,80}$'),
 state text not null check(state in ('pending','ready')),
 checkout_id text unique,
 purchase_url text,
 created_at timestamptz not null default now(),
 checked_at timestamptz,
 check(case when state='pending' then checkout_id is null and purchase_url is null and checked_at is null else checkout_id is not null and checkout_id~'^ch_[A-Za-z0-9]{1,80}$' and purchase_url is not null and (purchase_url='https://whop.com/checkout/'||checkout_id or purchase_url='https://whop.com/checkout/'||checkout_id||'/') and checked_at is not null end)
);
alter table public.whop_single_checkout_cache enable row level security;
revoke all on public.whop_single_checkout_cache from public,anon,authenticated,service_role;
grant select on public.whop_single_checkout_cache to service_role;
grant insert(cache_key,owner_id,seller_id,affiliate_id,whop_user_id,code,product_id,variant_id,state) on public.whop_single_checkout_cache to service_role;
grant update(state,checkout_id,purchase_url,checked_at) on public.whop_single_checkout_cache to service_role;
-- Immutable tuple + globally unique provider ID: ambiguous provider attempts remain pending; never recreate automatically.
-- Atomic fixed-minute quotas, scoped to verified internal owner and current product.
-- No IP addresses, cookies, buyer records or external identities used.
create table public.whop_single_checkout_rate_limits(
 scope_key text primary key check(scope_key='global' or scope_key~'^owner:[0-9a-f-]{36}$'
 or scope_key~'^product:[0-9a-f-]{36}:prod_[A-Za-z0-9]{1,80}$'),
 window_started_at timestamptz not null,
 requests integer not null check(requests between 0 and 120)
);
alter table public.whop_single_checkout_rate_limits enable row level security;
revoke all on public.whop_single_checkout_rate_limits from public,anon,authenticated,service_role;
grant select on public.whop_single_checkout_rate_limits to service_role;
grant insert(scope_key,window_started_at,requests),update(window_started_at,requests) on public.whop_single_checkout_rate_limits to service_role;
create function public.reserve_whop_single_checkout_rate(p_owner uuid,p_product_id text)
returns boolean language plpgsql security invoker set search_path='' as $rate$
declare
 current_window timestamptz:=date_trunc('minute',clock_timestamp());
 scopes text[];
 r record;
 cap integer;
begin
 if p_owner is null or p_product_id is null or p_product_id!~'^prod_[A-Za-z0-9]{1,80}$'
 then return false;end if;
 scopes:=array['global','owner:'||p_owner::text,'product:'||p_owner::text||':'||p_product_id];
 -- All callers check/lock the same global row first, then sorted narrower keys.
 insert into public.whop_single_checkout_rate_limits(scope_key,window_started_at,requests)
 select k,current_window,0 from unnest(scopes) k order by k on conflict(scope_key) do nothing;
 for r in select scope_key,window_started_at,requests from public.whop_single_checkout_rate_limits where scope_key=any(scopes) order by scope_key for update loop
  cap:=case when r.scope_key='global' then 120 when r.scope_key like 'owner:%' then 15 else 4 end;
  if r.window_started_at>current_window or (r.window_started_at=current_window and r.requests>=cap) then return false;end if;
 end loop;
 update public.whop_single_checkout_rate_limits
 set requests=case when window_started_at=current_window then requests+1 else 1 end,window_started_at=current_window
 where scope_key=any(scopes);
 return found;
end $rate$;
revoke all on function public.reserve_whop_single_checkout_rate(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.reserve_whop_single_checkout_rate(uuid,text) to service_role;
commit;
