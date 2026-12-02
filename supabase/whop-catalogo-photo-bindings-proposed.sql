-- PROPOSAL ONLY. Do not apply before explicit reviewed owner authority.
-- Existing Supabase project, no new storage bucket and no public data grants.
begin;
create table public.whop_catalogo_photo_bindings (
 account_id text not null check(account_id='biz_wCQ2aqZn3wJXuV'),
 product_id text primary key check(product_id ~ '^prod_[A-Za-z0-9]{1,80}$'),
 variant_id text not null unique check(variant_id ~ '^plan_[A-Za-z0-9]{1,80}$'),
 sku text not null unique check(sku ~ '^[0-9]{8,15}$'),
 source_sha256 text not null check(source_sha256 ~ '^[a-f0-9]{64}$'),
 asset_sha256 text not null check(asset_sha256 ~ '^[a-f0-9]{64}$'),
 state text not null default 'borrador' check(state in ('borrador','publicada','retirada')),
 revision bigint not null default 1 check(revision>0 and revision<1000000000),
 approved_by uuid,
 approved_at timestamptz,
 check (state <> 'publicada' or (approved_by is not null and approved_at is not null))
);
alter table public.whop_catalogo_photo_bindings enable row level security;
revoke all privileges on public.whop_catalogo_photo_bindings from public, anon, authenticated, service_role;
grant select on public.whop_catalogo_photo_bindings to service_role;
commit;
-- No mutation API, no existing rows or storage objects changed. The subsequent
-- supervised publication writer must be separately reviewed with immutable
-- SKU, source and canonical hashes, R2 readback and revision compare-and-swap.
