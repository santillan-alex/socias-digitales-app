-- Private own business dashboard: a read-only period projection of the
-- existing verified net ledger and a separate personal monthly goal.
-- No sales, commissions, points, Whop, ranking or access changes.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_business_monthly_goals (
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 mes date not null check(extract(day from mes)=1),
 is_test boolean not null,
 objetivo_usd_minor bigint not null check(objetivo_usd_minor between 1 and 100000000000),
 revision integer not null check(revision between 1 and 999999999),
 actualizado_at timestamptz not null default statement_timestamp(),
 primary key(owner_id,mes,is_test)
);
alter table public.reto_business_monthly_goals enable row level security;
revoke all on public.reto_business_monthly_goals from public,anon,authenticated,service_role;

-- The API obtains p_test exclusively from the existing explicit commercial
-- pilot guard. SQL also enforces the exact eligible account and live session,
-- approved Reto membership and current independently verified Whop identity.
create function public.reto_business_panel_actor(p_actor uuid,p_session uuid,p_test boolean)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(p_test is not null and public.whop_reto_merchant_live_session(p_actor,p_session,'alumna')
 and ((not p_test and public.reto_business_eligible(p_actor)) or (p_test and public.reto_business_test_eligible(p_actor)
  and exists(select 1 from public.reto_diciembre_membresias m join public.whop_single_affiliate_connections c on c.owner_id=m.usuaria_id and c.state='revisada'
   join public.whop_oauth_verified_identities i on i.owner_id=c.owner_id and i.whop_user_id=c.whop_user_id
   where m.usuaria_id=p_actor and m.estado='aprobada' and i.issuer='https://api.whop.com' and i.revoked_at is null
   and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()))),false)
$$;

-- One fixed edition; do not create a future goal for an unsupported ledger.
create function public.reto_business_panel_edition_open(p_hoy date)
returns boolean language sql immutable security invoker set search_path='' as $$ select coalesce(p_hoy between date '2026-12-01' and date '2026-12-31',false) $$;

-- Return only exact integer minor-unit balances by original Argentina sale
-- date. The caller aggregates currency before the fixed 1700 conversion.
-- Same financial quarantine, full/partial reversal and unknown-commission
-- semantics as the authoritative ranking, with no row-level PII or IDs.
create function public.leer_reto_negocio_panel(p_actor uuid,p_session uuid,p_test boolean,p_periodo text)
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

-- One private goal per actual owner/month/ledger scope. A stale browser can
-- never overwrite a newer goal; previous months retain their own rows.
create function public.guardar_reto_negocio_meta(p_actor uuid,p_session uuid,p_test boolean,p_mes text,p_expected integer,p_objetivo bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare mes_inicio date:=date '2026-12-01'; hoy date; n integer;
begin
 if not public.reto_business_panel_actor(p_actor,p_session,p_test) then return jsonb_build_object('status','denied');end if;
 hoy:=(statement_timestamp() at time zone 'America/Argentina/Cordoba')::date;
 if not public.reto_business_panel_edition_open(hoy) then return jsonb_build_object('status','closed');end if;
 if p_mes is null or p_mes!~'^[0-9]{4}-[0-9]{2}$' or p_expected is null or p_expected not between 0 and 999999998 or p_objetivo is null or p_objetivo not between 1 and 100000000000 then return jsonb_build_object('status','invalid');end if;
 if p_mes<>to_char(mes_inicio,'YYYY-MM') then return jsonb_build_object('status','stale');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-monthly-goal:'||p_actor::text||':'||p_mes||':'||p_test::text,0));
 if not public.reto_business_panel_actor(p_actor,p_session,p_test) then return jsonb_build_object('status','denied');end if;
 if p_expected=0 then
  insert into public.reto_business_monthly_goals(owner_id,mes,is_test,objetivo_usd_minor,revision)
  values(p_actor,mes_inicio,p_test,p_objetivo,1) on conflict(owner_id,mes,is_test) do nothing returning revision into n;
 else
  update public.reto_business_monthly_goals set objetivo_usd_minor=p_objetivo,revision=revision+1,actualizado_at=statement_timestamp()
  where owner_id=p_actor and mes=mes_inicio and is_test=p_test and revision=p_expected returning revision into n;
 end if;
 if n is null then return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','ok','mes',p_mes,'revision',n,'objetivo_usd_minor',p_objetivo::text);
end $$;

revoke all on function public.reto_business_panel_edition_open(date),public.reto_business_panel_actor(uuid,uuid,boolean),public.leer_reto_negocio_panel(uuid,uuid,boolean,text),public.guardar_reto_negocio_meta(uuid,uuid,boolean,text,integer,bigint) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_negocio_panel(uuid,uuid,boolean,text),public.guardar_reto_negocio_meta(uuid,uuid,boolean,text,integer,bigint) to service_role;
commit;
