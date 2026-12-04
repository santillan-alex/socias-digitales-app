-- Editorial greetings: no per-student data, no notifications, no financial or fulfillment changes.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_mensajes_diarios(
 fecha date primary key check(fecha between date '2026-12-01' and date '2026-12-31'),
 apertura text not null check(length(apertura)<=64 and apertura=btrim(apertura) and apertura !~ '[[:cntrl:]]'),
 mensaje text not null check(length(mensaje) between 1 and 240 and mensaje=btrim(mensaje) and mensaje !~ '[[:cntrl:]]'),
 accion text check(accion in ('agenda','tareas','clases')),
 activo boolean not null,
 revision integer not null check(revision between 1 and 999999999),
 actualizado_por uuid not null references public.perfiles(id),
 actualizado_at timestamptz not null default statement_timestamp()
);
alter table public.reto_mensajes_diarios enable row level security;
revoke all on public.reto_mensajes_diarios from public,anon,authenticated,service_role;
grant select on public.reto_mensajes_diarios to service_role;

create function public.leer_reto_mensajes_diarios_admin(p_actor uuid,p_session uuid)
returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 return jsonb_build_object('status','ok','mensajes',coalesce((select jsonb_agg(jsonb_build_object('fecha',d.fecha,'apertura',d.apertura,'mensaje',d.mensaje,'accion',d.accion,'activo',d.activo,'revision',d.revision) order by d.fecha) from public.reto_mensajes_diarios d),'[]'::jsonb));
end $$;
create function public.guardar_reto_mensaje_diario_admin(p_actor uuid,p_session uuid,p_fecha date,p_expected integer,p_apertura text,p_mensaje text,p_accion text,p_activo boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare anterior public.reto_mensajes_diarios%rowtype; guardado public.reto_mensajes_diarios%rowtype; hoy date;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 hoy:=(statement_timestamp() at time zone 'America/Argentina/Cordoba')::date;
 if p_fecha is null or p_fecha<greatest(hoy,date '2026-12-01') or p_fecha>date '2026-12-31' or p_expected is null or p_expected not between 0 and 999999998
 or p_apertura is null or length(p_apertura)>64 or p_apertura<>btrim(p_apertura) or p_apertura ~ '[[:cntrl:]]'
 or p_mensaje is null or length(p_mensaje) not between 1 and 240 or p_mensaje<>btrim(p_mensaje) or p_mensaje ~ '[[:cntrl:]]'
 or (p_accion is not null and p_accion not in('agenda','tareas','clases')) or p_activo is null then return jsonb_build_object('status','invalid');end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reto-daily-message:'||p_fecha::text,0));
 select * into anterior from public.reto_mensajes_diarios d where d.fecha=p_fecha for update;
 if coalesce(anterior.revision,0)<>p_expected then return jsonb_build_object('status','stale');end if;
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'admin'),false) then return jsonb_build_object('status','denied');end if;
 if anterior.fecha is null then
  insert into public.reto_mensajes_diarios(fecha,apertura,mensaje,accion,activo,revision,actualizado_por)
  values(p_fecha,p_apertura,p_mensaje,p_accion,p_activo,1,p_actor) returning * into guardado;
 else
  update public.reto_mensajes_diarios d set apertura=p_apertura,mensaje=p_mensaje,accion=p_accion,activo=p_activo,revision=d.revision+1,actualizado_por=p_actor,actualizado_at=statement_timestamp()
  where d.fecha=p_fecha and d.revision=p_expected returning * into guardado;
 end if;
 if guardado.fecha is null then return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','ok','fecha',guardado.fecha,'apertura',guardado.apertura,'mensaje',guardado.mensaje,'accion',guardado.accion,'activo',guardado.activo,'revision',guardado.revision);
end $$;
revoke all on function public.leer_reto_mensajes_diarios_admin(uuid,uuid),public.guardar_reto_mensaje_diario_admin(uuid,uuid,date,integer,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_mensajes_diarios_admin(uuid,uuid),public.guardar_reto_mensaje_diario_admin(uuid,uuid,date,integer,text,text,text,boolean) to service_role;
commit;
