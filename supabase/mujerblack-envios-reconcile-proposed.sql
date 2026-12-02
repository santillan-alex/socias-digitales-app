-- PROPOSED ONLY: existing Socias database; no data, no provider, no activation.
begin;
set local lock_timeout='3s';
set local statement_timeout='15s';

-- Selection intent, independent of currently visible snapshot.
create table public.whop_catalogo_public_selection(
 key text primary key check(key='mujerblack'),
 revision integer not null check(revision between 1 and 999999999),
 desired_ids text[] not null check(cardinality(desired_ids) between 0 and 60),
 updated_at timestamptz not null default now(),
 updated_by uuid references public.perfiles(id) on delete set null,
 check(array_ndims(desired_ids) is null or array_ndims(desired_ids)=1),
 check(array_position(desired_ids,null) is null)
);
-- IDs are validated and deduplicated by a later narrow writer; this base has no writer.
-- The public snapshot is NOT altered, imported or reselected automatically by this DDL.

-- Only operational references, not customer street/name/email/phone, credentials,
-- raw provider payloads, payment account data, commissions, or new checkout.
create table public.mujerblack_envios_pedidos(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 order_digest text not null check(order_digest~'^[0-9a-f]{64}$'),
 payment_updated_at timestamptz not null,
 observed_at timestamptz not null check(observed_at>=payment_updated_at),
 revision integer not null default 0 check(revision between 0 and 999999999),
 created_at timestamptz not null default now()
);
create table public.mujerblack_envios_eventos(
 payment_id text not null references public.mujerblack_envios_pedidos(payment_id) on delete restrict,
 revision integer not null check(revision between 1 and 999999999),
 action_id uuid not null unique,
 actor_id uuid references public.perfiles(id) on delete set null,
 order_digest text not null check(order_digest~'^[0-9a-f]{64}$'),
 payment_updated_at timestamptz not null,
 observed_at timestamptz not null check(observed_at>=payment_updated_at),
 event_kind text not null check(event_kind in ('cotizar','confirmar_flete_manual','preparar','despachar','entregar','requiere_revision','cancelar')),
 -- All operational evidence is private and must be bound to this order and revision.
 evidence_digest text not null check(evidence_digest~'^[0-9a-f]{64}$'),
 quote_revision integer,
 destination_postal text check(destination_postal~'^([0-9]{4}|[A-Z][0-9]{4}[A-Z]{3})$'),
 origin_postal text check(origin_postal='1885'),
 delivery_kind text check(delivery_kind in ('domicilio','sucursal')),
 package_grams integer check(package_grams between 1 and 50000),
 package_height_cm integer check(package_height_cm between 1 and 300),
 package_width_cm integer check(package_width_cm between 1 and 300),
 package_length_cm integer check(package_length_cm between 1 and 300),
 quote_ars_cents bigint check(quote_ars_cents between 0 and 100000000000),
 quote_at timestamptz,
 quote_expires_at timestamptz,
 collected_ars_cents bigint check(collected_ars_cents between 0 and 100000000000),
 tracking_ref text check(tracking_ref ~ '^[A-Za-z0-9-]{6,40}$'),
 created_at timestamptz not null default now(),
 primary key(payment_id,revision),
 foreign key(payment_id,quote_revision) references public.mujerblack_envios_eventos(payment_id,revision) on delete restrict,
 check(quote_revision is null or quote_revision<revision),
 check(
   (event_kind='cotizar' and quote_revision is null and destination_postal is not null and origin_postal is not null and delivery_kind is not null and package_grams is not null and package_height_cm is not null and package_width_cm is not null and package_length_cm is not null and quote_ars_cents is not null and quote_at is not null and (quote_expires_at is null or quote_expires_at>quote_at) and collected_ars_cents is null and tracking_ref is null)
   or
   (event_kind<>'cotizar' and destination_postal is null and origin_postal is null and delivery_kind is null and package_grams is null and package_height_cm is null and package_width_cm is null and package_length_cm is null and quote_ars_cents is null and quote_at is null and quote_expires_at is null and ((event_kind='confirmar_flete_manual' and quote_revision is not null and collected_ars_cents is not null and tracking_ref is null) or (event_kind='preparar' and quote_revision is not null and collected_ars_cents is null and tracking_ref is null) or (event_kind in ('despachar','entregar') and quote_revision is not null and collected_ars_cents is null and tracking_ref is not null) or (event_kind in ('requiere_revision','cancelar') and collected_ars_cents is null and tracking_ref is null)))
 )
);
create index mujerblack_envios_eventos_actor_idx on public.mujerblack_envios_eventos(actor_id);
create index whop_catalogo_public_selection_actor_idx on public.whop_catalogo_public_selection(updated_by);

alter table public.whop_catalogo_public_selection enable row level security;
alter table public.mujerblack_envios_pedidos enable row level security;
alter table public.mujerblack_envios_eventos enable row level security;
revoke all on public.whop_catalogo_public_selection, public.mujerblack_envios_pedidos, public.mujerblack_envios_eventos from public,anon,authenticated,service_role;
grant select on public.whop_catalogo_public_selection, public.mujerblack_envios_pedidos, public.mujerblack_envios_eventos to service_role;
-- No write grants or new RPC in this base.
commit;
