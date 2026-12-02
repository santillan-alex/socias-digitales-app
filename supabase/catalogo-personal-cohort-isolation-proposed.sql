-- PROPOSED ONLY. Requires the existing live alias/showcase/native-link schema.
-- Before execution, pause positive commercial writers, drain old requests, then hold these
-- locks for the preflight+replacement transaction. Never clear persisted consents or links.
set local lock_timeout='2s';
set local statement_timeout='30s';
lock table public.perfiles, public.accesos_afiliadas, public.reto_diciembre_membresias,
 public.catalogo_personal_aliases, public.whop_personal_native_links in share row exclusive mode;
do $preflight$
begin
 if exists(
  select 1 from public.perfiles p
  where p.estado='activa' and p.rol<>'admin' and p.socias_farmaci_habilitada is true
   and p.tipo_usuario is distinct from 'socia'
   and not(p.desafio_socias_habilitada is true and p.desafio_socias_estado is not distinct from 'habilitada')
   and not exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p.id and a.habilitada is true)
   and not exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p.id and r.estado='aprobada')
   and (exists(select 1 from public.catalogo_personal_aliases a where a.owner_id=p.id)
    or exists(select 1 from public.whop_personal_native_links l where l.owner_id=p.id and l.state<>'retirada'))
 ) then raise exception 'Commercial segregation preflight changed; stop and review existing authorizations'; end if;
end $preflight$;
CREATE OR REPLACE FUNCTION public.guardar_alias_catalogo_personal(p_actor uuid, p_alias text, p_consentimiento boolean, p_esperado integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare actual record; elegible boolean;
begin
 if p_actor is null or p_consentimiento is null or p_alias is null or length(p_alias) not between 3 and 32 or p_alias!~'^[a-z]+(-[a-z]+)*$'
 or (p_esperado is not null and p_esperado not between 1 and 999999999)
 or p_alias in ('admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www') then return 'no_disponible';end if;
 select exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin' and p.id<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
 and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada')
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada is true)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) into elegible;
 select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor;
 if not found then
  if not elegible then return 'sin_acceso';end if;
  if p_esperado is not null then return 'conflicto';end if;
  insert into public.catalogo_personal_aliases(slug,owner_id,consentimiento_publico) values(p_alias,p_actor,p_consentimiento) on conflict do nothing;
  select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor;
  if not found then return 'no_disponible';end if;
  if actual.slug=p_alias and actual.consentimiento_publico=p_consentimiento and actual.revision=1 then return 'guardado';end if;
  return 'conflicto';
 end if;
 if actual.slug<>p_alias then return 'conflicto';end if;
 if p_consentimiento and not elegible then return 'sin_acceso';end if;
 if p_esperado is null or actual.revision<>p_esperado then return 'conflicto';end if;
 if actual.consentimiento_publico=p_consentimiento then return 'guardado';end if;
 if actual.revision>=999999999 then return 'conflicto';end if;
 update public.catalogo_personal_aliases set consentimiento_publico=p_consentimiento,revision=revision+1 where owner_id=p_actor and slug=p_alias and revision=p_esperado;
 if found then return 'guardado';end if;
 return 'conflicto';
end $function$;

CREATE OR REPLACE FUNCTION public.guardar_muestra_catalogo_personal(p_actor uuid, p_publica boolean, p_revision integer, p_consent_version integer)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if p_actor is null or p_publica is null or p_revision is null or p_revision not between 1 and 999999998 or p_consent_version is distinct from 3 then return 'conflicto';end if;
 if p_publica and not exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin'
 and p.id<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
 and exists(select 1 from public.bienvenida_perfiles b where b.usuaria_id=p_actor and b.completado_at is not null)
 and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada')
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) then return 'sin_acceso';end if;
 update public.catalogo_personal_aliases set muestra_publica=p_publica,version_consentimiento_muestra=3,revision_muestra=revision_muestra+1
 where owner_id=p_actor and revision_muestra=p_revision and muestra_publica is distinct from p_publica;
 if found then return 'guardado';end if;
 return 'conflicto';
end $function$;
