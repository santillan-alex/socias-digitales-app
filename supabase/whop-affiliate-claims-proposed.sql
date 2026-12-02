-- PROPOSED ONLY. No migration applied. This is a private evidence inbox, not a Whop identity registry.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_affiliate_claims (
 owner_id uuid primary key references public.perfiles(id) on delete cascade,
 seller_id text not null default 'biz_wCQ2aqZn3wJXuV' check (seller_id='biz_wCQ2aqZn3wJXuV'),
 claimed_code text check (claimed_code~'^[A-Za-z0-9-]{1,80}$'),
 claimed_product_slug text check (length(claimed_product_slug)<=150 and claimed_product_slug~'^[a-z0-9]+(-[a-z0-9]+)*$'),
 consent_version integer not null check(consent_version=1),
 state text not null check(state in ('pendiente','revisada','rechazada','retirada')),
 revision integer not null default 1 check(revision between 1 and 999999999),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.perfiles(id) on delete set null,
 check ((state='retirada' and claimed_code is null and claimed_product_slug is null) or (state<>'retirada' and claimed_code is not null and claimed_product_slug is not null)),
 check ((state in ('pendiente','retirada') and reviewed_at is null and reviewed_by is null) or (state in ('revisada','rechazada') and reviewed_at is not null))
);
alter table public.whop_affiliate_claims enable row level security;
revoke all on table public.whop_affiliate_claims from public,anon,authenticated,service_role;
grant select,insert,update on table public.whop_affiliate_claims to service_role;
-- No anonymous/authenticated policies: all access through narrowly gated server routes.
-- No public code uniqueness reservation: a claimant must not be able to squat someone else's code.
-- Never promote claim to verified or use this table as proof of identity/commission.
commit;
