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
commit;
