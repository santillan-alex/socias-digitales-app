begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.reto_diciembre_clases add column tipo text not null default 'clase' check (tipo in ('bienvenida','clase'));
-- Existing classes remain classes. Nothing is created, renamed or published.
create unique index reto_diciembre_una_bienvenida_publicada on public.reto_diciembre_clases(tipo) where tipo='bienvenida' and activo;
grant select (tipo) on public.reto_diciembre_clases to authenticated;
grant insert (tipo),update (tipo) on public.reto_diciembre_clases to service_role;

create table public.reto_diciembre_progreso (
 usuaria_id uuid not null references public.reto_diciembre_membresias(usuaria_id) on delete cascade,
 clase_id uuid not null references public.reto_diciembre_clases(id) on delete cascade,
 completada_at timestamptz not null default now(),
 primary key(usuaria_id,clase_id)
);
alter table public.reto_diciembre_progreso enable row level security;
revoke all on public.reto_diciembre_progreso from public,anon,authenticated,service_role;
grant select,insert on public.reto_diciembre_progreso to service_role;
comment on table public.reto_diciembre_progreso is 'Learning completion reported by a learner player; not proof of watch duration, sales, commissions or financial ranking points.';

create function public.registrar_progreso_reto_diciembre(p_usuaria_id uuid,p_clase_id uuid,p_tipo text,p_video_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz;
begin
 if p_tipo not in ('bienvenida','clase') or p_tipo is null then return null; end if;
 perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol<>'admin' for share;
 if not found then return null; end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id and estado='aprobada' for share;
 if not found then return null; end if;
 perform 1 from public.reto_diciembre_clases where id=p_clase_id and activo and tipo=p_tipo and video_key=p_video_key
 and video_key like 'reto-diciembre/'||p_clase_id::text||'/%' for share;
 if not found then return null; end if;
 insert into public.reto_diciembre_progreso(usuaria_id,clase_id) values(p_usuaria_id,p_clase_id) on conflict (usuaria_id,clase_id) do nothing;
 select completada_at into stamp from public.reto_diciembre_progreso where usuaria_id=p_usuaria_id and clase_id=p_clase_id;
 return jsonb_build_object('clase_id',p_clase_id,'completada_at',stamp);
end $$;
revoke all on function public.registrar_progreso_reto_diciembre(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.registrar_progreso_reto_diciembre(uuid,uuid,text,text) to service_role;
commit;
