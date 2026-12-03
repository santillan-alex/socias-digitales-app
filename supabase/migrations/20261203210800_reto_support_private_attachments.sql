-- Private normalized images in the existing one-to-one Reto support threads.
-- One image per message, atomic with the existing rate-limited message CAS.
-- No change to old messages, notification counting, or commercial data.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('reto-soporte-adjuntos','reto-soporte-adjuntos',false,3145728,array['image/webp'])
on conflict(id) do nothing;
do $$begin
 if not exists(select 1 from storage.buckets where id='reto-soporte-adjuntos' and public=false and file_size_limit=3145728 and allowed_mime_types=array['image/webp']) then raise exception 'private support attachment bucket inconsistent';end if;
end$$;
create policy "Reto support attachment service only" on storage.objects as restrictive for all to anon,authenticated
using(bucket_id<>'reto-soporte-adjuntos') with check(bucket_id<>'reto-soporte-adjuntos');

alter table public.reto_soporte_mensajes add column imagen_adjunta boolean not null default false;
alter table public.reto_soporte_mensajes drop constraint reto_soporte_mensajes_texto_check;
alter table public.reto_soporte_mensajes add constraint reto_soporte_mensajes_texto_check check(
 char_length(texto) between (case when imagen_adjunta then 0 else 1 end) and 2000 and texto!~'^[[:space:]]|[[:space:]]$' and regexp_replace(texto,E'[\n\t]','','g')!~'[[:cntrl:]]');
create table public.reto_soporte_adjuntos(
 conversacion_id uuid not null,
 seq integer not null,
 actor_id uuid not null,
 request_id uuid not null,
 digest text not null check(digest~'^[a-f0-9]{64}$'),
 proof_key text not null unique check(proof_key=actor_id::text||'/'||request_id::text||'/'||digest||'.webp'),
 creado_at timestamptz not null default statement_timestamp(),
 primary key(conversacion_id,seq),
 foreign key(conversacion_id,seq) references public.reto_soporte_mensajes(conversacion_id,seq) on delete cascade,
 unique(actor_id,request_id)
);
alter table public.reto_soporte_adjuntos enable row level security;
revoke all on public.reto_soporte_adjuntos from public,anon,authenticated,service_role;

-- Preflight authorizes the exact thread and message before private storage.
-- Revision, membership, rate and exact idempotency are rechecked on commit.
create function public.preparar_reto_soporte_adjunto(p_actor uuid,p_session uuid,p_rol text,p_id uuid,p_expected integer,p_request uuid,p_text text,p_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.reto_soporte_conversaciones%rowtype; m public.reto_soporte_mensajes%rowtype; a public.reto_soporte_adjuntos%rowtype; minuto bigint; dia bigint; autor_mensaje text;
begin
 if not public.reto_soporte_actor(p_actor,p_session,p_rol) then return jsonb_build_object('status','denied');end if;
 if p_request is null or p_request='00000000-0000-0000-0000-000000000000'::uuid or p_text is null or char_length(p_text)>2000 or p_text~'^[[:space:]]|[[:space:]]$' or p_text<>btrim(p_text) or regexp_replace(p_text,E'[\n\t]','','g')~'[[:cntrl:]]' or p_digest is null or p_digest!~'^[a-f0-9]{64}$'
 or (p_rol='alumna' and (p_id is not null or p_expected is not null)) or (p_rol='admin' and (p_id is null or p_expected is null or p_expected not between 1 and 999999999)) then return jsonb_build_object('status','invalid');end if;
 if p_rol='alumna' then select * into c from public.reto_soporte_conversaciones where usuaria_id=p_actor and edicion='reto-diciembre-2026';
 else select * into c from public.reto_soporte_conversaciones where id=p_id and edicion='reto-diciembre-2026';
  if c.id is null then return jsonb_build_object('status','not_found');end if;
  if not public.reto_soporte_inscripta(c.usuaria_id) then return jsonb_build_object('status','denied');end if;
 end if;
 autor_mensaje:=case when p_rol='alumna' then 'alumna' else 'equipo' end;
 select * into m from public.reto_soporte_mensajes where actor_id=p_actor and request_id=p_request;
 if m.conversacion_id is not null then
  select * into a from public.reto_soporte_adjuntos where conversacion_id=m.conversacion_id and seq=m.seq;
  return jsonb_build_object('status',case when m.conversacion_id=c.id and m.autor=autor_mensaje and m.texto=p_text and m.imagen_adjunta and a.digest=p_digest then 'ok' else 'conflict' end);
 end if;
 if p_rol='admin' and c.revision is distinct from p_expected then return jsonb_build_object('status','conflict');end if;
 if c.revision>=999999999 or c.ultimo_seq>=999999999 then return jsonb_build_object('status','conflict');end if;
 select count(*) filter(where creado_at>statement_timestamp()-interval '1 minute'),count(*) into minuto,dia
 from public.reto_soporte_mensajes where conversacion_id=c.id and autor=autor_mensaje and creado_at>statement_timestamp()-interval '1 day';
 if minuto>=(case when p_rol='alumna' then 5 else 15 end) or dia>=(case when p_rol='alumna' then 30 else 100 end) then return jsonb_build_object('status','rate');end if;
 return jsonb_build_object('status','ok');
end $$;
create function public.guardar_reto_soporte_v2(p_actor uuid,p_session uuid,p_rol text,p_accion text,p_id uuid default null,p_expected integer default null,p_request uuid default null,p_text text default null,p_hasta integer default null,p_digest text default null,p_key text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.reto_soporte_conversaciones%rowtype; anterior public.reto_soporte_mensajes%rowtype; autor_mensaje text; minuto bigint; dia bigint; adjunto boolean; previo public.reto_soporte_adjuntos%rowtype;
begin
 if not public.reto_soporte_actor(p_actor,p_session,p_rol) then return jsonb_build_object('status','denied');end if;
 if p_accion is null or p_accion not in('mensaje','leer','resolver') or (p_rol='alumna' and (p_id is not null or p_expected is not null or p_accion='resolver')) or (p_rol='admin' and p_id is null) then return jsonb_build_object('status','invalid');end if;
 adjunto:=p_digest is not null or p_key is not null;
 if adjunto and (p_accion<>'mensaje' or not coalesce(p_digest~'^[a-f0-9]{64}$' and p_key=p_actor::text||'/'||p_request::text||'/'||p_digest||'.webp',false)
  or not exists(select 1 from storage.objects o where o.bucket_id='reto-soporte-adjuntos' and o.name=p_key)) then return jsonb_build_object('status','invalid');end if;
 if p_accion='mensaje' then
  if p_request is null or p_request='00000000-0000-0000-0000-000000000000'::uuid or p_text is null or char_length(p_text) not between (case when adjunto then 0 else 1 end) and 2000 or p_text~'^[[:space:]]|[[:space:]]$' or p_text<>btrim(p_text) or regexp_replace(p_text,E'[\\n\\t]','','g')~'[[:cntrl:]]' or p_hasta is not null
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
  select * into previo from public.reto_soporte_adjuntos where conversacion_id=anterior.conversacion_id and seq=anterior.seq;
  return jsonb_build_object('status',case when anterior.conversacion_id=c.id and anterior.autor=autor_mensaje and anterior.texto=p_text and anterior.imagen_adjunta=adjunto
   and (not adjunto or previo.proof_key=p_key and previo.digest=p_digest) then 'ok' else 'conflict' end);
 end if;
 if p_rol='admin' then
  if c.revision is distinct from p_expected then return jsonb_build_object('status','conflict');end if;
  if not public.reto_soporte_inscripta(c.usuaria_id) then return jsonb_build_object('status','denied');end if;
 end if;
 if c.revision>=999999999 or c.ultimo_seq>=999999999 then return jsonb_build_object('status','conflict');end if;
 select count(*) filter(where creado_at>statement_timestamp()-interval '1 minute'),count(*) into minuto,dia
 from public.reto_soporte_mensajes where conversacion_id=c.id and autor=autor_mensaje and creado_at>statement_timestamp()-interval '1 day';
 if minuto>=(case when p_rol='alumna' then 5 else 15 end) or dia>=(case when p_rol='alumna' then 30 else 100 end) then return jsonb_build_object('status','rate');end if;
 insert into public.reto_soporte_mensajes(conversacion_id,seq,autor,actor_id,request_id,texto,imagen_adjunta) values(c.id,c.ultimo_seq+1,autor_mensaje,p_actor,p_request,p_text,adjunto);
 if adjunto then
  insert into public.reto_soporte_adjuntos(conversacion_id,seq,actor_id,request_id,digest,proof_key) values(c.id,c.ultimo_seq+1,p_actor,p_request,p_digest,p_key);
 end if;
 update public.reto_soporte_conversaciones set estado=case when p_rol='alumna' then 'pendiente' else 'respondida' end,revision=revision+1,ultimo_seq=ultimo_seq+1,actualizado_at=statement_timestamp() where id=c.id;
 return jsonb_build_object('status','ok');
exception when unique_violation then return jsonb_build_object('status','conflict');
end $$;

-- Old clients remain compatible, with identical text-only semantics, and
-- cannot accidentally acknowledge a different attached image as a text retry.
create or replace function public.guardar_reto_soporte(p_actor uuid,p_session uuid,p_rol text,p_accion text,p_id uuid default null,p_expected integer default null,p_request uuid default null,p_text text default null,p_hasta integer default null)
returns jsonb language sql security definer set search_path='' as $$
 select public.guardar_reto_soporte_v2(p_actor,p_session,p_rol,p_accion,p_id,p_expected,p_request,p_text,p_hasta,null,null)
$$;

-- Existing read RPCs unchanged. The v2 detail adds attachment availability
-- only (not key, path, uploader, digest, original filename or URL).
create function public.reto_soporte_agregar_adjuntos(p_detalle jsonb)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when p_detalle is null or p_detalle='null'::jsonb then p_detalle else
 p_detalle||jsonb_build_object('mensajes',coalesce((
  select jsonb_agg(m.msg||case when a.seq is not null then jsonb_build_object('adjunto',jsonb_build_object('tipo','imagen','mime','image/webp')) else '{}'::jsonb end order by m.ord)
  from jsonb_array_elements(p_detalle->'mensajes') with ordinality m(msg,ord)
  left join public.reto_soporte_adjuntos a on a.conversacion_id=(p_detalle->>'id')::uuid and a.seq=(m.msg->>'seq')::integer
 ),'[]'::jsonb)) end
$$;
create function public.leer_reto_soporte_propio_v2(p_actor uuid,p_session uuid,p_antes integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 r:=public.leer_reto_soporte_propio(p_actor,p_session,p_antes);
 if r->>'status'='ok' and r->'conversacion'<>'null'::jsonb then r:=r||jsonb_build_object('conversacion',public.reto_soporte_agregar_adjuntos(r->'conversacion'));end if;
 return r;
end $$;
create function public.leer_reto_soporte_admin_v2(p_actor uuid,p_session uuid,p_id uuid default null,p_pagina integer default 1,p_antes integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb;
begin
 r:=public.leer_reto_soporte_admin(p_actor,p_session,p_id,p_pagina,p_antes);
 if r->>'status'='ok' and p_id is not null then r:=r||jsonb_build_object('conversacion',public.reto_soporte_agregar_adjuntos(r->'conversacion'));end if;
 return r;
end $$;

-- Strict current live role and exact thread/message read; students can only
-- open their own conversation. Admins keep current history visibility.
create function public.leer_reto_soporte_adjunto(p_actor uuid,p_session uuid,p_rol text,p_id uuid,p_seq integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.reto_soporte_adjuntos%rowtype;
begin
 if not public.reto_soporte_actor(p_actor,p_session,p_rol) then return jsonb_build_object('status','denied');end if;
 if p_id is null or p_seq is null or p_seq not between 1 and 999999999 then return jsonb_build_object('status','not_found');end if;
 select x.* into a from public.reto_soporte_adjuntos x join public.reto_soporte_conversaciones c on c.id=x.conversacion_id
 join public.reto_soporte_mensajes m on m.conversacion_id=x.conversacion_id and m.seq=x.seq and m.imagen_adjunta and m.actor_id=x.actor_id and m.request_id=x.request_id
 where x.conversacion_id=p_id and x.seq=p_seq and c.edicion='reto-diciembre-2026' and (p_rol='admin' or c.usuaria_id=p_actor);
 if a.conversacion_id is null then return jsonb_build_object('status','not_found');end if;
 return jsonb_build_object('status','ok','key',a.proof_key,'digest',a.digest,'actor',a.actor_id,'request',a.request_id);
end $$;

revoke all on function public.preparar_reto_soporte_adjunto(uuid,uuid,text,uuid,integer,uuid,text,text),public.guardar_reto_soporte_v2(uuid,uuid,text,text,uuid,integer,uuid,text,integer,text,text),public.reto_soporte_agregar_adjuntos(jsonb),public.leer_reto_soporte_propio_v2(uuid,uuid,integer),public.leer_reto_soporte_admin_v2(uuid,uuid,uuid,integer,integer),public.leer_reto_soporte_adjunto(uuid,uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.preparar_reto_soporte_adjunto(uuid,uuid,text,uuid,integer,uuid,text,text),public.guardar_reto_soporte_v2(uuid,uuid,text,text,uuid,integer,uuid,text,integer,text,text),public.leer_reto_soporte_propio_v2(uuid,uuid,integer),public.leer_reto_soporte_admin_v2(uuid,uuid,uuid,integer,integer),public.leer_reto_soporte_adjunto(uuid,uuid,text,uuid,integer) to service_role;
commit;
