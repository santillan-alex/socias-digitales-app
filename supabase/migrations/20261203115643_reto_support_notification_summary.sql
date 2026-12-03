-- Count-only in-app notification feed for authorized staff. Each existing
-- immutable student message is one event; there is no second event insert,
-- external delivery, private body exposure, or change to read acknowledgments.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create index if not exists reto_soporte_mensajes_alumna_seq on public.reto_soporte_mensajes(conversacion_id,seq) where autor='alumna';
create or replace function public.resumen_reto_soporte_notificaciones(p_actor uuid,p_session uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare mensajes_sin_leer bigint; conversaciones_sin_leer bigint; pendientes bigint; mensajes_total bigint;
begin
 if not public.reto_soporte_actor(p_actor,p_session,'admin') then return jsonb_build_object('status','denied');end if;
 with por_conversacion as(
  select c.id,c.estado,count(m.seq) as total,count(m.seq) filter(where m.seq>c.leido_equipo) as nuevos
  from public.reto_soporte_conversaciones c left join public.reto_soporte_mensajes m on m.conversacion_id=c.id and m.autor='alumna'
  where c.edicion='reto-diciembre-2026' group by c.id,c.estado,c.leido_equipo
 )
 select coalesce(sum(nuevos),0),count(*) filter(where nuevos>0),count(*) filter(where estado='pendiente'),coalesce(sum(total),0)
 into mensajes_sin_leer,conversaciones_sin_leer,pendientes,mensajes_total from por_conversacion;
 return jsonb_build_object('status','ok','mensajesSinLeer',mensajes_sin_leer,'conversacionesSinLeer',conversaciones_sin_leer,'pendientes',pendientes,'totalMensajesAlumna',mensajes_total);
end $$;
revoke all on function public.resumen_reto_soporte_notificaciones(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.resumen_reto_soporte_notificaciones(uuid,uuid) to service_role;
comment on function public.resumen_reto_soporte_notificaciones(uuid,uuid) is 'Confirmed active staff only; exact counts of retained student messages, no owner identity, text, event IDs, email or notification delivery.';
commit;
