-- PROPOSED ONLY. Review against the existing project; do not apply automatically.
-- Same database. No imports from perfiles/bienvenida_perfiles and no completion backfill.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_encuesta_versiones(
 id uuid primary key default gen_random_uuid(),
 edicion text not null check(edicion='reto-diciembre-2026'),
 version integer not null check(version between 1 and 999999999),
 revision integer not null default 1 check(revision between 1 and 999999999),
 estado text not null check(estado in ('borrador','publicada')),
 activa boolean not null default false,
 definicion jsonb not null check(jsonb_typeof(definicion)='object' and octet_length(definicion::text)<=64000),
 creada_at timestamptz not null default now(),
 publicada_at timestamptz,
 unique(edicion,version),unique(id,version),
 check(not activa or estado='publicada'),check((estado='publicada')=(publicada_at is not null))
);
create unique index reto_encuesta_una_activa on public.reto_encuesta_versiones(edicion) where activa;
alter table public.reto_encuesta_versiones enable row level security;
revoke all on public.reto_encuesta_versiones from public,anon,authenticated,service_role;
grant select on public.reto_encuesta_versiones to authenticated,service_role;
grant insert on public.reto_encuesta_versiones to service_role;
grant update(revision,estado,activa,definicion,publicada_at) on public.reto_encuesta_versiones to service_role;
create policy reto_encuesta_version_lectura on public.reto_encuesta_versiones for select to authenticated using(estado='publicada' or (select public.es_admin()));

create table public.reto_encuesta_respuestas(
 usuaria_id uuid not null references public.perfiles(id) on delete cascade,
 edicion text not null check(edicion='reto-diciembre-2026'),
 version_id uuid not null,
 version integer not null,
 revision integer not null check(revision between 1 and 999999999),
 respuestas jsonb not null check(jsonb_typeof(respuestas)='object' and octet_length(respuestas::text)<=64000),
 respondidas text[] not null check(cardinality(respondidas)<=30),
 omitidas text[] not null check(cardinality(omitidas)<=30),
 completado_at timestamptz,
 actualizado_at timestamptz not null default now(),
 primary key(usuaria_id,edicion),
 foreign key(version_id,version) references public.reto_encuesta_versiones(id,version)
);
create index reto_encuesta_respuestas_version on public.reto_encuesta_respuestas(version_id,usuaria_id);
alter table public.reto_encuesta_respuestas enable row level security;
revoke all on public.reto_encuesta_respuestas from public,anon,authenticated,service_role;
grant select on public.reto_encuesta_respuestas to authenticated,service_role;
grant insert on public.reto_encuesta_respuestas to service_role;
grant update(revision,respuestas,respondidas,omitidas,completado_at,actualizado_at) on public.reto_encuesta_respuestas to service_role;
create policy reto_encuesta_respuesta_lectura on public.reto_encuesta_respuestas for select to authenticated using(usuaria_id=(select auth.uid()) or (select public.es_admin()));

create function public.proteger_version_encuesta_reto() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.estado='publicada' and (new.estado is distinct from old.estado or new.definicion is distinct from old.definicion or new.version is distinct from old.version or new.edicion is distinct from old.edicion or new.id is distinct from old.id) then raise exception 'A published survey definition is immutable';end if;
 return new;
end $$;
revoke all on function public.proteger_version_encuesta_reto() from public,anon,authenticated,service_role;
create trigger reto_encuesta_version_inmutable before update on public.reto_encuesta_versiones for each row execute function public.proteger_version_encuesta_reto();

create function public.guardar_encuesta_reto(p_actor uuid,p_version_id uuid,p_esperado integer,p_respuestas jsonb,p_respondidas text[],p_omitidas text[],p_completa boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare actual public.reto_encuesta_respuestas%rowtype; definicion public.reto_encuesta_versiones%rowtype;
begin
 if p_actor is null or p_version_id is null or p_completa is null or (p_esperado is not null and p_esperado not between 1 and 999999998) or p_respuestas is null or jsonb_typeof(p_respuestas)<>'object' or octet_length(p_respuestas::text)>64000 or p_respondidas is null or p_omitidas is null or cardinality(p_respondidas)>30 or cardinality(p_omitidas)>30 then return 'invalido';end if;
 perform 1 from public.perfiles where id=p_actor and rol<>'admin' and estado='activa' for update;
 if not found then return 'sin_acceso';end if;
 -- The authenticated, confirmed owner explicitly starts this edition by answering.
 -- This creates only an intent, never approval or an entitlement.
 if exists(select 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado='revocada') then return 'sin_acceso';end if;
 select * into definicion from public.reto_encuesta_versiones where id=p_version_id and edicion='reto-diciembre-2026' and estado='publicada';
 if not found then return 'conflicto';end if;
 select * into actual from public.reto_encuesta_respuestas where usuaria_id=p_actor and edicion='reto-diciembre-2026' for update;
 if found then
  if p_esperado is null or actual.revision<>p_esperado or actual.version_id<>p_version_id then return 'conflicto';end if;
  update public.reto_encuesta_respuestas set revision=revision+1,respuestas=p_respuestas,respondidas=p_respondidas,omitidas=p_omitidas,completado_at=case when p_completa then coalesce(completado_at,now()) else null end,actualizado_at=now() where usuaria_id=p_actor and edicion='reto-diciembre-2026' and revision=p_esperado;
 else
  if p_esperado is not null or not definicion.activa then return 'conflicto';end if;
  insert into public.reto_diciembre_membresias(usuaria_id,estado) values(p_actor,'pendiente') on conflict(usuaria_id) do nothing;
  insert into public.reto_encuesta_respuestas(usuaria_id,edicion,version_id,version,revision,respuestas,respondidas,omitidas,completado_at)
   values(p_actor,'reto-diciembre-2026',definicion.id,definicion.version,1,p_respuestas,p_respondidas,p_omitidas,case when p_completa then now() else null end);
 end if;
 return 'guardado';
end $$;
revoke all on function public.guardar_encuesta_reto(uuid,uuid,integer,jsonb,text[],text[],boolean) from public,anon,authenticated,service_role;
grant execute on function public.guardar_encuesta_reto(uuid,uuid,integer,jsonb,text[],text[],boolean) to service_role;

create function public.crear_version_encuesta_reto(p_actor uuid,p_definicion jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare nueva uuid;
begin
 if not exists(select 1 from public.perfiles where id=p_actor and rol='admin') or p_definicion is null or jsonb_typeof(p_definicion)<>'object' or octet_length(p_definicion::text)>64000 then return null;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('reto-encuesta-diciembre-2026'));
 insert into public.reto_encuesta_versiones(edicion,version,estado,definicion) select 'reto-diciembre-2026',coalesce(max(version),0)+1,'borrador',p_definicion from public.reto_encuesta_versiones where edicion='reto-diciembre-2026' returning id into nueva;
 return nueva;
end $$;
revoke all on function public.crear_version_encuesta_reto(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.crear_version_encuesta_reto(uuid,jsonb) to service_role;

create function public.editar_version_encuesta_reto(p_actor uuid,p_id uuid,p_esperado integer,p_definicion jsonb,p_publicar boolean) returns text language plpgsql security invoker set search_path='' as $$
declare actual public.reto_encuesta_versiones%rowtype;
begin
 if not exists(select 1 from public.perfiles where id=p_actor and rol='admin') or p_publicar is null or p_esperado is null or p_esperado not between 1 and 999999998 then return 'sin_acceso';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('reto-encuesta-diciembre-2026'));
 select * into actual from public.reto_encuesta_versiones where id=p_id and edicion='reto-diciembre-2026' for update;
 if not found or actual.estado<>'borrador' or actual.revision<>p_esperado then return 'conflicto';end if;
 if p_publicar then
  update public.reto_encuesta_versiones set activa=false where edicion='reto-diciembre-2026' and activa;
  update public.reto_encuesta_versiones set activa=true,estado='publicada',publicada_at=now(),revision=revision+1 where id=p_id;
 else
  if p_definicion is null or jsonb_typeof(p_definicion)<>'object' or octet_length(p_definicion::text)>64000 then return 'invalido';end if;
  update public.reto_encuesta_versiones set definicion=p_definicion,revision=revision+1 where id=p_id;
 end if;
 return 'guardado';
end $$;
revoke all on function public.editar_version_encuesta_reto(uuid,uuid,integer,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.editar_version_encuesta_reto(uuid,uuid,integer,jsonb,boolean) to service_role;

-- Seed only the currently approved questions, with no learner answers.
insert into public.reto_encuesta_versiones(edicion,version,estado,activa,publicada_at,definicion) values('reto-diciembre-2026',1,'publicada',true,now(),$def${"titulo":"Tu bienvenida al Reto Diciembre","introduccion":"Completá estas preguntas para empezar el Reto. Nos ayudan a conocerte y acompañarte mejor. Tus respuestas pertenecen a esta edición.","preguntas":[{"id":"nombre","pregunta":"¿Cuál es tu nombre?","tipo":"texto","opcional":false},{"id":"whatsapp","pregunta":"¿Cuál es tu WhatsApp?","tipo":"telefono","opcional":false},{"id":"fecha_nacimiento","pregunta":"¿Cuándo naciste?","tipo":"fecha","opcional":true},{"id":"ocupacion","pregunta":"¿A qué te dedicás?","tipo":"opciones","opcional":false,"opciones":["Estudiante","Trabajo en relación de dependencia","Emprendedora","Profesional","Desocupada"]},{"id":"titulo_profesional","pregunta":"¿Cuál es tu título profesional?","tipo":"texto","opcional":false,"mostrarSi":{"preguntaId":"ocupacion","igual":"Profesional"}},{"id":"es_mama","pregunta":"¿Sos mamá?","tipo":"booleano","opcional":true},{"id":"ingresos_actuales","pregunta":"¿Cuáles son tus ingresos actuales?","tipo":"opciones","opcional":true,"opciones":["Sin ingresos","Menos de USD 500/mes","USD 500 - 1.000/mes","USD 1.000 - 3.000/mes","Más de USD 3.000/mes"]},{"id":"pais","pregunta":"¿En qué país vivís?","tipo":"texto","opcional":false},{"id":"provincia","pregunta":"¿En qué provincia o estado vivís?","tipo":"texto","opcional":false},{"id":"avatar_url","pregunta":"¿Sumamos tu foto?","tipo":"foto","opcional":true}]}$def$::jsonb);

-- New entry points are selected only after feature+schema rollout. Preserve all
-- legacy RPCs, so the previous deployment continues working during the build.
create function public.solicitar_reto_diciembre_con_encuesta_reto(p_usuaria_id uuid) returns text language plpgsql security invoker set search_path='' as $$
declare resultado text;
begin
 perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol<>'admin' for update;
 if not found or not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=p_usuaria_id and edicion='reto-diciembre-2026' and completado_at is not null) then return 'no_elegible';end if;
 insert into public.reto_diciembre_membresias(usuaria_id) values(p_usuaria_id) on conflict(usuaria_id) do nothing;
 select estado into resultado from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id;
 return resultado;
end $$;
revoke all on function public.solicitar_reto_diciembre_con_encuesta_reto(uuid) from public,anon,authenticated,service_role;
grant execute on function public.solicitar_reto_diciembre_con_encuesta_reto(uuid) to service_role;

create function public.revisar_reto_diciembre_con_encuesta_reto(p_usuaria_id uuid,p_estado text) returns text language plpgsql security invoker set search_path='' as $$
declare resultado text;
begin
 if p_estado not in ('aprobada','revocada') then return 'no_elegible';end if;
 if p_estado='aprobada' then
  perform 1 from public.perfiles where id=p_usuaria_id and estado='activa' and rol<>'admin' for update;
  if not found or not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=p_usuaria_id and edicion='reto-diciembre-2026' and completado_at is not null) then return 'no_elegible';end if;
  update public.reto_diciembre_membresias set estado=p_estado,revisada_at=now() where usuaria_id=p_usuaria_id and estado='pendiente';
 else update public.reto_diciembre_membresias set estado=p_estado,revisada_at=now() where usuaria_id=p_usuaria_id and estado='aprobada';end if;
 select estado into resultado from public.reto_diciembre_membresias where usuaria_id=p_usuaria_id;
 return coalesce(resultado,'no_elegible');
end $$;
revoke all on function public.revisar_reto_diciembre_con_encuesta_reto(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.revisar_reto_diciembre_con_encuesta_reto(uuid,text) to service_role;

drop policy if exists reto_diciembre_clases_lectura on public.reto_diciembre_clases;
create policy reto_diciembre_clases_lectura on public.reto_diciembre_clases for select to authenticated using((select public.es_admin()) or (activo and exists(select 1 from public.reto_diciembre_membresias m where m.usuaria_id=(select auth.uid()) and m.estado='aprobada') and exists(select 1 from public.perfiles p where p.id=(select auth.uid()) and p.estado='activa' and p.rol<>'admin') and (exists(select 1 from public.bienvenida_perfiles b where b.usuaria_id=(select auth.uid()) and b.completado_at is not null) or exists(select 1 from public.reto_encuesta_respuestas e where e.usuaria_id=(select auth.uid()) and e.edicion='reto-diciembre-2026' and e.completado_at is not null))));

create function public.guardar_muestra_catalogo_personal_con_encuesta_reto(p_actor uuid,p_publica boolean,p_revision integer,p_consent_version integer) returns text language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or p_publica is null or p_revision is null or p_revision not between 1 and 999999998 or p_consent_version is distinct from 3 then return 'conflicto';end if;
 if p_publica and not exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin'
  and (exists(select 1 from public.bienvenida_perfiles b where b.usuaria_id=p_actor and b.completado_at is not null) or (exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada') and exists(select 1 from public.reto_encuesta_respuestas e where e.usuaria_id=p_actor and e.edicion='reto-diciembre-2026' and e.completado_at is not null)))
  and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada') or p.socias_farmaci_habilitada is true or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada) or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) then return 'sin_acceso';end if;
 update public.catalogo_personal_aliases set muestra_publica=p_publica,version_consentimiento_muestra=3,revision_muestra=revision_muestra+1 where owner_id=p_actor and revision_muestra=p_revision and muestra_publica is distinct from p_publica;
 if found then return 'guardado';end if;return 'conflicto';
end $$;
revoke all on function public.guardar_muestra_catalogo_personal_con_encuesta_reto(uuid,boolean,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.guardar_muestra_catalogo_personal_con_encuesta_reto(uuid,boolean,integer,integer) to service_role;
commit;
