-- Same Socias database. One private snapshot of explicitly selected public product IDs.
-- No existing rows, tables, policies or public roles are changed.
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_catalogo_public_snapshot (
 key text primary key check(key='mujerblack'),
 revision integer not null check(revision>0 and revision<1000000000),
 observed_at timestamptz not null,
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 60 and octet_length(items::text)<40000)
);
alter table public.whop_catalogo_public_snapshot enable row level security;
revoke all on public.whop_catalogo_public_snapshot from public,anon,authenticated,service_role;
grant select,insert,update on public.whop_catalogo_public_snapshot to service_role;
