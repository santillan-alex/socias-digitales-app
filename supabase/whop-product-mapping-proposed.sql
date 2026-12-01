-- DRAFT ONLY. Do not apply until reviewed and separately authorized.
-- Additive private mapping. No automated writes, imports, publication or affiliate attribution.
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.whop_product_mapping_draft (
  source_account_id text not null check(source_account_id='biz_wCQ2aqZn3wJXuV'),
  provider_product_id text not null check(provider_product_id~'^prod_[A-Za-z0-9]{1,80}$'),
  provider_variant_id text not null check(provider_variant_id~'^plan_[A-Za-z0-9]{1,80}$'),
  local_product_id uuid references public.productos(id) on delete restrict,
  source_price_ars_minor bigint not null check(source_price_ars_minor>0),
  source_observed_at timestamptz not null,
  revision integer not null default 1 check(revision>0),
  state text not null default 'pendiente' check(state in ('pendiente','descartado')),
  primary key(source_account_id,provider_product_id,provider_variant_id),
  unique(source_account_id,provider_variant_id),
  unique(local_product_id)
);
alter table public.whop_product_mapping_draft enable row level security;
revoke all on table public.whop_product_mapping_draft from public,anon,authenticated,service_role;
grant select on public.whop_product_mapping_draft to service_role;
-- No INSERT/UPDATE/DELETE grants, no RPC. Later mapping requires explicit
-- admin per-product review and revision CAS with current provider and local revisions.
