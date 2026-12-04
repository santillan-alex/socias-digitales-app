-- One private support conversation per Reto Diciembre participant. No broadcast,
-- email, push, public community, affiliation, sales or financial changes.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table if not exists public.reto_soporte_conversaciones(
 id uuid primary key default gen_random_uuid(),
 usuaria_id uuid not null references public.perfiles(id) on delete cascade,
 edicion text not null default 'reto-diciembre-2026' check(edicion='reto-diciembre-2026'),
 estado text not null default 'pendiente' check(estado in('pendiente','respondida','resuelta')),
 revision integer not null default 0 check(revision between 0 and 999999999),
 ultimo_seq integer not null default 0 check(ultimo_seq between 0 and 999999999),
 leido_alumna integer not null default 0 check(leido_alumna between 0 and ultimo_seq),
 leido_equipo integer not null default 0 check(leido_equipo between 0 and ultimo_seq),
 actualizado_at timestamptz not null default statement_timestamp(),
 unique(usuaria_id,edicion)
);
create table if not exists public.reto_soporte_mensajes(
 conversacion_id uuid not null references public.reto_soporte_conversaciones(id) on delete cascade,
 seq integer not null check(seq between 1 and 999999999),
 autor text not null check(autor in('alumna','equipo')),
 actor_id uuid not null,
 request_id uuid not null check(request_id<>'00000000-0000-0000-0000-000000000000'::uuid),
 texto text not null check(char_length(texto) between 1 and 2000 and texto!~'^[[:space:]]|[[:space:]]$' and regexp_replace(texto,E'[\\n\\t]','','g')!~'[[:cntrl:]]'),
 creado_at timestamptz not null default statement_timestamp(),
 primary key(conversacion_id,seq),unique(actor_id,request_id)
);
create index if not exists reto_soporte_conversacion_orden on public.reto_soporte_conversaciones(actualizado_at desc,id);
create index if not exists reto_soporte_mensaje_tasas on public.reto_soporte_mensajes(conversacion_id,autor,creado_at desc);
alter table public.reto_soporte_conversaciones enable row level security;
alter table public.reto_soporte_mensajes enable row level security;
revoke all on public.reto_soporte_conversaciones,public.reto_soporte_mensajes from public,anon,authenticated,service_role;

-- No policy opens these tables to any client, including a service-role table
-- query. Only the audited RPCs below can return narrowly projected messages.
-- Locks on actual membership/profile/session serialize a send with revocation.
create or replace function public.reto_soporte_perfil_activo(p_actor uuid,p_rol text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_rol is null or p_rol not in('alumna','admin') then return false;end if;
 perform 1 from public.perfiles p where p.id=p_actor and p.rol=p_rol and p.estado='activa' for share;
 if not found then return false;end if;
 perform 1 from auth.users u where u.id=p_actor and u.email is not null and u.email_confirmed_at is not null
  and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=statement_timestamp()) for share;
 return found;
end $$;
create or replace function public.reto_soporte_inscripta(p_owner uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not public.reto_soporte_perfil_activo(p_owner,'alumna') then return false;end if;
 perform 1 from public.reto_diciembre_membresias m where m.usuaria_id=p_owner and m.estado in ('pendiente','aprobada') for share;
 if not found then return false;end if;
 perform 1 from public.reto_encuesta_respuestas e join public.reto_encuesta_versiones v
  on v.id=e.version_id and v.version=e.version and v.edicion=e.edicion and v.estado='publicada'
  where e.usuaria_id=p_owner and e.edicion='reto-diciembre-2026' and e.completado_at is not null and e.completado_at<=statement_timestamp() for share of e,v;
 return found;
end $$;
create or replace function public.reto_soporte_actor(p_actor uuid,p_session uuid,p_rol text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_rol='alumna' then if not public.reto_soporte_inscripta(p_actor) then return false;end if;
 elsif p_rol='admin' then if not public.reto_soporte_perfil_activo(p_actor,'admin') then return false;end if;
 else return false;end if;
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor and (s.not_after is null or s.not_after>statement_timestamp()) for share;
 return found;
end $$;
create or replace function public.reto_soporte_resumen(p_id uuid,p_rol text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',c.id,'estado',c.estado,'revision',c.revision,'actualizadoAt',c.actualizado_at,
  'ultimoSeq',c.ultimo_seq,'sinLeer',(select count(*) from public.reto_soporte_mensajes m where m.conversacion_id=c.id and
    (p_rol='alumna' and m.autor='equipo' and m.seq>c.leido_alumna or p_rol='admin' and m.autor='alumna' and m.seq>c.leido_equipo)))
  ||case when p_rol='admin' then jsonb_build_object('nombre',case when char_length(trim(p.nombre)) between 1 and 120 and trim(p.nombre)!~'[[:cntrl:]]' then trim(p.nombre) else 'Alumna' end) else '{}'::jsonb end
 from public.reto_soporte_conversaciones c left join public.perfiles p on p.id=c.usuaria_id
 where c.id=p_id and c.edicion='reto-diciembre-2026' and p_rol in('admin','alumna')
$$;
create or replace function public.reto_soporte_detalle(p_id uuid,p_rol text,p_antes integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with ultimos as(
  select m.seq,m.autor,m.texto,m.creado_at from public.reto_soporte_mensajes m
  where m.conversacion_id=p_id and (p_antes is null or m.seq<p_antes) order by m.seq desc limit 51
 ), pagina as(select * from ultimos order by seq desc limit 50)
 select public.reto_soporte_resumen(p_id,p_rol)||jsonb_build_object('mensajes',coalesce((select jsonb_agg(jsonb_build_object('seq',seq,'autor',autor,'texto',texto,'creadoAt',creado_at) order by seq) from pagina),'[]'::jsonb),'hayMasAntiguos',(select count(*)>50 from ultimos));
$$;

create or replace function public.leer_reto_soporte_propio(p_actor uuid,p_session uuid,p_antes integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 if not public.reto_soporte_actor(p_actor,p_session,'alumna') then return jsonb_build_object('status','denied');end if;
 if p_antes is not null and p_antes not between 1 and 999999999 then return jsonb_build_object('status','invalid');end if;
 select c.id into cid from public.reto_soporte_conversaciones c where c.usuaria_id=p_actor and c.edicion='reto-diciembre-2026';
 return jsonb_build_object('status','ok','conversacion',case when cid is null then null else public.reto_soporte_detalle(cid,'alumna',p_antes) end);
end $$;

create or replace function public.leer_reto_soporte_admin(p_actor uuid,p_session uuid,p_id uuid default null,p_pagina integer default 1,p_antes integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare detalle jsonb; total bigint; pendientes bigint; sin_leer bigint; lista jsonb;
begin
 if not public.reto_soporte_actor(p_actor,p_session,'admin') then return jsonb_build_object('status','denied');end if;
 if p_id is not null then
  if p_pagina is distinct from 1 or p_antes is not null and p_antes not between 1 and 999999999 then return jsonb_build_object('status','invalid');end if;
  detalle:=public.reto_soporte_detalle(p_id,'admin',p_antes);
  return case when detalle is null then jsonb_build_object('status','not_found') else jsonb_build_object('status','ok','conversacion',detalle) end;
 end if;
 if p_pagina is null or p_pagina not between 1 and 10000 or p_antes is not null then return jsonb_build_object('status','invalid');end if;
 with filas as(
  select c.id,c.actualizado_at,c.estado,exists(select 1 from public.reto_soporte_mensajes m where m.conversacion_id=c.id and m.autor='alumna' and m.seq>c.leido_equipo) as pendiente_lectura
  from public.reto_soporte_conversaciones c where c.edicion='reto-diciembre-2026')
 select count(*),count(*) filter(where estado='pendiente'),count(*) filter(where pendiente_lectura),
  coalesce((select jsonb_agg(public.reto_soporte_resumen(z.id,'admin') order by (z.estado='pendiente') desc,z.pendiente_lectura desc,z.actualizado_at desc,z.id)
    from(select id,estado,pendiente_lectura,actualizado_at from filas order by (estado='pendiente') desc,pendiente_lectura desc,actualizado_at desc,id limit 50 offset (p_pagina-1)*50)z),'[]'::jsonb)
 into total,pendientes,sin_leer,lista from filas;
 return jsonb_build_object('status','ok','conversaciones',lista,'total',total,'pendientes',pendientes,'sinLeer',sin_leer,'pagina',p_pagina,'tamano',50);
end $$;

create or replace function public.guardar_reto_soporte(p_actor uuid,p_session uuid,p_rol text,p_accion text,p_id uuid default null,p_expected integer default null,p_request uuid default null,p_text text default null,p_hasta integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.reto_soporte_conversaciones%rowtype; anterior public.reto_soporte_mensajes%rowtype; autor_mensaje text; minuto bigint; dia bigint;
begin
 if not public.reto_soporte_actor(p_actor,p_session,p_rol) then return jsonb_build_object('status','denied');end if;
 if p_accion is null or p_accion not in('mensaje','leer','resolver') or (p_rol='alumna' and (p_id is not null or p_expected is not null or p_accion='resolver')) or (p_rol='admin' and p_id is null) then return jsonb_build_object('status','invalid');end if;
 if p_accion='mensaje' then
  if p_request is null or p_request='00000000-0000-0000-0000-000000000000'::uuid or p_text is null or char_length(p_text) not between 1 and 2000 or p_text~'^[[:space:]]|[[:space:]]$' or p_text<>btrim(p_text) or regexp_replace(p_text,E'[\\n\\t]','','g')~'[[:cntrl:]]' or p_hasta is not null
   or (p_rol='admin' and (p_expected is null or p_expected not between 1 and 999999999)) then return jsonb_build_object('status','invalid');end if;
 elsif p_accion='leer' then
  if p_request is not null or p_text is not null or p_expected is not null or p_hasta is null or p_hasta not between 1 and 999999999 then return jsonb_build_object('status','invalid');end if;
 elsif p_accion='resolver' and (p_expected is null or p_expected not between 1 and 999999999 or p_request is not null or p_text is not null or p_hasta is not null) then return jsonb_build_object('status','invalid');
 end if;
 if p_rol='alumna' then
  if p_accion='mensaje' then insert into public.reto_soporte_conversaciones(usuaria_id) values(p_actor) on conflict(usuaria_id,edicion) do nothing;end if;
  select * into c from public.reto_soporte_conversaciones where usuaria_id=p_actor and edicion='reto-diciembre-2026' for update;
 else
  select * into c from public.reto_soporte_conversaciones where id=p_id and edicion='reto-diciembre-2026' for update;
 end if;
 if c.id is null then return jsonb_build_object('status','not_found');end if;
 if p_accion='leer' then
  if p_hasta>c.ultimo_seq then return jsonb_build_object('status','conflict');end if;
  if p_rol='alumna' then update public.reto_soporte_conversaciones set leido_alumna=greatest(leido_alumna,p_hasta) where id=c.id;
  else update public.reto_soporte_conversaciones set leido_equipo=greatest(leido_equipo,p_hasta) where id=c.id;end if;
  return jsonb_build_object('status','ok');
 end if;
 if p_accion='resolver' then
  if c.revision is distinct from p_expected then return jsonb_build_object('status','conflict');end if;
  if c.estado='resuelta' then return jsonb_build_object('status','ok');end if;
  if c.revision>=999999999 then return jsonb_build_object('status','conflict');end if;
  update public.reto_soporte_conversaciones set estado='resuelta',revision=revision+1,actualizado_at=statement_timestamp() where id=c.id;
  return jsonb_build_object('status','ok');
 end if;
 autor_mensaje:=case when p_rol='alumna' then 'alumna' else 'equipo' end;
 select * into anterior from public.reto_soporte_mensajes where actor_id=p_actor and request_id=p_request;
 if anterior.conversacion_id is not null then
  return jsonb_build_object('status',case when anterior.conversacion_id=c.id and anterior.autor=autor_mensaje and anterior.texto=p_text then 'ok' else 'conflict' end);
 end if;
 if p_rol='admin' then
  if c.revision is distinct from p_expected then return jsonb_build_object('status','conflict');end if;
  if not public.reto_soporte_inscripta(c.usuaria_id) then return jsonb_build_object('status','denied');end if;
 end if;
 if c.revision>=999999999 or c.ultimo_seq>=999999999 then return jsonb_build_object('status','conflict');end if;
 select count(*) filter(where creado_at>statement_timestamp()-interval '1 minute'),count(*) into minuto,dia
 from public.reto_soporte_mensajes where conversacion_id=c.id and autor=autor_mensaje and creado_at>statement_timestamp()-interval '1 day';
 if minuto>=(case when p_rol='alumna' then 5 else 15 end) or dia>=(case when p_rol='alumna' then 30 else 100 end) then return jsonb_build_object('status','rate');end if;
 insert into public.reto_soporte_mensajes(conversacion_id,seq,autor,actor_id,request_id,texto) values(c.id,c.ultimo_seq+1,autor_mensaje,p_actor,p_request,p_text);
 update public.reto_soporte_conversaciones set estado=case when p_rol='alumna' then 'pendiente' else 'respondida' end,revision=revision+1,ultimo_seq=ultimo_seq+1,actualizado_at=statement_timestamp() where id=c.id;
 return jsonb_build_object('status','ok');
exception when unique_violation then return jsonb_build_object('status','conflict');
end $$;

revoke all on function public.reto_soporte_perfil_activo(uuid,text),public.reto_soporte_inscripta(uuid),public.reto_soporte_actor(uuid,uuid,text),public.reto_soporte_resumen(uuid,text),public.reto_soporte_detalle(uuid,text,integer),public.leer_reto_soporte_propio(uuid,uuid,integer),public.leer_reto_soporte_admin(uuid,uuid,uuid,integer,integer),public.guardar_reto_soporte(uuid,uuid,text,text,uuid,integer,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_soporte_propio(uuid,uuid,integer),public.leer_reto_soporte_admin(uuid,uuid,uuid,integer,integer),public.guardar_reto_soporte(uuid,uuid,text,text,uuid,integer,uuid,text,integer) to service_role;
comment on table public.reto_soporte_conversaciones is 'Private one-to-one support; only actual enrolled Reto Diciembre owner and active confirmed staff through service-only RPCs. No public feed or notification broadcast.';
comment on table public.reto_soporte_mensajes is 'Append-only private plain text. Sender and recipient resolved atomically by the server; no uploads or external delivery.';
commit;
