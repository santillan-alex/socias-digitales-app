-- Pilot, not applied. Requires review against the current production schema.
begin;
create table public.reto_diciembre_membresias (
  usuaria_id uuid primary key references public.perfiles(id) on delete cascade,
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobada','revocada')),
  solicitada_at timestamptz not null default now(),
  revisada_at timestamptz
);
alter table public.reto_diciembre_membresias enable row level security;
revoke all on public.reto_diciembre_membresias from public, anon, authenticated, service_role;
grant select on public.reto_diciembre_membresias to authenticated;
grant select, insert, update on public.reto_diciembre_membresias to service_role;
create policy reto_diciembre_membresia_lectura on public.reto_diciembre_membresias
  for select to authenticated using (usuaria_id = (select auth.uid()) or (select public.es_admin()));
create index reto_diciembre_pendientes on public.reto_diciembre_membresias (estado, solicitada_at, usuaria_id);

create table public.reto_diciembre_clases (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(titulo) between 1 and 180),
  descripcion text not null default '' check (length(descripcion) <= 3000),
  orden integer not null default 0 check (orden between 0 and 9999),
  activo boolean not null default false,
  video_key text,
  check (video_key is null or video_key ~ '^reto-diciembre/[0-9a-f-]{36}/[0-9a-f-]{36}\.mp4$'),
  check (not activo or video_key is not null)
);
alter table public.reto_diciembre_clases enable row level security;
revoke all on public.reto_diciembre_clases from public, anon, authenticated, service_role;
grant select (id,titulo,descripcion,orden,activo) on public.reto_diciembre_clases to authenticated;
grant select,insert,update on public.reto_diciembre_clases to service_role;
create policy reto_diciembre_clases_lectura on public.reto_diciembre_clases
  for select to authenticated using (
    (select public.es_admin()) or (
      activo and exists (select 1 from public.reto_diciembre_membresias m where m.usuaria_id=(select auth.uid()) and m.estado='aprobada')
      and exists (select 1 from public.perfiles p where p.id=(select auth.uid()) and p.estado='activa' and p.rol <> 'admin')
      and exists (select 1 from public.bienvenida_perfiles b where b.usuaria_id=(select auth.uid()) and b.completado_at is not null)
    )
  );

create function public.solicitar_reto_diciembre(p_usuaria_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare resultado text;
begin
  perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol <> 'admin' for update;
  if not found or not exists (select 1 from public.bienvenida_perfiles where usuaria_id=p_usuaria_id and completado_at is not null) then return 'no_elegible'; end if;
  insert into public.reto_diciembre_membresias(usuaria_id) values (p_usuaria_id) on conflict (usuaria_id) do nothing;
  select estado into resultado from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id;
  return resultado;
end $$;
revoke all on function public.solicitar_reto_diciembre(uuid) from public, anon, authenticated, service_role;
grant execute on function public.solicitar_reto_diciembre(uuid) to service_role;

create function public.revisar_reto_diciembre(p_usuaria_id uuid,p_estado text)
returns text language plpgsql security invoker set search_path = '' as $$
declare resultado text;
begin
  if p_estado not in ('aprobada','revocada') then return 'no_elegible'; end if;
  if p_estado='aprobada' then
    perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol <> 'admin' for update;
    if not found or not exists (select 1 from public.bienvenida_perfiles where usuaria_id=p_usuaria_id and completado_at is not null) then return 'no_elegible'; end if;
    update public.reto_diciembre_membresias set estado=p_estado,revisada_at=now() where usuaria_id=p_usuaria_id and estado='pendiente';
  else
    update public.reto_diciembre_membresias set estado=p_estado,revisada_at=now() where usuaria_id=p_usuaria_id and estado='aprobada';
  end if;
  select estado into resultado from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id;
  return coalesce(resultado,'no_elegible');
end $$;
revoke all on function public.revisar_reto_diciembre(uuid,text) from public, anon, authenticated, service_role;
grant execute on function public.revisar_reto_diciembre(uuid,text) to service_role;
commit;
