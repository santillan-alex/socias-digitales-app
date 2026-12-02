-- Proposed additive only. No migration applied.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_personal_native_links (
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 product_id text not null check(product_id~'^prod_[A-Za-z0-9]{1,80}$'),
 native_url text,
 state text not null check(state in ('pendiente','aprobada','rechazada','retirada')),
 consent_version integer not null check(consent_version=1),
 showcase_revision integer not null check(showcase_revision between 1 and 999999999),
 revision integer not null default 1 check(revision between 1 and 999999999),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.perfiles(id) on delete set null,
 primary key(owner_id,product_id),
 check((state='retirada' and native_url is null) or (state<>'retirada' and native_url is not null and length(native_url)<=300 and native_url~'^https://whop\.com/mujerblack/[a-z0-9][a-z0-9-]{0,159}/?\?a=[A-Za-z0-9-]{1,80}$')),
 check((state in ('pendiente','retirada') and reviewed_at is null and reviewed_by is null) or (state in ('aprobada','rechazada') and reviewed_at is not null))
);
alter table public.whop_personal_native_links enable row level security;
revoke all on table public.whop_personal_native_links from public,anon,authenticated,service_role;
grant select on table public.whop_personal_native_links to service_role;
grant insert(owner_id,product_id,native_url,state,consent_version,showcase_revision,revision,submitted_at,reviewed_at,reviewed_by) on table public.whop_personal_native_links to service_role;
grant update(native_url,state,consent_version,showcase_revision,revision,submitted_at,reviewed_at,reviewed_by) on table public.whop_personal_native_links to service_role;
-- Prevent duplicated approved exact links across different owners; pending claims do not reserve a URL.
create unique index whop_native_links_approved_unique on public.whop_personal_native_links((replace(native_url,'/?a=','?a='))) where state='aprobada';
commit;
