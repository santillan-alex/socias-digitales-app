-- Additive only. No legacy RPC, access, profile, survey or published class changes.
-- Server callers additionally require the exact rollout scope and own confirmed
-- session. These entry points prepare consent, never approve a cohort or sale.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create function public.guardar_alias_catalogo_personal_reto_inscripta(p_actor uuid,p_alias text,p_consentimiento boolean,p_esperado integer)
returns text language plpgsql security invoker set search_path='' as $$
declare actual record;
begin
 if p_actor is null or p_consentimiento is distinct from false or p_alias is null or length(p_alias) not between 3 and 32 or p_alias!~'^[a-z]+(-[a-z]+)*$' or (p_esperado is not null and p_esperado not between 1 and 999999999)
 or p_alias in ('admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www') then return 'no_disponible';end if;
 perform 1 from public.perfiles where id=p_actor and estado='activa' and rol<>'admin' for update;
 if not found then return 'sin_acceso';end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado in ('pendiente','aprobada') for share;
 if not found or not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=p_actor and edicion='reto-diciembre-2026' and completado_at is not null) then return 'sin_acceso';end if;
 select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor for update;
 if not found then
  if p_esperado is not null then return 'conflicto';end if;
  insert into public.catalogo_personal_aliases(slug,owner_id,consentimiento_publico) values(p_alias,p_actor,false) on conflict do nothing;
  select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor;
  if not found then return 'no_disponible';end if;
  if actual.slug=p_alias and actual.consentimiento_publico=false and actual.revision=1 then return 'guardado';end if;
  return 'conflicto';
 end if;
 if actual.slug<>p_alias or p_esperado is null or actual.revision<>p_esperado then return 'conflicto';end if;
 if actual.consentimiento_publico=false then return 'guardado';end if;
 if actual.revision>=999999999 then return 'conflicto';end if;
 update public.catalogo_personal_aliases set consentimiento_publico=false,revision=revision+1 where owner_id=p_actor and revision=p_esperado;
 if found then return 'guardado';end if;return 'conflicto';
end $$;
revoke all on function public.guardar_alias_catalogo_personal_reto_inscripta(uuid,text,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.guardar_alias_catalogo_personal_reto_inscripta(uuid,text,boolean,integer) to service_role;

create function public.guardar_muestra_catalogo_personal_reto_inscripta(p_actor uuid,p_publica boolean,p_revision integer,p_consent_version integer)
returns text language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or p_publica is null or p_revision is null or p_revision not between 1 and 999999998 or p_consent_version is distinct from 3 then return 'conflicto';end if;
 perform 1 from public.perfiles where id=p_actor and estado='activa' and rol<>'admin' for update;
 if not found then return 'sin_acceso';end if;
 if p_publica then
  perform 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado in ('pendiente','aprobada') for share;
  if not found or not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=p_actor and edicion='reto-diciembre-2026' and completado_at is not null) then return 'sin_acceso';end if;
 end if;
 update public.catalogo_personal_aliases set muestra_publica=p_publica,version_consentimiento_muestra=3,revision_muestra=revision_muestra+1
 where owner_id=p_actor and revision_muestra=p_revision and muestra_publica is distinct from p_publica;
 if found then return 'guardado';end if;return 'conflicto';
end $$;
revoke all on function public.guardar_muestra_catalogo_personal_reto_inscripta(uuid,boolean,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.guardar_muestra_catalogo_personal_reto_inscripta(uuid,boolean,integer,integer) to service_role;

create function public.registrar_progreso_reto_diciembre_inscripta(p_usuaria_id uuid,p_clase_id uuid,p_tipo text,p_video_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz; membership text;
begin
 if p_tipo is null or p_tipo not in ('bienvenida','clase') then return null;end if;
 perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol<>'admin' for share;
 if not found then return null;end if;
 select estado into membership from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id for share;
 if membership is null or membership not in ('pendiente','aprobada') then return null;end if;
 if membership='pendiente' and (p_tipo<>'bienvenida' or not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=p_usuaria_id and edicion='reto-diciembre-2026' and completado_at is not null)) then return null;end if;
 perform 1 from public.reto_diciembre_clases where id=p_clase_id and activo and tipo=p_tipo and video_key=p_video_key and video_key like 'reto-diciembre/'||p_clase_id::text||'/%' for share;
 if not found then return null;end if;
 insert into public.reto_diciembre_progreso(usuaria_id,clase_id) values(p_usuaria_id,p_clase_id) on conflict(usuaria_id,clase_id) do nothing;
 select completada_at into stamp from public.reto_diciembre_progreso where usuaria_id=p_usuaria_id and clase_id=p_clase_id;
 return jsonb_build_object('clase_id',p_clase_id,'completada_at',stamp);
end $$;
revoke all on function public.registrar_progreso_reto_diciembre_inscripta(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.registrar_progreso_reto_diciembre_inscripta(uuid,uuid,text,text) to service_role;
commit;
