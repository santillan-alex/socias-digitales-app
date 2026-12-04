-- Optional sequence enforcement for regular lessons; the existing welcome and
-- legacy RPCs are unchanged. Service-only wrapper verifies current order under
-- a short share lock, then delegates to the existing cohort/class/key checks.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create function public.registrar_progreso_reto_diciembre_secuencial(p_usuaria_id uuid,p_clase_id uuid,p_video_key text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare orden_actual integer;
begin
 if p_usuaria_id is null or p_clase_id is null or p_video_key is null then return null;end if;
 -- Keep Flor's publish/archive/reorder transaction from changing the preceding
 -- set between validation and the existing atomic completion write.
 lock table public.reto_diciembre_clases in share mode;
 select c.orden into orden_actual from public.reto_diciembre_clases c
  where c.id=p_clase_id and c.activo and c.tipo='clase' and c.video_key=p_video_key for share;
 if not found then return null;end if;
 if not exists(select 1 from public.reto_diciembre_progreso p
   where p.usuaria_id=p_usuaria_id and p.clase_id=p_clase_id and p.completada_at<=statement_timestamp()+interval '1 minute')
  and exists(select 1 from public.reto_diciembre_clases c
   where c.activo and c.tipo='clase' and (c.orden,c.id)<(orden_actual,p_clase_id)
   and not exists(select 1 from public.reto_diciembre_progreso p
    where p.usuaria_id=p_usuaria_id and p.clase_id=c.id and p.completada_at<=statement_timestamp()+interval '1 minute'))
 then return null;end if;
 return public.registrar_progreso_reto_diciembre(p_usuaria_id,p_clase_id,'clase',p_video_key);
end $$;
revoke all on function public.registrar_progreso_reto_diciembre_secuencial(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.registrar_progreso_reto_diciembre_secuencial(uuid,uuid,text) to service_role;
comment on function public.registrar_progreso_reto_diciembre_secuencial(uuid,uuid,text) is 'Service only: enforce published lesson sequence for self-reported completion, preserving completed lessons; delegates original cohort/class proof. Never grants a financial award.';
commit;
