-- PROPOSED ONLY: add dormant OAuth ownership evidence and one encrypted flow per owner.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.whop_single_affiliate_connections
 add column oidc_verified_revision integer check(oidc_verified_revision between 1 and 999999999),
 add column oidc_verified_at timestamptz,
 add constraint whop_single_oidc_evidence_pair check((oidc_verified_revision is null)=(oidc_verified_at is null));
grant insert(oidc_verified_revision,oidc_verified_at),update(oidc_verified_revision,oidc_verified_at) on public.whop_single_affiliate_connections to service_role;
create table public.whop_oauth_link_flows(
 owner_id uuid primary key references public.perfiles(id) on delete cascade,
 state_hash text not null unique check(state_hash~'^[0-9a-f]{64}$'),
 session_hash text not null check(session_hash~'^[0-9a-f]{64}$'),
 sealed text check(sealed is null or length(sealed) between 1 and 512),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 connection_revision integer check(connection_revision between 1 and 999999998),
 created_at timestamptz not null,
 expires_at timestamptz not null check(expires_at>created_at and expires_at<=created_at+interval '5 minutes'),
 consumed_at timestamptz,
 check((consumed_at is null and sealed is not null) or (consumed_at is not null and sealed is null))
);
alter table public.whop_oauth_link_flows enable row level security;
revoke all on public.whop_oauth_link_flows from public,anon,authenticated,service_role;
grant select on public.whop_oauth_link_flows to service_role;
grant insert(owner_id,state_hash,session_hash,sealed,showcase_revision,connection_revision,created_at,expires_at,consumed_at),update(state_hash,session_hash,sealed,showcase_revision,connection_revision,created_at,expires_at,consumed_at) on public.whop_oauth_link_flows to service_role;
commit;
