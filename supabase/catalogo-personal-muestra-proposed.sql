-- DRAFT ONLY; after catalogo-personal-proposed.sql. No live migration.
alter table public.catalogo_personal_aliases
 add column muestra_publica boolean not null default false,
 add column revision_muestra integer not null default 1 check(revision_muestra between 1 and 999999999),
 add column version_consentimiento_muestra integer,
 add constraint muestra_consentimiento_version check(not muestra_publica or version_consentimiento_muestra is not distinct from 3);
grant update(muestra_publica,revision_muestra,version_consentimiento_muestra) on public.catalogo_personal_aliases to service_role;
create function public.guardar_muestra_catalogo_personal(p_actor uuid,p_publica boolean,p_revision integer,p_consent_version integer)
returns text language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or p_publica is null or p_revision is null or p_revision not between 1 and 999999998 or p_consent_version is distinct from 3 then return 'conflicto';end if;
 if p_publica and not exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin'
 and p.id<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
 and exists(select 1 from public.bienvenida_perfiles b where b.usuaria_id=p_actor and b.completado_at is not null)
 and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada') or p.socias_farmaci_habilitada is true
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) then return 'sin_acceso';end if;
 update public.catalogo_personal_aliases set muestra_publica=p_publica,version_consentimiento_muestra=3,revision_muestra=revision_muestra+1
 where owner_id=p_actor and revision_muestra=p_revision and muestra_publica is distinct from p_publica;
 if found then return 'guardado';end if;
 return 'conflicto';
end $$;
revoke all on function public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer) to service_role;
