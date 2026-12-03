-- Operational status only. No buyer information, financial facts, Whop writes or
-- changes to affiliation, access, stock, commission, payments or ranking.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table if not exists public.reto_whop_pedido_seguimiento(
 payment_id text primary key check(payment_id~'^pay_[A-Za-z0-9]{1,80}$'),
 estado text not null check(estado in('recibido','envio_pago_pendiente','envio_pago_informado','preparando','listo_para_retirar','enviado','en_camino','entregado','incidencia')),
 revision integer not null check(revision between 1 and 999999999),
 paid_at timestamptz not null,
 physical_pairs text[] not null check(cardinality(physical_pairs) between 1 and 100),
 actualizado_at timestamptz not null default statement_timestamp(),
 actualizado_por uuid not null,
 enlace_pago_envio text check(enlace_pago_envio is null or (estado='envio_pago_pendiente' and length(enlace_pago_envio) between 25 and 500 and enlace_pago_envio~'^https://(www[.])?andreani[.]com/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*/?$'))
);
create index if not exists reto_whop_pedido_seguimiento_fecha on public.reto_whop_pedido_seguimiento(actualizado_at desc,payment_id);
alter table public.reto_whop_pedido_seguimiento enable row level security;
revoke all on public.reto_whop_pedido_seguimiento from public,anon,authenticated,service_role;

-- These helpers are not callable by any API role. The exact physical pairs
-- are the server's configured map/verified payment projection, never a browser value.
create or replace function public.reto_pedido_valid_pairs(p_pairs text[],p_limit integer)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(cardinality(p_pairs) between 1 and p_limit and cardinality(p_pairs)=(select count(distinct v) from unnest(p_pairs) v)
  and not exists(select 1 from unnest(p_pairs) v where v is null or v!~'^prod_[A-Za-z0-9]{1,80}:plan_[A-Za-z0-9]{1,80}$'),false)
$$;

create or replace function public.reto_pedido_risk(p_payment text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.reto_whop_inbox_jobs j where j.payment_id=p_payment and
  (j.risk_reason is not null or j.last_reason in ('refund_or_dispute','event_conflict','not_paid','payment_incomplete','provider_changed')
    or (j.status='held' and coalesce(j.last_reason not in ('affiliate_unverified','membership_unverified','commission_unverified','out_of_edition','provider_import_skipped'),true))))
 or exists(select 1 from public.reto_whop_sales_imports i left join public.reto_business_sales s on s.id=i.sale_id
  where i.payment_id=p_payment and (i.is_test or i.sale_id is null or s.state is distinct from 'approved' or public.reto_whop_sale_review_reason(i.sale_id)<>'clear'))
$$;
-- An attribution-only hold for a payment without a canonical sale cannot
-- assign that order to anyone. Flor may still record manual fulfillment after
-- a fresh directly verified paid physical payment; adverse risks remain blocked.

create or replace function public.reto_pedido_atribucion(p_payment text,p_pairs text[])
returns table(sale_id uuid,owner_id uuid) language sql stable security invoker set search_path='' as $$
 select s.id,s.owner_id from public.reto_whop_sales_imports i join public.reto_business_sales s on s.id=i.sale_id
 where i.payment_id=p_payment and i.product_id||':'||i.variant_id=any(p_pairs)
 and s.edition='2026-12' and not i.is_test and not s.is_test
 and s.origin='whop' and s.provider='whop' and s.state='approved'
 and not public.reto_pedido_risk(p_payment)
 and public.reto_whop_sale_review_reason(s.id)='clear'
$$;

create or replace function public.reto_pedido_phone(p text)
returns text language sql immutable security invoker set search_path='' as $$
 select case when p is not null and length(trim(p)) between 8 and 40
    and trim(p)~'^\+?[0-9(][0-9 ().-]*$'
    and length(regexp_replace(p,'[^0-9]','','g')) between 8 and 15
    then trim(p) else null end
$$;

create or replace function public.reto_pedido_titulo(p_pairs text[])
returns text language sql stable security invoker set search_path='' as $$
 select case when cardinality(p_pairs)=1 and count(*)=1 then min(case when jsonb_typeof(x->'title')='string' and length(trim(x->>'title')) between 1 and 160 and (x->>'title')!~'[[:cntrl:]]' then trim(x->>'title') else null end) else null end
 from public.whop_catalogo_public_snapshot m cross join lateral jsonb_array_elements(m.items) x
 where m.key='mujerblack' and (x->>'productId')||':'||(x->>'variantId')=any(p_pairs)
$$;

-- Admin recent projections are sourced exclusively from Whop by the server.
-- A null input returns stored history only (without buyer information), so
-- completed/intermediate orders do not disappear when the 7-day list rotates.
create or replace function public.leer_reto_pedidos_seguimiento_admin(p_actor uuid,p_session uuid,p_orders jsonb)
returns table(payment_id text,estado text,revision integer,actualizado_at timestamptz,fecha timestamptz,bloqueado boolean,afiliada_nombre text,afiliada_whatsapp text,producto_titulo text,enlace_pago_envio text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then raise exception 'denied' using errcode='42501';end if;
 if p_orders is not null then
  if jsonb_typeof(p_orders)<>'array' or jsonb_array_length(p_orders)>60 or octet_length(p_orders::text)>900000 then raise exception 'invalid orders';end if;
  if exists(select 1 from jsonb_array_elements(p_orders) o where jsonb_typeof(o)<>'object' or not(o ?& array['payment_id','pairs']) or (select count(*) from jsonb_object_keys(o))<>2
   or coalesce(o->>'payment_id','')!~'^pay_[A-Za-z0-9]{1,80}$' or jsonb_typeof(o->'pairs')<>'array') then raise exception 'invalid orders';end if;
  if (select count(distinct o->>'payment_id') from jsonb_array_elements(p_orders)o)<>jsonb_array_length(p_orders)
   or exists(select 1 from jsonb_array_elements(p_orders)o where not public.reto_pedido_valid_pairs(array(select jsonb_array_elements_text(o->'pairs')),100)) then raise exception 'invalid exact orders';end if;
 end if;
 return query
 with exact_orders as(
  select o->>'payment_id' as pay,array(select jsonb_array_elements_text(o->'pairs')) as pairs from jsonb_array_elements(coalesce(p_orders,'[]'::jsonb)) o
  union all
  select t.payment_id,t.physical_pairs from public.reto_whop_pedido_seguimiento t where p_orders is null
 )
 select e.pay,coalesce(t.estado,'recibido'),coalesce(t.revision,0),t.actualizado_at,t.paid_at,
  (public.reto_pedido_risk(e.pay) or (t.payment_id is not null and t.physical_pairs is distinct from e.pairs)
   or exists(select 1 from public.reto_whop_sales_imports i where i.payment_id=e.pay and i.sale_id is not null and not(i.product_id||':'||i.variant_id=any(e.pairs)))),
  case when a.sale_id is not null then coalesce(nullif(left(trim(p.nombre),120),''),'Afiliada verificada') else null end,
  case when a.sale_id is not null then coalesce(public.reto_pedido_phone(p.whatsapp),public.reto_pedido_phone(p.telefono),public.reto_pedido_phone(case when jsonb_typeof(q.respuestas->'whatsapp')='string' then q.respuestas->>'whatsapp' end)) else null end,
  public.reto_pedido_titulo(e.pairs),case when t.estado='envio_pago_pendiente' and not public.reto_pedido_risk(e.pay) then t.enlace_pago_envio else null end
 from exact_orders e
 left join public.reto_whop_pedido_seguimiento t on t.payment_id=e.pay
 left join lateral public.reto_pedido_atribucion(e.pay,e.pairs) a on true
 left join public.perfiles p on p.id=a.owner_id
 left join public.reto_encuesta_respuestas q on q.usuaria_id=a.owner_id and q.edicion='reto-diciembre-2026' and q.completado_at is not null and q.completado_at<=statement_timestamp()
 order by t.actualizado_at desc nulls last,e.pay
 limit 501;
end $$;

-- Inputs do not include owner, seller, recipient, money, commission or tracking
-- code. TS has just verified the exact payment through a fixed-account GET.
-- A status is advisory only; database risk and the CAS are checked atomically.
create or replace function public.guardar_reto_pedido_seguimiento(p_actor uuid,p_session uuid,p_payment text,p_expected integer,p_estado text,p_paid_at timestamptz,p_pairs text[],p_link_supplied boolean,p_enlace text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row public.reto_whop_pedido_seguimiento%rowtype; ordenadas text[]; r integer; momento timestamptz; enlace text;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_payment is null or p_payment!~'^pay_[A-Za-z0-9]{1,80}$' or p_expected is null or p_expected not between 0 and 999999998
 or p_estado is null or p_estado not in ('recibido','envio_pago_pendiente','envio_pago_informado','preparando','listo_para_retirar','enviado','en_camino','entregado','incidencia')
 or p_paid_at is null or p_paid_at>statement_timestamp()+interval '1 minute' or not public.reto_pedido_valid_pairs(p_pairs,100)
 or p_link_supplied is null or (not p_link_supplied and p_enlace is not null)
 or (p_enlace is not null and (p_estado<>'envio_pago_pendiente' or length(p_enlace) not between 25 and 500 or p_enlace!~'^https://(www[.])?andreani[.]com/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*/?$')) then return jsonb_build_object('status','invalid');end if;
 select array_agg(v order by v) into ordenadas from unnest(p_pairs)v;
 if exists(select 1 from unnest(ordenadas) v where split_part(v,':',1) in ('prod_ocZucfjy5TLeg','prod_ufavRQrOYmJtU','prod_CVDSrvtvYOYRs','prod_D3PDJodboUoiV','prod_hv5UZJkjKHjYu','prod_uzYf4BbPX5Ncg')) then return jsonb_build_object('status','review');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||p_payment,0));
 perform 1 from public.reto_whop_sales_imports i where i.payment_id=p_payment for share;
 perform 1 from public.reto_whop_inbox_jobs j where j.payment_id=p_payment for share;
 if public.reto_pedido_risk(p_payment) or exists(select 1 from public.reto_whop_sales_imports i where i.payment_id=p_payment and i.sale_id is not null and not(i.product_id||':'||i.variant_id=any(ordenadas))) then return jsonb_build_object('status','review');end if;
 select * into current_row from public.reto_whop_pedido_seguimiento t where t.payment_id=p_payment for update;
 if coalesce(current_row.revision,0)<>p_expected then return jsonb_build_object('status','stale');end if;
 if current_row.payment_id is not null and (current_row.paid_at is distinct from p_paid_at or current_row.physical_pairs is distinct from ordenadas) then return jsonb_build_object('status','review');end if;
 enlace:=case when p_estado<>'envio_pago_pendiente' then null when p_link_supplied then p_enlace else current_row.enlace_pago_envio end;
 if coalesce(current_row.estado,'recibido')=p_estado and current_row.enlace_pago_envio is not distinct from enlace then return jsonb_build_object('status','invalid');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if current_row.payment_id is null then
  insert into public.reto_whop_pedido_seguimiento(payment_id,estado,revision,paid_at,physical_pairs,actualizado_por,enlace_pago_envio)
   values(p_payment,p_estado,1,p_paid_at,ordenadas,p_actor,enlace) returning revision,actualizado_at into r,momento;
 else
  update public.reto_whop_pedido_seguimiento t set estado=p_estado,revision=t.revision+1,actualizado_por=p_actor,actualizado_at=statement_timestamp(),enlace_pago_envio=enlace
   where t.payment_id=p_payment and t.revision=p_expected returning t.revision,t.actualizado_at into r,momento;
 end if;
 return case when r is null then jsonb_build_object('status','stale') else jsonb_build_object('status','saved','id',p_payment,'estado',p_estado,'revision',r,'actualizadoAt',momento,'enlacePagoEnvio',enlace) end;
end $$;

-- Own list never returns payment IDs, buyer, addresses, phones, affiliate user
-- names, seller IDs, monetary amounts, or private physical keys. The exact
-- immutable verified import determines owner, not a name or any submitted code.
create or replace function public.leer_reto_mis_pedidos(p_actor uuid,p_session uuid,p_pairs text[])
returns table(id uuid,fecha date,estado text,revision integer,actualizado_at timestamptz,producto_titulo text,enlace_pago_envio text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false)
 or not coalesce(public.reto_business_eligible(p_actor),false) then raise exception 'denied' using errcode='42501';end if;
 if not public.reto_pedido_valid_pairs(p_pairs,300) then raise exception 'invalid physical map';end if;
 return query
 select s.id,s.sale_date,coalesce(t.estado,'recibido'),coalesce(t.revision,0),t.actualizado_at,public.reto_pedido_titulo(array[i.product_id||':'||i.variant_id]),case when t.estado='envio_pago_pendiente' then t.enlace_pago_envio else null end
 from public.reto_business_sales s
 join public.reto_whop_sales_imports i on i.sale_id=s.id and i.owner_id=s.owner_id
 left join public.reto_whop_pedido_seguimiento t on t.payment_id=i.payment_id
 where s.owner_id=p_actor and s.edition='2026-12' and not s.is_test and not i.is_test and s.origin='whop' and s.provider='whop' and s.state='approved'
 and public.reto_whop_sale_review_reason(s.id)='clear' and not public.reto_pedido_risk(i.payment_id)
 and (i.product_id||':'||i.variant_id=any(p_pairs) or i.product_id||':'||i.variant_id=any(t.physical_pairs))
 and (t.payment_id is null or i.product_id||':'||i.variant_id=any(t.physical_pairs))
 order by s.sale_date desc,s.id
 limit 501;
end $$;

-- The learner reports a third party's shipping-payment notification. This is
-- not financial proof. One CAS transition only; never a payment/commission,
-- automatic shipment, message to the buyer, or new entitlement.
create or replace function public.informar_reto_pago_envio(p_actor uuid,p_session uuid,p_sale_id uuid,p_expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare pay text; current_row public.reto_whop_pedido_seguimiento%rowtype; r integer; momento timestamptz;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 if p_sale_id is null or p_expected is null or p_expected not between 1 and 999999998 then return jsonb_build_object('status','invalid');end if;
 select i.payment_id into pay from public.reto_business_sales s join public.reto_whop_sales_imports i on i.sale_id=s.id and i.owner_id=s.owner_id
 where s.id=p_sale_id and s.owner_id=p_actor and s.edition='2026-12' and not s.is_test and not i.is_test and s.origin='whop' and s.provider='whop' and s.state='approved';
 if pay is null then return jsonb_build_object('status','denied');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-fulfillment:'||pay,0));
 perform 1 from public.reto_whop_sales_imports i where i.payment_id=pay for share;
 perform 1 from public.reto_whop_inbox_jobs j where j.payment_id=pay for share;
 select * into current_row from public.reto_whop_pedido_seguimiento t where t.payment_id=pay for update;
 if not found or current_row.revision<>p_expected then return jsonb_build_object('status','stale');end if;
 if current_row.estado<>'envio_pago_pendiente' or current_row.enlace_pago_envio is null or public.reto_pedido_risk(pay)
 or not exists(select 1 from public.reto_pedido_atribucion(pay,current_row.physical_pairs) a where a.sale_id=p_sale_id and a.owner_id=p_actor) then return jsonb_build_object('status','review');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or not coalesce(public.reto_business_eligible(p_actor),false) then return jsonb_build_object('status','denied');end if;
 update public.reto_whop_pedido_seguimiento t set estado='envio_pago_informado',revision=t.revision+1,actualizado_por=p_actor,actualizado_at=statement_timestamp(),enlace_pago_envio=null
 where t.payment_id=pay and t.revision=p_expected and t.estado='envio_pago_pendiente' returning t.revision,t.actualizado_at into r,momento;
 return case when r is null then jsonb_build_object('status','stale') else jsonb_build_object('status','saved','id',p_sale_id,'estado','envio_pago_informado','revision',r,'actualizadoAt',momento,'enlacePagoEnvio',null) end;
end $$;

revoke all on function public.reto_pedido_valid_pairs(text[],integer),public.reto_pedido_risk(text),public.reto_pedido_atribucion(text,text[]),public.reto_pedido_phone(text),public.reto_pedido_titulo(text[]),public.leer_reto_pedidos_seguimiento_admin(uuid,uuid,jsonb),public.guardar_reto_pedido_seguimiento(uuid,uuid,text,integer,text,timestamptz,text[],boolean,text),public.leer_reto_mis_pedidos(uuid,uuid,text[]),public.informar_reto_pago_envio(uuid,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_pedidos_seguimiento_admin(uuid,uuid,jsonb),public.guardar_reto_pedido_seguimiento(uuid,uuid,text,integer,text,timestamptz,text[],boolean,text),public.leer_reto_mis_pedidos(uuid,uuid,text[]),public.informar_reto_pago_envio(uuid,uuid,uuid,integer) to service_role;
commit;
