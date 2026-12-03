-- Private, durable prize milestones. Exact same net verified revenue as ranking.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
-- Require the canonical quarantined reads; do not enable any ingestion mode.
do $$ begin
 if to_regprocedure('public.reto_whop_financial_reads_ready()') is null then raise exception 'Financial read quarantine required';end if;
end;$$;
create table public.reto_prize_milestones (
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 threshold integer not null check (threshold in (300,1000,1500)),
 earned_hundredths bigint not null check (earned_hundredths >= threshold*100),
 achieved_at timestamptz not null default statement_timestamp(),
 student_read_at timestamptz,
 admin_read_at timestamptz,
 delivered_at timestamptz,
 delivered_by uuid references public.perfiles(id) on delete set null,
 primary key(owner_id,threshold)
);
alter table public.reto_prize_milestones enable row level security;
revoke all on table public.reto_prize_milestones from public,anon,authenticated,service_role;

-- The canonical ranking excludes unrelated cohorts, tests, pending/unverified,
-- refunded and quarantined sales. Keep all arithmetic exact and enforce the
-- same nonnegative/safe-range checks as resumirNegocioReto in the app.
create function public.reto_prize_balances(p_owner uuid)
returns table(owner_id uuid,point_hundredths bigint)
language sql stable security invoker set search_path='' as $$
 with amounts as (
  select t.owner_id, t.gross_ars_minor::numeric + t.gross_usd_minor::numeric*1700 g,
         t.commission_ars_minor::numeric + t.commission_usd_minor::numeric*1700 c
  from public.reto_business_totals(p_owner) t
  where t.gross_ars_minor ~ '^(0|[1-9][0-9]{0,39})$'
    and t.gross_usd_minor ~ '^(0|[1-9][0-9]{0,39})$'
    and t.commission_ars_minor ~ '^(0|[1-9][0-9]{0,39})$'
    and t.commission_usd_minor ~ '^(0|[1-9][0-9]{0,39})$'
    and t.unknown_commissions >= 0
 )
 select a.owner_id, floor(a.g/1700)::bigint from amounts a
 where a.c between 0 and a.g and floor((a.g+850)/1700)<=9007199254740991
   and floor((a.c+850)/1700)<=9007199254740991;
$$;

-- No duplicate celebration, even after a refund and crossing again. Current
-- eligibility/status is read live; an already delivered prize stays recorded.
create function public.reconcile_reto_prizes(p_owner uuid default null)
returns integer language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
 insert into public.reto_prize_milestones(owner_id,threshold,earned_hundredths)
 select b.owner_id,v.threshold,b.point_hundredths
 from public.reto_prize_balances(p_owner) b
 cross join (values (300),(1000),(1500)) v(threshold)
 where b.point_hundredths>=v.threshold*100
 on conflict(owner_id,threshold) do nothing;
 get diagnostics inserted = row_count;
 return inserted;
end;$$;

create function public.reto_prize_read(p_owner uuid default null)
returns table(owner_id uuid,threshold integer,earned_hundredths text,current_hundredths text,achieved_at timestamptz,student_read_at timestamptz,admin_read_at timestamptz,delivered_at timestamptz)
language sql stable security definer set search_path='' as $$
 select m.owner_id,m.threshold,m.earned_hundredths::text,b.point_hundredths::text,m.achieved_at,m.student_read_at,m.admin_read_at,m.delivered_at
 from public.reto_prize_milestones m left join public.reto_prize_balances(p_owner) b on b.owner_id=m.owner_id
 where p_owner is null or m.owner_id=p_owner
 order by m.achieved_at desc,m.owner_id,m.threshold;
$$;

-- Explicit acknowledgement and delivery only. A deliver action rechecks the
-- current ranking eligibility and threshold in the update. Subsequent refunds
-- dynamically surface in review, retain audit history and do not notify twice.
create function public.reto_prize_action(p_actor uuid,p_owner uuid,p_threshold integer,p_action text)
returns text language plpgsql security definer set search_path='' as $$
declare is_admin boolean; changed integer;
begin
 if p_actor is null or p_owner is null or p_threshold is null or p_threshold not in (300,1000,1500) or p_action is null or p_action not in ('student_read','admin_read','deliver') then return 'invalid';end if;
 select exists(select 1 from public.perfiles p join auth.users u on u.id=p.id
  where p.id=p_actor and p.rol='admin' and p.estado='activa' and u.email_confirmed_at is not null
  and u.is_anonymous is not true and (u.banned_until is null or u.banned_until<=statement_timestamp())) into is_admin;
 if p_action='student_read' then
  if p_actor<>p_owner or not public.reto_business_eligible(p_actor) then return 'denied';end if;
  update public.reto_prize_milestones set student_read_at=coalesce(student_read_at,statement_timestamp())
    where owner_id=p_owner and threshold=p_threshold;
 elsif not is_admin then return 'denied';
 elsif p_action='admin_read' then
  update public.reto_prize_milestones set admin_read_at=coalesce(admin_read_at,statement_timestamp())
   where owner_id=p_owner and threshold=p_threshold;
 else
  update public.reto_prize_milestones m set delivered_at=statement_timestamp(),delivered_by=p_actor,admin_read_at=coalesce(m.admin_read_at,statement_timestamp())
   where m.owner_id=p_owner and m.threshold=p_threshold and m.delivered_at is null
     and exists(select 1 from public.reto_prize_balances(p_owner) b where b.owner_id=m.owner_id and b.point_hundredths>=m.threshold*100);
 end if;
 get diagnostics changed = row_count;
 if changed=1 then return 'ok';end if;
 if p_action='deliver' and exists(select 1 from public.reto_prize_milestones m where m.owner_id=p_owner and m.threshold=p_threshold and m.delivered_at is not null) then return 'ok';end if;
 return 'not_available';
end;$$;
revoke all on function public.reto_prize_balances(uuid),public.reconcile_reto_prizes(uuid),public.reto_prize_read(uuid),public.reto_prize_action(uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.reconcile_reto_prizes(uuid),public.reto_prize_read(uuid),public.reto_prize_action(uuid,uuid,integer,text) to service_role;
do $verify$
declare fn regprocedure;
begin
 foreach fn in array array['public.reconcile_reto_prizes(uuid)'::regprocedure,'public.reto_prize_read(uuid)'::regprocedure,'public.reto_prize_action(uuid,uuid,integer,text)'::regprocedure] loop
  if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') or not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'Unexpected prize ACL';end if;
 end loop;
 if exists(select 1 from pg_roles r cross join (values('SELECT'),('INSERT'),('UPDATE'),('DELETE')) as p(priv)
   where r.rolname in ('anon','authenticated','service_role') and has_table_privilege(r.rolname,'public.reto_prize_milestones',p.priv))
 then raise exception 'Prize records must remain private';end if;
end;$verify$;
commit;
