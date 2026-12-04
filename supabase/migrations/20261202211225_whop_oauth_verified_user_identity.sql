begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- OAuth protocol data and ownership evidence are service-only. A browser can
-- neither mint an identity nor enumerate another learner's provider account.
create table public.whop_oauth_link_states (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 state_digest text not null unique check (state_digest ~ '^[a-f0-9]{64}$'),
 session_digest text not null check (session_digest ~ '^[a-f0-9]{64}$'),
 client_id text not null check (client_id ~ '^app_[A-Za-z0-9]{1,80}$'),
 issuer text not null check (issuer='https://api.whop.com'),
 redirect_uri text not null check (redirect_uri='https://app.sociasdigitales.com/api/whop/callback'),
 pkce_verifier text not null check (pkce_verifier ~ '^[A-Za-z0-9_-]{43}$'),
 nonce text not null check (nonce ~ '^[A-Za-z0-9_-]{43}$'),
 created_at timestamptz not null,
 expires_at timestamptz not null,
 check (expires_at=created_at+interval '10 minutes')
);
create index whop_oauth_link_states_expiration on public.whop_oauth_link_states(expires_at);
alter table public.whop_oauth_link_states enable row level security;
revoke all on table public.whop_oauth_link_states from public,anon,authenticated,service_role;
grant select,insert,update,delete on table public.whop_oauth_link_states to service_role;

create table public.whop_oauth_verified_identities (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 whop_user_id text not null check (whop_user_id ~ '^user_[A-Za-z0-9]{1,80}$'),
 issuer text not null check (issuer='https://api.whop.com'),
 client_id text not null check (client_id ~ '^app_[A-Za-z0-9]{1,80}$'),
 verified_at timestamptz not null,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 unique (issuer,client_id,whop_user_id),
 check (expires_at>verified_at and expires_at<=verified_at+interval '30 days'),
 check (revoked_at is null or revoked_at>=verified_at)
);
alter table public.whop_oauth_verified_identities enable row level security;
revoke all on table public.whop_oauth_verified_identities from public,anon,authenticated,service_role;
grant select,insert,update on table public.whop_oauth_verified_identities to service_role;

-- The auth schema is intentionally unavailable through the Data API. This
-- narrow definer bridge checks only a server-validated owner/session pair;
-- execution is never granted to browser roles and it cannot disclose rows.
create function public.whop_oauth_session_is_active(p_owner uuid,p_session uuid)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists (
  select 1 from auth.sessions s
  where s.id=p_session and s.user_id=p_owner
  and (s.not_after is null or s.not_after>statement_timestamp())
 );
$$;
revoke all on function public.whop_oauth_session_is_active(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.whop_oauth_session_is_active(uuid,uuid) to service_role;

comment on table public.whop_oauth_verified_identities is 'Whop OAuth ownership evidence only; does not grant merchant affiliation, catalog access, purchases or commissions. No access tokens, refresh tokens or emails.';
comment on table public.whop_oauth_link_states is 'At most one ten-minute OAuth attempt per owner. Raw state is never stored; verifier stays server-only and DELETE RETURNING consumes the attempt before exchange.';
commit;
