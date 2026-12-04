-- Local proposal; not applied. Existing permissions stay unchanged.
-- A restrictive SELECT policy can only narrow legacy classroom permissions.
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
create policy reto_diciembre_aislar_clases_legacy on public.clases
  as restrictive for select to authenticated using (
    not exists (
      select 1 from public.reto_diciembre_membresias m
      where m.usuaria_id=(select auth.uid())
    )
    or exists (
      select 1 from public.perfiles p
      where p.id=(select auth.uid()) and (
        p.rol='admin' or (p.estado='activa' and (
          p.tipo_usuario in ('socia','desafio')
          or p.desafio_socias_habilitada is true
          or p.socias_farmaci_habilitada is true
          or p.rol in ('afiliada','afiliada_lanzamiento')
          or exists (select 1 from public.accesos_afiliadas a
            where a.usuaria_id=p.id and a.habilitada is true)
        ))
      )
    )
  );
