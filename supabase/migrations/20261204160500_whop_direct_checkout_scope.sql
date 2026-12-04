-- Extend existing service-only cache to store verified current product-affiliate identities.
-- A separate general click quota shares the existing global lock, never a synthetic owner.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.whop_single_checkout_cache drop constraint whop_single_checkout_cache_affiliate_id_check;
alter table public.whop_single_checkout_cache add constraint whop_single_checkout_cache_affiliate_id_check check(affiliate_id~'^(aff|apaf)_[A-Za-z0-9]{1,80}$');
alter table public.whop_single_checkout_rate_limits drop constraint whop_single_checkout_rate_limits_scope_key_check;
alter table public.whop_single_checkout_rate_limits add constraint whop_single_checkout_rate_limits_scope_key_check check(scope_key in ('global','general') or scope_key~'^owner:[0-9a-f-]{36}$' or scope_key~'^product:[0-9a-f-]{36}:prod_[A-Za-z0-9]{1,80}$' or scope_key~'^general-product:prod_[A-Za-z0-9]{1,80}$');
create function public.reserve_whop_general_checkout_rate(p_product_id text)
returns boolean language plpgsql security invoker set search_path='' as $rate$
declare
 current_window timestamptz:=date_trunc('minute',clock_timestamp());
 scopes text[];
 r record;
 cap integer;
begin
 if p_product_id is null or p_product_id!~'^prod_[A-Za-z0-9]{1,80}$' then return false;end if;
 -- Same common global lock as personal traffic; protect general capacity independently.
 -- General writes only quota rows, never cache/affiliation/payment/sales records.
 scopes:=array['global','general','general-product:'||p_product_id];
 insert into public.whop_single_checkout_rate_limits(scope_key,window_started_at,requests)
 select k,current_window,0 from unnest(scopes) k order by k on conflict(scope_key) do nothing;
 for r in select scope_key,window_started_at,requests from public.whop_single_checkout_rate_limits where scope_key=any(scopes) order by scope_key for update loop
  cap:=case when r.scope_key='global' then 120 when r.scope_key='general' then 60 else 10 end;
  if r.window_started_at>current_window or (r.window_started_at=current_window and r.requests>=cap) then return false;end if;
 end loop;
 update public.whop_single_checkout_rate_limits set requests=case when window_started_at=current_window then requests+1 else 1 end,window_started_at=current_window where scope_key=any(scopes);
 return found;
end $rate$;
revoke all on function public.reserve_whop_general_checkout_rate(text) from public,anon,authenticated,service_role;
grant execute on function public.reserve_whop_general_checkout_rate(text) to service_role;
commit;
