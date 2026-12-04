-- Organize the existing Reto lessons without changing IDs, publication,
-- stored video keys, progress, access or the separate published welcome.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create table public.reto_diciembre_modulos(
 id uuid primary key default gen_random_uuid(),
 codigo text unique check(codigo in('bootcamp','herramientas')),
 titulo text not null check(char_length(titulo) between 1 and 120 and titulo=btrim(titulo) and titulo!~'[[:cntrl:]]' and titulo!~U&'[\202A-\202E\2066-\2069]'),
 descripcion text not null default '' check(char_length(descripcion)<=500 and descripcion=btrim(descripcion) and descripcion!~'[[:cntrl:]]' and descripcion!~U&'[\202A-\202E\2066-\2069]'),
 orden integer not null check(orden between 1 and 9999),
 acceso text not null check(acceso in('secuencial','libre')),
 revision integer not null default 1 check(revision between 1 and 999999999),
 actualizado_at timestamptz not null default statement_timestamp(),
 check(codigo is distinct from 'bootcamp' or acceso='secuencial'),
 check(codigo is distinct from 'herramientas' or acceso='libre')
);
alter table public.reto_diciembre_modulos enable row level security;
revoke all on public.reto_diciembre_modulos from public,anon,authenticated,service_role;
grant select(id,codigo,titulo,descripcion,orden,acceso,revision) on public.reto_diciembre_modulos to service_role;

lock table public.reto_diciembre_clases in share row exclusive mode;
do $$
declare clases integer; envios integer;
begin
 select count(*) into clases from public.reto_diciembre_clases where tipo='clase';
 select count(*) into envios from public.reto_diciembre_clases where tipo='clase' and lower(btrim(titulo)) in('envios','envíos');
 -- The reviewed live edition has exactly Envios and a separate welcome.
 -- Fail closed on an unreviewed concurrent historical lesson or duplicate name.
 if envios>1 or clases<>envios then raise exception 'review historical Reto module assignments before migration';end if;
end $$;
insert into public.reto_diciembre_modulos(codigo,titulo,descripcion,orden,acceso) values
 ('bootcamp','Bootcamp','Clases de la mañana.',1,'secuencial'),('herramientas','Herramientas para el negocio','Clases y recursos para tu negocio.',2,'libre');
alter table public.reto_diciembre_clases
 add column modulo_id uuid references public.reto_diciembre_modulos(id) on delete restrict,
 add column revision_modulo integer not null default 1 check(revision_modulo between 1 and 999999999);
update public.reto_diciembre_clases set modulo_id=(select id from public.reto_diciembre_modulos where codigo='herramientas')
 where tipo='clase' and lower(btrim(titulo)) in('envios','envíos');
alter table public.reto_diciembre_clases add constraint reto_clase_modulo_por_tipo
 check((tipo='bienvenida' and modulo_id is null) or (tipo='clase' and modulo_id is not null));
grant select(modulo_id,revision_modulo) on public.reto_diciembre_clases to service_role;
create index reto_diciembre_clases_modulo on public.reto_diciembre_clases(modulo_id,orden,id) where tipo='clase' and activo;

-- Compatibility with the unchanged class/video admin writer. A new regular
-- class defaults to Bootcamp. Only assignment, type or order changes its CAS.
create function public.reto_clase_modulo_guard()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.tipo='bienvenida' then new.modulo_id:=null;
 elsif new.tipo='clase' and new.modulo_id is null then
  select id into new.modulo_id from public.reto_diciembre_modulos where codigo='bootcamp';
 end if;
 if tg_op='INSERT' then new.revision_modulo:=1;
 elsif (old.modulo_id,old.orden,old.tipo) is distinct from (new.modulo_id,new.orden,new.tipo) then
  if old.revision_modulo>=999999999 then raise exception 'class revision exhausted';end if;
  new.revision_modulo:=old.revision_modulo+1;
 else new.revision_modulo:=old.revision_modulo;
 end if;
 return new;
end $$;
create trigger reto_clase_modulo_guard before insert or update on public.reto_diciembre_clases for each row execute function public.reto_clase_modulo_guard();

create function public.reto_modulo_dto(m public.reto_diciembre_modulos)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',m.id,'titulo',m.titulo,'descripcion',m.descripcion,'orden',m.orden,'acceso',m.acceso,'revision',m.revision,'accesoFijo',m.codigo is not null)
$$;

create function public.reto_clase_modulo_dto(c public.reto_diciembre_clases)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',c.id,'titulo',c.titulo,'orden',c.orden,'activo',c.activo,'tipo',c.tipo,'moduloId',c.modulo_id,'revision',c.revision_modulo)
$$;

-- Service only, active confirmed live admin session. Never return video keys.
create function public.leer_reto_modulos_admin(p_actor uuid,p_session uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare mods jsonb; lessons jsonb;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if (select count(*) from public.reto_diciembre_modulos)>30 or (select count(*) from public.reto_diciembre_clases)>1000 then return jsonb_build_object('status','limit');end if;
 select coalesce(jsonb_agg(public.reto_modulo_dto(m) order by m.orden,m.id),'[]'::jsonb) into mods from public.reto_diciembre_modulos m;
 select coalesce(jsonb_agg(public.reto_clase_modulo_dto(c) order by c.orden,c.id),'[]'::jsonb) into lessons from public.reto_diciembre_clases c;
 return jsonb_build_object('status','ok','modulos',mods,'clases',lessons);
end $$;

create function public.guardar_reto_modulos_admin(p_actor uuid,p_session uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text; keys text[]; k uuid; target uuid; ex integer; ord integer; title text; descr text; access_mode text; old public.reto_diciembre_modulos%rowtype; m public.reto_diciembre_modulos%rowtype; c public.reto_diciembre_clases%rowtype;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if p_input is null or jsonb_typeof(p_input)<>'object' then return jsonb_build_object('status','invalid');end if;
 op:=p_input->>'accion';select array_agg(v order by v) into keys from jsonb_object_keys(p_input)v;
 if op='crear' then
  if keys is distinct from array['acceso','accion','descripcion','orden','requestId','titulo'] or jsonb_typeof(p_input->'requestId')<>'string' or p_input->>'requestId'!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','invalid');end if;
  k:=(p_input->>'requestId')::uuid;
 elsif op in('editar','asignar') then
  if (op='editar' and keys is distinct from array['acceso','accion','descripcion','id','orden','revision','titulo'])
   or (op='asignar' and keys is distinct from array['accion','id','moduloId','orden','revision'])
   or jsonb_typeof(p_input->'id')<>'string' or p_input->>'id'!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or jsonb_typeof(p_input->'revision')<>'number' or p_input->>'revision'!~'^[1-9][0-9]{0,8}$' then return jsonb_build_object('status','invalid');end if;
  k:=(p_input->>'id')::uuid;ex:=(p_input->>'revision')::integer;if ex>999999998 then return jsonb_build_object('status','invalid');end if;
 else return jsonb_build_object('status','invalid');end if;
 if jsonb_typeof(p_input->'orden')<>'number' or p_input->>'orden'!~'^(0|[1-9][0-9]{0,3})$' then return jsonb_build_object('status','invalid');end if;
 ord:=(p_input->>'orden')::integer;
 if op in('crear','editar') then
  if ord<1 or jsonb_typeof(p_input->'titulo')<>'string' or jsonb_typeof(p_input->'descripcion')<>'string' or jsonb_typeof(p_input->'acceso')<>'string' then return jsonb_build_object('status','invalid');end if;
  title:=p_input->>'titulo';descr:=p_input->>'descripcion';access_mode:=p_input->>'acceso';
  if char_length(title) not between 1 and 120 or title<>btrim(title) or title~'[[:cntrl:]]' or title~U&'[\202A-\202E\2066-\2069]' or char_length(descr)>500 or descr<>btrim(descr) or descr~'[[:cntrl:]]' or descr~U&'[\202A-\202E\2066-\2069]' or access_mode not in('secuencial','libre') then return jsonb_build_object('status','invalid');end if;
 else
  if jsonb_typeof(p_input->'moduloId')<>'string' or p_input->>'moduloId'!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return jsonb_build_object('status','invalid');end if;
  target:=(p_input->>'moduloId')::uuid;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-diciembre-modulos',0));
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if op='asignar' then
  select * into m from public.reto_diciembre_modulos where id=target for share;
  if m.id is null then return jsonb_build_object('status','invalid');end if;
  select * into c from public.reto_diciembre_clases where id=k and tipo='clase' for update;
  if c.id is null then return jsonb_build_object('status','invalid');end if;
  if c.revision_modulo is distinct from ex then return jsonb_build_object('status','stale');end if;
  if c.modulo_id=target and c.orden=ord then return jsonb_build_object('status','ok','clase',public.reto_clase_modulo_dto(c));end if;
  update public.reto_diciembre_clases set modulo_id=target,orden=ord where id=k and revision_modulo=ex and tipo='clase' returning * into c;
  if c.id is null then return jsonb_build_object('status','stale');end if;
  return jsonb_build_object('status','ok','clase',public.reto_clase_modulo_dto(c));
 end if;
 select * into old from public.reto_diciembre_modulos where id=k for update;
 if op='crear' then
  if old.id is not null then
   if old.codigo is null and old.revision=1 and old.titulo=title and old.descripcion=descr and old.orden=ord and old.acceso=access_mode then return jsonb_build_object('status','ok','modulo',public.reto_modulo_dto(old));end if;
   return jsonb_build_object('status','stale');end if;
  if (select count(*) from public.reto_diciembre_modulos)>=30 then return jsonb_build_object('status','limit');end if;
  insert into public.reto_diciembre_modulos(id,titulo,descripcion,orden,acceso) values(k,title,descr,ord,access_mode) returning * into m;
 else
  if old.id is null or old.revision is distinct from ex then return jsonb_build_object('status','stale');end if;
  if old.codigo='bootcamp' and access_mode<>'secuencial' or old.codigo='herramientas' and access_mode<>'libre' then return jsonb_build_object('status','invalid');end if;
  update public.reto_diciembre_modulos set titulo=title,descripcion=descr,orden=ord,acceso=access_mode,revision=revision+1,actualizado_at=statement_timestamp() where id=k and revision=ex returning * into m;
  if m.id is null then return jsonb_build_object('status','stale');end if;
 end if;
 return jsonb_build_object('status','ok','modulo',public.reto_modulo_dto(m));
end $$;

-- Preserve original completion API while enforcing order within the target
-- module only. Free tools never depend on another lesson or module.
create or replace function public.registrar_progreso_reto_diciembre_secuencial(p_usuaria_id uuid,p_clase_id uuid,p_video_key text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare orden_actual integer; modulo_actual uuid; acceso_actual text;
begin
 if p_usuaria_id is null or p_clase_id is null or p_video_key is null then return null;end if;
 lock table public.reto_diciembre_modulos in share mode;
 lock table public.reto_diciembre_clases in share mode;
 select c.orden,c.modulo_id,m.acceso into orden_actual,modulo_actual,acceso_actual from public.reto_diciembre_clases c
 join public.reto_diciembre_modulos m on m.id=c.modulo_id
 where c.id=p_clase_id and c.activo and c.tipo='clase' and c.video_key=p_video_key for share of c,m;
 if not found then return null;end if;
 if acceso_actual='secuencial' and not exists(select 1 from public.reto_diciembre_progreso p
   where p.usuaria_id=p_usuaria_id and p.clase_id=p_clase_id and p.completada_at<=statement_timestamp()+interval '1 minute')
  and exists(select 1 from public.reto_diciembre_clases c
   where c.activo and c.tipo='clase' and c.modulo_id=modulo_actual and (c.orden,c.id)<(orden_actual,p_clase_id)
   and not exists(select 1 from public.reto_diciembre_progreso p
    where p.usuaria_id=p_usuaria_id and p.clase_id=c.id and p.completada_at<=statement_timestamp()+interval '1 minute'))
 then return null;end if;
 return public.registrar_progreso_reto_diciembre(p_usuaria_id,p_clase_id,'clase',p_video_key);
end $$;

revoke all on function public.reto_clase_modulo_guard(),public.reto_modulo_dto(public.reto_diciembre_modulos),public.reto_clase_modulo_dto(public.reto_diciembre_clases),public.leer_reto_modulos_admin(uuid,uuid),public.guardar_reto_modulos_admin(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_modulos_admin(uuid,uuid),public.guardar_reto_modulos_admin(uuid,uuid,jsonb) to service_role;
commit;
