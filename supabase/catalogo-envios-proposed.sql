-- DRAFT ONLY. No real data, no order/payment/carrier action, no new database.
-- Requires independently verified domestic quote and Whop correlation contracts.
begin;
create table public.catalogo_envios_paquetes(
 producto_id uuid primary key references public.reto_catalogo_productos(id) on delete restrict,
 producto_version integer not null check(producto_version>0),
 origen_postal text not null check(origen_postal='1885'),
 largo_cm integer not null check(largo_cm between 1 and 300),
 ancho_cm integer not null check(ancho_cm between 1 and 300),
 alto_cm integer not null check(alto_cm between 1 and 300),
 peso_gramos integer not null check(peso_gramos between 1 and 100000),
 habilitado boolean not null default false
);
-- Private immutable quote snapshot per opaque buyer scope. No buyer name,
-- phone, street, email, DNI or provider credential is stored in this draft.
create table public.catalogo_envios_cotizaciones(
 id uuid primary key,
 producto_id uuid not null references public.reto_catalogo_productos(id) on delete restrict,
 producto_version integer not null check(producto_version>0),
 owner_id uuid references public.perfiles(id) on delete set null,
 alias text not null check(length(alias) between 3 and 32 and alias~'^[a-z]+(-[a-z]+)*$'),
 buyer_scope_digest text not null check(buyer_scope_digest~'^[0-9a-f]{64}$'),
 origen_postal text not null check(origen_postal='1885'),
 destino_postal text not null check(destino_postal~'^([0-9]{4}|[A-Z][0-9]{4}[A-Z]{3})$'),
 largo_cm integer not null check(largo_cm between 1 and 300),
 ancho_cm integer not null check(ancho_cm between 1 and 300),
 alto_cm integer not null check(alto_cm between 1 and 300),
 peso_gramos integer not null check(peso_gramos between 1 and 100000),
 evidencia_digest text not null check(evidencia_digest~'^[0-9a-f]{64}$'),
 verificada_at timestamptz not null,
 vence_at timestamptz not null check(vence_at>verificada_at and vence_at<=verificada_at+interval '30 minutes')
);
create table public.catalogo_envios_opciones(
 cotizacion_id uuid not null references public.catalogo_envios_cotizaciones(id) on delete restrict,
 opcion_id text not null check(opcion_id~'^[A-Za-z0-9_-]{3,128}$'),
 tipo text not null check(tipo in ('domicilio','sucursal')),
 sucursal_id text,
 importe_centavos bigint not null check(importe_centavos between 0 and 100000000000),
 moneda text not null check(moneda='ARS'),
 primary key(cotizacion_id,opcion_id),
 check((tipo='sucursal' and sucursal_id is not null and sucursal_id~'^[A-Za-z0-9_-]{3,128}$') or (tipo='domicilio' and sucursal_id is null))
);
-- Reserve order ID and exact snapshot before a future verified checkout can
-- attach the immutable provider reference. DB draft deliberately has no writer.
create table public.catalogo_envios_ordenes(
 id uuid primary key,
 cotizacion_id uuid not null unique,
 opcion_id text not null,
 producto_id uuid not null references public.reto_catalogo_productos(id) on delete restrict,
 producto_version integer not null check(producto_version>0),
 owner_id uuid references public.perfiles(id) on delete set null,
 snapshot_digest text not null unique check(snapshot_digest~'^[0-9a-f]{64}$'),
 seller_id text not null check(seller_id='biz_wCQ2aqZn3wJXuV'),
 provider_product_id text not null check(provider_product_id~'^prod_[A-Za-z0-9_-]{3,120}$'),
 provider_variant_id text not null check(provider_variant_id~'^[A-Za-z0-9_-]{3,128}$'),
 affiliate_identity_id text not null check(affiliate_identity_id~'^user_[A-Za-z0-9_-]{3,120}$'),
 checkout_reference text unique,
 payment_id text unique,
 moneda text not null check(moneda='ARS'),
 importe_producto_centavos bigint not null check(importe_producto_centavos between 0 and 100000000000),
 importe_envio_centavos bigint not null check(importe_envio_centavos between 0 and 100000000000),
 importe_total_centavos bigint not null check(importe_total_centavos=importe_producto_centavos+importe_envio_centavos),
 estado text not null default 'pendiente_pago' check(estado in ('pendiente_pago','pago_verificado','preparacion','despachado','entregado','cancelado')),
 revision integer not null default 0 check(revision>=0),
 tracking text check(tracking is null or tracking~'^[A-Z0-9-]{6,40}$'),
 created_at timestamptz not null default now(),
 foreign key(cotizacion_id,opcion_id) references public.catalogo_envios_opciones(cotizacion_id,opcion_id) on delete restrict,
 check((estado in ('pendiente_pago','cancelado')) or (checkout_reference is not null and payment_id is not null)),
 check(estado not in ('despachado','entregado') or tracking is not null)
);
-- Private, deduplicated immutable operational events; no provider raw payload.
create table public.catalogo_envios_eventos(
 id uuid primary key,
 orden_id uuid not null references public.catalogo_envios_ordenes(id) on delete restrict,
 origen text not null check(origen in ('whop_verificado','flor_manual')),
 provider_event_id text unique,
 tipo text not null check(tipo in ('pago_verificado','atribucion_verificada','preparar','despachar','entregar','cancelar_pendiente','reembolso_verificado')),
 evidencia_digest text not null check(evidencia_digest~'^[0-9a-f]{64}$'),
 revision integer not null check(revision>0),
 created_at timestamptz not null default now(),
 unique(orden_id,revision),
 check((origen='whop_verificado' and provider_event_id is not null and tipo in ('pago_verificado','atribucion_verificada','reembolso_verificado')) or (origen='flor_manual' and provider_event_id is null and tipo in ('preparar','despachar','entregar','cancelar_pendiente')))
);
-- Not a payout/points ledger; records only separate verified correlation.
create table public.catalogo_envios_atribuciones(
 orden_id uuid primary key references public.catalogo_envios_ordenes(id) on delete restrict,
 payment_id text not null unique,
 commission_ref text not null unique,
 affiliate_identity_id text not null check(affiliate_identity_id~'^user_[A-Za-z0-9_-]{3,120}$'),
 moneda text not null check(moneda in ('ARS','USD')),
 importe_comision_centavos bigint not null check(importe_comision_centavos between 0 and 100000000000),
 verificada_at timestamptz not null,
 evidencia_digest text not null check(evidencia_digest~'^[0-9a-f]{64}$')
);
alter table public.catalogo_envios_paquetes enable row level security;
alter table public.catalogo_envios_cotizaciones enable row level security;
alter table public.catalogo_envios_opciones enable row level security;
alter table public.catalogo_envios_ordenes enable row level security;
alter table public.catalogo_envios_eventos enable row level security;
alter table public.catalogo_envios_atribuciones enable row level security;
revoke all on public.catalogo_envios_paquetes,public.catalogo_envios_cotizaciones,public.catalogo_envios_opciones,public.catalogo_envios_ordenes,public.catalogo_envios_eventos,public.catalogo_envios_atribuciones from public,anon,authenticated,service_role;
-- No writes, no public customer access, no provider RPC. Only private reads after
-- later reviewed integration. Do not add grants until provider contract + CAS.
grant select on public.catalogo_envios_paquetes,public.catalogo_envios_cotizaciones,public.catalogo_envios_opciones,public.catalogo_envios_ordenes,public.catalogo_envios_eventos,public.catalogo_envios_atribuciones to service_role;
commit;
