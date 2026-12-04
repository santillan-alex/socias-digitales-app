-- Explicitly recognized internal sale, based on exact private declaration +
-- already-paid audited USD transfer. The provider ledger is never touched.
-- One balance per distinct payment. If native attribution, a duplicate or
-- adverse event arrives, the entire internal recognition is held in the same
-- statement snapshot; the actual manual transfer remains in audit only.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create function public.reto_internal_recognized_balances(p_owner uuid default null)
returns table(owner_id uuid,id uuid,sale_date date,gross_ars_minor numeric,actual_usd_minor numeric,provider_gross_usd_minor numeric,declared_at timestamptz,paid_at timestamptz)
language sql stable security definer set search_path='' as $$
 select c.owner_id,c.id,timezone('America/Argentina/Cordoba',c.provider_paid_at)::date,c.provider_gross_ars_minor::numeric,t.actual_minor::numeric,c.provider_gross_usd_minor::numeric,c.declared_at,t.actual_paid_at
 from public.reto_internal_commission_adjustments c join public.reto_internal_commission_settlements t on t.commission_id=c.id
 where (p_owner is null or c.owner_id=p_owner)
 and public.reto_business_eligible(c.owner_id)
 and c.recipient_whop_user_id=t.recipient_whop_user_id and t.actual_currency='USD'
 -- Current exact approved owner and bound consent; no test, withdrawn
 -- showcase, changed identity or ineligible account contributes anything.
 and exists(select 1 from public.catalogo_personal_aliases a join public.whop_single_affiliate_connections l on l.owner_id=a.owner_id and l.showcase_revision=a.revision_muestra
  where a.owner_id=c.owner_id and a.muestra_publica and a.version_consentimiento_muestra=3 and a.slug is not null and l.state='revisada' and l.seller_id='biz_wCQ2aqZn3wJXuV' and l.whop_user_id=c.recipient_whop_user_id)
 and public.reto_internal_commission_state(c)='pagada'
$$;
revoke all on function public.reto_internal_recognized_balances(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reto_internal_recognized_balances(uuid) to service_role;
-- Safe own/admin sale history; the payment/recipient/reference and digest
-- never leave this projection. Other held or settled audit facts continue
-- through the distinct internal commission view.
create function public.leer_reto_reconocimientos_internos(p_actor uuid,p_session uuid,p_role text)
returns table(id uuid,owner_id uuid,sale_date date,gross_ars_minor text,commission_usd_minor text,provider_gross_usd_minor text,declared_at timestamptz,paid_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if p_role not in('admin','alumna') or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,p_role),false) or p_role='alumna' and not coalesce(public.reto_business_eligible(p_actor),false) then raise exception 'denied' using errcode='42501';end if;
 return query select r.id,r.owner_id,r.sale_date,r.gross_ars_minor::text,r.actual_usd_minor::text,r.provider_gross_usd_minor::text,r.declared_at,r.paid_at
 from public.reto_internal_recognized_balances(case when p_role='admin' then null else p_actor end) r order by r.declared_at desc,r.id;
end $$;
revoke all on function public.leer_reto_reconocimientos_internos(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_reconocimientos_internos(uuid,uuid,text) to service_role;
-- Keep canonical RPC signatures/ACL and their original native/manual ledger
-- semantics. The appended balance is gross ARS + actual USD paid, never
-- FX-converted commission; ranking/prizes use their existing gross rule.
create or replace function public.reto_business_totals(p_owner uuid default null)
returns table(owner_id uuid,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with eligible as (
  select p.id from public.perfiles p where (p_owner is null or p.id=p_owner) and public.reto_business_eligible(p.id)
 ), balances as (
  select s.owner_id,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.edition='2026-12' and not s.is_test and s.state in ('approved','reversed') and (p_owner is null or s.owner_id=p_owner) and public.reto_business_eligible(s.owner_id)
   and (s.origin='manual' or (s.origin='whop' and public.reto_whop_sale_review_reason(s.id)='clear'))
  group by s.owner_id,s.id
  union all
  select r.owner_id,r.id,r.gross_ars_minor,0::numeric,0::numeric,r.actual_usd_minor,false
  from public.reto_internal_recognized_balances(p_owner) r
 ) select e.id,coalesce(sum(b.g_ars),0)::text,coalesce(sum(b.g_usd),0)::text,coalesce(sum(b.c_ars),0)::text,coalesce(sum(b.c_usd),0)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from eligible e left join balances b on b.owner_id=e.id group by e.id;
$$;

create or replace function public.reto_business_platform_totals(p_owner uuid,p_test boolean default false)
returns table(provider text,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with balances as (
  select s.provider,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.owner_id=p_owner and s.is_test=p_test and s.state in ('approved','reversed')
   and ((not p_test and public.reto_business_eligible(p_owner)) or (p_test and public.reto_business_test_eligible(p_owner)))
   and (s.origin='manual' or (s.origin='whop' and public.reto_whop_sale_review_reason(s.id)='clear'))
  group by s.provider,s.id
  union all
  select 'whop',r.id,r.gross_ars_minor,0::numeric,0::numeric,r.actual_usd_minor,false
  from public.reto_internal_recognized_balances(p_owner) r where not p_test and p_owner is not null
 ) select b.provider,sum(b.g_ars)::text,sum(b.g_usd)::text,sum(b.c_ars)::text,sum(b.c_usd)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from balances b group by b.provider;
$$;

create or replace function public.leer_reto_negocio_panel(p_actor uuid,p_session uuid,p_test boolean,p_periodo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare hoy date; hasta_periodo date; mes_inicio date; inicio date; limite date; report jsonb; goal public.reto_business_monthly_goals%rowtype;
begin
 if not public.reto_business_panel_actor(p_actor,p_session,p_test) then return jsonb_build_object('status','denied');end if;
 if p_periodo is null or p_periodo not in ('7d','10d','mes') then return jsonb_build_object('status','invalid');end if;
 hoy:=(statement_timestamp() at time zone 'America/Argentina/Cordoba')::date;
 if hoy<date '2026-12-01' then return jsonb_build_object('status','not_started');end if;
 hasta_periodo:=least(hoy,date '2026-12-31');
 mes_inicio:=date '2026-12-01';
 inicio:=greatest(date '2026-12-01',case p_periodo when '7d' then hasta_periodo-6 when '10d' then hasta_periodo-9 else date '2026-12-01' end);
 limite:=least(inicio,mes_inicio);
 with balances as materialized (
  select s.sale_date,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,
   sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,
   bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.owner_id=p_actor and s.edition='2026-12' and s.is_test=p_test and s.state in ('approved','reversed')
   and s.sale_date between limite and hoy and (s.origin='manual' or (s.origin='whop' and public.reto_whop_sale_review_reason(s.id)='clear'))
  group by s.sale_date,s.id
  union all
  select r.sale_date,r.id,r.gross_ars_minor,0::numeric,0::numeric,r.actual_usd_minor,false
  from public.reto_internal_recognized_balances(p_actor) r where not p_test and r.sale_date between limite and hoy
 ), fechas as (
  select (inicio+n)::date fecha from generate_series(0,hasta_periodo-inicio)n
 ), dias as (
  select f.fecha,coalesce(sum(b.g_ars),0)::text gross_ars_minor,coalesce(sum(b.g_usd),0)::text gross_usd_minor,
   coalesce(sum(b.c_ars),0)::text commission_ars_minor,coalesce(sum(b.c_usd),0)::text commission_usd_minor,
   count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer unknown_commissions,
   count(b.id) filter(where b.g_ars+b.g_usd>0)::integer ventas
  from fechas f left join balances b on b.sale_date=f.fecha group by f.fecha
 ), total_periodo as (
  select coalesce(sum(g_ars),0)::text gross_ars_minor,coalesce(sum(g_usd),0)::text gross_usd_minor,
   coalesce(sum(c_ars),0)::text commission_ars_minor,coalesce(sum(c_usd),0)::text commission_usd_minor,
   count(id) filter(where unknown_commission and g_ars+g_usd>0)::integer unknown_commissions,
   count(id) filter(where g_ars+g_usd>0)::integer ventas
  from balances where sale_date between inicio and hasta_periodo
 ), total_mes as (
  select coalesce(sum(g_ars),0)::text gross_ars_minor,coalesce(sum(g_usd),0)::text gross_usd_minor,
   coalesce(sum(c_ars),0)::text commission_ars_minor,coalesce(sum(c_usd),0)::text commission_usd_minor,
   count(id) filter(where unknown_commission and g_ars+g_usd>0)::integer unknown_commissions,
   count(id) filter(where g_ars+g_usd>0)::integer ventas
  from balances where sale_date between mes_inicio and hasta_periodo
 )
 select jsonb_build_object('totales',(select to_jsonb(t) from total_periodo t),
  'dias',(select jsonb_agg(to_jsonb(d) order by fecha) from dias d),'meta_totales',(select to_jsonb(t) from total_mes t)) into report;
 select * into goal from public.reto_business_monthly_goals g where g.owner_id=p_actor and g.mes=mes_inicio and g.is_test=p_test;
 if not public.reto_business_panel_actor(p_actor,p_session,p_test) then return jsonb_build_object('status','denied');end if;
 return jsonb_build_object('status','ok','periodo',p_periodo,'desde',inicio,'hasta',hasta_periodo,'hoy',hoy,'vista_previa',p_test,
  'meta',jsonb_build_object('mes',to_char(mes_inicio,'YYYY-MM'),'objetivo_usd_minor',goal.objetivo_usd_minor::text,'revision',coalesce(goal.revision,0),'editable',public.reto_business_panel_edition_open(hoy)))||report;
end $$;

-- Rollback to old application remains financially safe: read projections
-- retain the recognition, while old commission DTO rejects settled status.
comment on function public.reto_internal_recognized_balances(uuid) is 'Read-only audited recognition; native duplicate, risk and ineligibility exclude it atomically. Not a supplier/provider sale import or payout.';
commit;
