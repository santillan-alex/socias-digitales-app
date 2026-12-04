-- Private Reto Diciembre agenda. No access, published events or commercial writes.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create function public.reto_agenda_texto_valido(p_text text,p_max integer,p_multiline boolean)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(char_length(p_text) between 1 and p_max and p_text=btrim(p_text) and p_text!~'^[[:space:]]|[[:space:]]$'
 and (case when p_multiline then translate(p_text,E'\n\t','') else p_text end)!~'[[:cntrl:]]'
 and p_text!~U&'[\202A-\202E\2066-\2069]',false)
$$;

create table public.reto_agenda_personal(
 owner_id uuid not null references public.perfiles(id) on delete cascade,
 id uuid not null,
 edicion text not null default 'reto-diciembre-2026' check(edicion='reto-diciembre-2026'),
 tipo text,
 fecha date,
 titulo text,
 detalle text,
 hora text,
 completada boolean not null default false,
 revision integer not null check(revision between 1 and 999999999),
 creado_at timestamptz not null default statement_timestamp(),
 actualizado_at timestamptz not null default statement_timestamp(),
 eliminada_at timestamptz,
 primary key(owner_id,edicion,id),
 constraint reto_agenda_payload check(
 (eliminada_at is null and tipo is not null and tipo in('evento','tarea','nota') and fecha is not null and fecha between date '2026-12-01' and date '2026-12-31'
  and public.reto_agenda_texto_valido(titulo,120,false) and (detalle is null or public.reto_agenda_texto_valido(detalle,1000,true))
  and (hora is null or hora~'^([01][0-9]|2[0-3]):[0-5][0-9]$') and (tipo='tarea' or not completada))
 or (eliminada_at is not null and tipo is null and fecha is null and titulo is null and detalle is null and hora is null and not completada)
 )
);
create index reto_agenda_personal_fecha on public.reto_agenda_personal(owner_id,edicion,fecha,id) where eliminada_at is null;
alter table public.reto_agenda_personal enable row level security;
revoke all on public.reto_agenda_personal from public,anon,authenticated,service_role;

-- Whitelist DTO: never serialize an entire row, even to its owner.
create function public.reto_agenda_item(p public.reto_agenda_personal)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('id',p.id,'tipo',p.tipo,'fecha',to_char(p.fecha,'YYYY-MM-DD'),'titulo',p.titulo,'detalle',p.detalle,'hora',p.hora,'completada',p.completada,'revision',p.revision)
$$;

create function public.leer_reto_agenda_personal(p_actor uuid,p_session uuid,p_test boolean,p_desde date,p_hasta date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare items jsonb;
begin
 if not coalesce(public.reto_business_panel_actor(p_actor,p_session,p_test),false) then return jsonb_build_object('status','denied');end if;
 if p_desde is null or p_hasta is null or p_desde<date '2000-01-01' or p_hasta>date '2100-12-31' or p_hasta-p_desde not between 0 and 41 then return jsonb_build_object('status','invalid');end if;
 select coalesce(jsonb_agg(public.reto_agenda_item(t) order by t.fecha,t.hora nulls last,t.id),'[]'::jsonb) into items
 from public.reto_agenda_personal t where t.owner_id=p_actor and t.edicion='reto-diciembre-2026' and t.eliminada_at is null and t.fecha between p_desde and p_hasta;
 return jsonb_build_object('status','ok','items',items);
end $$;

create function public.guardar_reto_agenda_personal(p_actor uuid,p_session uuid,p_test boolean,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare op text; keyset text[]; k uuid; rev integer; kind text; day date; title text; detail text; at_hour text; done boolean; old public.reto_agenda_personal%rowtype; saved public.reto_agenda_personal%rowtype;
begin
 if not coalesce(public.reto_business_panel_actor(p_actor,p_session,p_test),false) then return jsonb_build_object('status','denied');end if;
 if p_input is null or jsonb_typeof(p_input)<>'object' then return jsonb_build_object('status','invalid');end if;
 op:=p_input->>'accion';
 select array_agg(v order by v) into keyset from jsonb_object_keys(p_input)v;
 if op='crear' then
  if keyset is distinct from array['accion','detalle','fecha','hora','requestId','tipo','titulo'] or jsonb_typeof(p_input->'requestId')<>'string' or p_input->>'requestId'!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or jsonb_typeof(p_input->'tipo')<>'string' or p_input->>'tipo' not in('evento','tarea','nota') then return jsonb_build_object('status','invalid');end if;
  k:=(p_input->>'requestId')::uuid;kind:=p_input->>'tipo';
 elsif op in('editar','completar','eliminar') then
  if (op='editar' and keyset is distinct from array['accion','detalle','fecha','hora','id','revision','titulo'])
   or (op='completar' and keyset is distinct from array['accion','completada','id','revision'])
   or (op='eliminar' and keyset is distinct from array['accion','id','revision'])
   or jsonb_typeof(p_input->'id')<>'string' or p_input->>'id'!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or jsonb_typeof(p_input->'revision')<>'number' or p_input->>'revision'!~'^[1-9][0-9]{0,8}$' or length(p_input->>'revision')>9 then return jsonb_build_object('status','invalid');end if;
  k:=(p_input->>'id')::uuid;rev:=(p_input->>'revision')::integer;
  if rev>999999998 then return jsonb_build_object('status','invalid');end if;
  if op='completar' then
   if jsonb_typeof(p_input->'completada')<>'boolean' then return jsonb_build_object('status','invalid');end if;
   done:=(p_input->>'completada')::boolean;
  end if;
 else return jsonb_build_object('status','invalid');end if;
 if op in('crear','editar') then
  if jsonb_typeof(p_input->'fecha')<>'string' or p_input->>'fecha'!~'^2026-12-(0[1-9]|[12][0-9]|3[01])$'
   or jsonb_typeof(p_input->'titulo')<>'string' or not public.reto_agenda_texto_valido(p_input->>'titulo',120,false)
   or jsonb_typeof(p_input->'detalle') not in('null','string') or (p_input->>'detalle' is not null and not public.reto_agenda_texto_valido(p_input->>'detalle',1000,true))
   or jsonb_typeof(p_input->'hora') not in('null','string') or (p_input->>'hora' is not null and p_input->>'hora'!~'^([01][0-9]|2[0-3]):[0-5][0-9]$') then return jsonb_build_object('status','invalid');end if;
  day:=(p_input->>'fecha')::date;title:=p_input->>'titulo';detail:=p_input->>'detalle';at_hour:=p_input->>'hora';
 end if;
 -- Serializes just one owner+edition; both item CAS and capacity are atomic.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-agenda:'||p_actor::text,0));
 if not coalesce(public.reto_business_panel_actor(p_actor,p_session,p_test),false) then return jsonb_build_object('status','denied');end if;
 select * into old from public.reto_agenda_personal where owner_id=p_actor and edicion='reto-diciembre-2026' and id=k for update;
 if op='crear' then
  if old.id is not null then
   -- Exact first-generation retry only; never resurrect a deleted item or silently reapply stale content.
   if old.eliminada_at is null and old.revision=1 and old.tipo=kind and old.fecha=day and old.titulo=title and old.detalle is not distinct from detail and old.hora is not distinct from at_hour then return jsonb_build_object('status','ok','item',public.reto_agenda_item(old));end if;
   return jsonb_build_object('status','stale');
  end if;
  if (select count(*) from public.reto_agenda_personal where owner_id=p_actor and edicion='reto-diciembre-2026')>=1000
   or (select count(*) from public.reto_agenda_personal where owner_id=p_actor and edicion='reto-diciembre-2026' and eliminada_at is null)>=300
   or (select count(*) from public.reto_agenda_personal where owner_id=p_actor and edicion='reto-diciembre-2026' and eliminada_at is null and fecha=day)>=40 then return jsonb_build_object('status','limit');end if;
  insert into public.reto_agenda_personal(owner_id,id,tipo,fecha,titulo,detalle,hora,revision)
   values(p_actor,k,kind,day,title,detail,at_hour,1) returning * into saved;
 elsif old.id is null then
  return jsonb_build_object('status','stale');
 elsif old.eliminada_at is not null then
  if op='eliminar' and old.revision=rev+1 then return jsonb_build_object('status','ok','id',k);end if;
  return jsonb_build_object('status','stale');
 elsif old.revision is distinct from rev then
  return jsonb_build_object('status','stale');
 elsif op='editar' then
  if old.fecha is distinct from day and (select count(*) from public.reto_agenda_personal where owner_id=p_actor and edicion='reto-diciembre-2026' and eliminada_at is null and fecha=day)>=40 then return jsonb_build_object('status','limit');end if;
  update public.reto_agenda_personal set fecha=day,titulo=title,detalle=detail,hora=at_hour,revision=revision+1,actualizado_at=statement_timestamp() where owner_id=p_actor and edicion='reto-diciembre-2026' and id=k and revision=rev returning * into saved;
 elsif op='completar' then
  if old.tipo is distinct from 'tarea' then return jsonb_build_object('status','invalid');end if;
  update public.reto_agenda_personal set completada=done,revision=revision+1,actualizado_at=statement_timestamp() where owner_id=p_actor and edicion='reto-diciembre-2026' and id=k and revision=rev returning * into saved;
 elsif op='eliminar' then
  update public.reto_agenda_personal set tipo=null,fecha=null,titulo=null,detalle=null,hora=null,completada=false,revision=revision+1,actualizado_at=statement_timestamp(),eliminada_at=statement_timestamp() where owner_id=p_actor and edicion='reto-diciembre-2026' and id=k and revision=rev returning * into saved;
  if saved.id is null then return jsonb_build_object('status','stale');end if;
  return jsonb_build_object('status','ok','id',k);
 end if;
 if saved.id is null then return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','ok','item',public.reto_agenda_item(saved));
end $$;

revoke all on function public.reto_agenda_texto_valido(text,integer,boolean),public.reto_agenda_item(public.reto_agenda_personal),public.leer_reto_agenda_personal(uuid,uuid,boolean,date,date),public.guardar_reto_agenda_personal(uuid,uuid,boolean,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_agenda_personal(uuid,uuid,boolean,date,date),public.guardar_reto_agenda_personal(uuid,uuid,boolean,jsonb) to service_role;
commit;
