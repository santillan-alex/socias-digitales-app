-- Additive, service-only matrix. No seed, existing roles/tables untouched.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
create table public.module_access_settings (
  id smallint primary key check (id=1),
  version integer not null check (version between 1 and 999999999),
  calendar_academy boolean not null default true,
  calendar_desafio boolean not null default true,
  calendar_farmasi boolean not null default true,
  calendar_reto_diciembre boolean not null default false,
  calendar_gratuito boolean not null default false,
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);
alter table public.module_access_settings enable row level security;
revoke all on public.module_access_settings from public,anon,authenticated,service_role;
grant select,insert on public.module_access_settings to service_role;
grant update(version,calendar_academy,calendar_desafio,calendar_farmasi,calendar_reto_diciembre,calendar_gratuito,updated_by,updated_at) on public.module_access_settings to service_role;
create function public.guardar_acceso_modulo_calendario(p_actor uuid,p_version integer,p_audiencia text,p_habilitado boolean)
returns text language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.perfiles p where p.id=p_actor and p.rol='admin' and p.estado='activa') then return 'denied'; end if;
  if p_version is null or p_version<0 or p_version>=999999999 or p_habilitado is null or p_audiencia is null or p_audiencia not in ('academy','desafio','farmasi','reto_diciembre','gratuito') then return 'invalid'; end if;
  if p_version=0 then
    insert into public.module_access_settings(id,version,calendar_academy,calendar_desafio,calendar_farmasi,calendar_reto_diciembre,calendar_gratuito,updated_by)
    values(1,1,case when p_audiencia='academy' then p_habilitado else true end,case when p_audiencia='desafio' then p_habilitado else true end,case when p_audiencia='farmasi' then p_habilitado else true end,case when p_audiencia='reto_diciembre' then p_habilitado else false end,case when p_audiencia='gratuito' then p_habilitado else false end,p_actor)
    on conflict(id) do nothing;
  else
    update public.module_access_settings set version=version+1,
      calendar_academy=case when p_audiencia='academy' then p_habilitado else calendar_academy end,
      calendar_desafio=case when p_audiencia='desafio' then p_habilitado else calendar_desafio end,
      calendar_farmasi=case when p_audiencia='farmasi' then p_habilitado else calendar_farmasi end,
      calendar_reto_diciembre=case when p_audiencia='reto_diciembre' then p_habilitado else calendar_reto_diciembre end,
      calendar_gratuito=case when p_audiencia='gratuito' then p_habilitado else calendar_gratuito end,
      updated_by=p_actor,updated_at=now()
      where id=1 and version=p_version;
  end if;
  if found then return 'saved';end if;
  return 'conflict';
end $$;
revoke all on function public.guardar_acceso_modulo_calendario(uuid,integer,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.guardar_acceso_modulo_calendario(uuid,integer,text,boolean) to service_role;
