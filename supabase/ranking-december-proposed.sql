-- PROPOSED, not applied. Review and test in an isolated database first.
-- Separate from legacy results. Dec 2026 ART; explicit individual evidence.
create table public.ranking_december_policy (
  id text primary key check (id='2026-12'),
  points_per_usd_hundredths integer not null check(points_per_usd_hundredths between 1 and 10000),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create table public.ranking_december_sales (
  id uuid primary key, -- reference retained without imposing a new deletion rule on legacy Results
  owner_id uuid not null,
  receipt_digest text not null unique check(receipt_digest ~ '^[a-f0-9]{64}$'),
  net_minor bigint not null check(net_minor between 1 and 100000000000),
  state text not null default 'pending' check(state in ('pending','approved','rejected','reversed')),
  submitted_at timestamptz not null default now()
);
create table public.ranking_december_ledger (
  sale_id uuid not null references public.ranking_december_sales(id) on delete restrict,
  action text not null check(action in ('approved','rejected','reversed')),
  actor_id uuid not null,
  delta_hundredths bigint not null check(delta_hundredths between -10000000000000 and 10000000000000),
  reviewed_at timestamptz not null default now(),
  primary key(sale_id,action),
  check((action='approved' and delta_hundredths>=0) or (action='reversed' and delta_hundredths<=0) or (action='rejected' and delta_hundredths=0))
);
create index ranking_december_sales_owner on public.ranking_december_sales(owner_id);
alter table public.ranking_december_policy enable row level security;
alter table public.ranking_december_sales enable row level security;
alter table public.ranking_december_ledger enable row level security;
revoke all on public.ranking_december_policy,public.ranking_december_sales,public.ranking_december_ledger from public,anon,authenticated,service_role;
grant select,insert on public.ranking_december_policy to service_role;
grant select,insert,update(state) on public.ranking_december_sales to service_role;
grant select,insert on public.ranking_december_ledger to service_role;

-- service-role RPC only; existing real server session supplies actor, never request JSON.
-- Locks the source and the program's record to prevent review races.
create function public.ranking_december_submit(p_actor uuid,p_result uuid) returns text
language plpgsql security invoker set search_path='' as $$
declare r public.resultados%rowtype; sale public.ranking_december_sales%rowtype;
candidate_digest text; candidate_minor bigint;
begin
  if not exists(select 1 from public.perfiles p join public.accesos_resultados a on a.usuaria_id=p.id where p.id=p_actor and p.estado='activa' and p.rol<>'admin' and (p.tipo_usuario='socia' or p.rol in ('afiliada','afiliada_lanzamiento')) and a.habilitada) then return 'denied'; end if;
  select * into sale from public.ranking_december_sales where id=p_result;
  if found then return case when sale.owner_id=p_actor then sale.state else 'denied' end; end if;
  if not exists(select 1 from public.ranking_december_policy where id='2026-12') then return 'not_configured'; end if;
  select * into r from public.resultados where id=p_result and alumna_id=p_actor for update;
  if not found then return 'invalid'; end if;
  if now() < '2026-12-01T00:00:00-03:00'::timestamptz or now()>='2027-01-01T00:00:00-03:00'::timestamptz
   or r.created_at is null or r.created_at < '2026-12-01T00:00:00-03:00'::timestamptz or r.created_at >= '2027-01-01T00:00:00-03:00'::timestamptz
   or r.mes is distinct from 'Diciembre 2026' or r.estado is distinct from 'aprobado'
   or r.monto is null or r.monto<=0 or r.monto>1000000000 or r.monto*100<>round(r.monto*100)
   or r.archivo_url is null or r.archivo_url !~ ('^'||p_actor::text||'/'||p_result::text||'/[a-f0-9]{64}\.(png|jpg|webp)$') then return 'invalid'; end if;
  if not exists(select 1 from storage.objects where bucket_id='resultados' and name=r.archivo_url) then return 'invalid'; end if;
  candidate_digest := split_part(split_part(r.archivo_url,'/',3),'.',1);
  candidate_minor := round(r.monto*100)::bigint;
  insert into public.ranking_december_sales(id,owner_id,receipt_digest,net_minor) values(p_result,p_actor,candidate_digest,candidate_minor) on conflict do nothing;
  select * into sale from public.ranking_december_sales where id=p_result;
  return case when not found then 'duplicate' when sale.owner_id<>p_actor then 'denied' else sale.state end;
end;
$$;
revoke all on function public.ranking_december_submit(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ranking_december_submit(uuid,uuid) to service_role;
create function public.ranking_december_review(p_actor uuid,p_result uuid,p_action text) returns text
language plpgsql security invoker set search_path='' as $$
declare sale public.ranking_december_sales%rowtype; r public.resultados%rowtype; rate integer; points bigint;
begin
  if not exists(select 1 from public.perfiles where id=p_actor and rol='admin' and estado='activa') then return 'denied'; end if;
  if p_action not in ('approved','rejected','reversed') then return 'invalid'; end if;
  select * into sale from public.ranking_december_sales where id=p_result for update;
  if not found then return 'invalid'; end if;
  if sale.state=p_action then return sale.state; end if;
  if p_action='reversed' then
    if sale.state<>'approved' then return 'conflict'; end if;
    select -delta_hundredths into points from public.ranking_december_ledger where sale_id=p_result and action='approved';
    if not found then return 'conflict'; end if;
  else
    if sale.state<>'pending' then return 'conflict'; end if;
    points:=0;
    if p_action='approved' then
      if not exists(select 1 from public.perfiles p join public.accesos_resultados a on a.usuaria_id=p.id where p.id=sale.owner_id and p.estado='activa' and p.rol<>'admin' and (p.tipo_usuario='socia' or p.rol in ('afiliada','afiliada_lanzamiento')) and a.habilitada) then return 'denied'; end if;
      select * into r from public.resultados where id=p_result and alumna_id=sale.owner_id for update;
      if not found or r.estado is distinct from 'aprobado' or r.monto is null or round(r.monto*100)::bigint<>sale.net_minor or r.mes is distinct from 'Diciembre 2026'
      or r.archivo_url is null or r.archivo_url !~ ('^'||sale.owner_id::text||'/'||p_result::text||'/'||sale.receipt_digest||'\.(png|jpg|webp)$') then return 'conflict'; end if;
      if not exists(select 1 from storage.objects where bucket_id='resultados' and name=r.archivo_url) then return 'conflict'; end if;
      select points_per_usd_hundredths into rate from public.ranking_december_policy where id='2026-12';
      if not found then return 'not_configured'; end if;
      points := sale.net_minor*rate/100;
    end if;
  end if;
  insert into public.ranking_december_ledger(sale_id,action,actor_id,delta_hundredths) values(p_result,p_action,p_actor,points);
  update public.ranking_december_sales set state=p_action where id=p_result;
  return p_action;
end;
$$;
revoke all on function public.ranking_december_review(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ranking_december_review(uuid,uuid,text) to service_role;
-- Complete aggregation (no page-size truncation), only for server projection.
create function public.ranking_december_totals() returns table(owner_id uuid,points text)
language sql stable security invoker set search_path='' as $$
select s.owner_id,coalesce(sum(l.delta_hundredths),0)::text
from public.ranking_december_sales s join public.ranking_december_ledger l on l.sale_id=s.id
group by s.owner_id;
$$;
revoke all on function public.ranking_december_totals() from public,anon,authenticated;
grant execute on function public.ranking_december_totals() to service_role;
create function public.ranking_december_configure(p_actor uuid,p_rate integer) returns text
language plpgsql security invoker set search_path='' as $$
declare saved integer;
begin
  if not exists(select 1 from public.perfiles where id=p_actor and rol='admin' and estado='activa') then return 'denied'; end if;
  if p_rate<1 or p_rate>10000 or p_rate is null then return 'invalid'; end if;
  insert into public.ranking_december_policy(id,points_per_usd_hundredths,created_by) values('2026-12',p_rate,p_actor) on conflict do nothing;
  select points_per_usd_hundredths into saved from public.ranking_december_policy where id='2026-12';
  return case when saved=p_rate then 'configured' else 'conflict' end;
end;
$$;
revoke all on function public.ranking_december_configure(uuid,integer) from public,anon,authenticated;
grant execute on function public.ranking_december_configure(uuid,integer) to service_role;
