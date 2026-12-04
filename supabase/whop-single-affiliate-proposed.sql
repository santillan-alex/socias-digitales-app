-- PROPOSED ONLY. Replaces un-applied paired-proof draft; same existing database.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_single_affiliate_connections(
 owner_id uuid primary key references public.perfiles(id) on delete cascade,
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 code text,
 reference text,
 affiliate_id text,
 whop_user_id text,
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 consent_version integer not null check(consent_version=2),
 state text not null check(state in ('pendiente','revisada','rechazada','retirada')),
 revision integer not null check(revision between 1 and 999999999),
 submitted_at timestamptz not null,
 reviewed_at timestamptz,
 reviewed_by uuid references public.perfiles(id) on delete set null,
 check(case when state='retirada' then code is null and reference is null and affiliate_id is null and whop_user_id is null else code is not null and code~'^[A-Za-z0-9-]{1,80}$' and reference is not null and length(reference)<=300 end),
 check(case when state='revisada' then affiliate_id is not null and affiliate_id~'^aff_[A-Za-z0-9]{1,80}$' and whop_user_id is not null and whop_user_id~'^user_[A-Za-z0-9]{1,80}$' else affiliate_id is null and whop_user_id is null end),
 check((state in ('pendiente','retirada') and reviewed_at is null and reviewed_by is null) or (state in ('revisada','rechazada') and reviewed_at is not null))
);
alter table public.whop_single_affiliate_connections enable row level security;
revoke all on public.whop_single_affiliate_connections from public,anon,authenticated,service_role;
grant select on public.whop_single_affiliate_connections to service_role;
grant insert(owner_id,seller_id,code,reference,affiliate_id,whop_user_id,showcase_revision,consent_version,state,revision,submitted_at,reviewed_at,reviewed_by) on public.whop_single_affiliate_connections to service_role;
grant update(code,reference,affiliate_id,whop_user_id,showcase_revision,state,revision,submitted_at,reviewed_at,reviewed_by) on public.whop_single_affiliate_connections to service_role;
create unique index whop_single_reviewed_code_unique on public.whop_single_affiliate_connections(seller_id,lower(code)) where state='revisada';
create unique index whop_single_reviewed_user_unique on public.whop_single_affiliate_connections(seller_id,whop_user_id) where state='revisada';
create unique index whop_single_reviewed_aff_unique on public.whop_single_affiliate_connections(seller_id,affiliate_id) where state='revisada';
commit;
