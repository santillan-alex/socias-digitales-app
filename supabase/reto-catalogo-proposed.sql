-- BORRADOR LOCAL. No forma parte del historial de migraciones; no ejecutar en producción.
-- Tras revisión, integrar con supabase migration new y probar en una base aislada.
-- Sin filas iniciales ni cambios en Socias/Farmasi/Afiliadas. El catálogo público usa una proyección de servidor de publicados.
create schema if not exists private;
create table public.reto_catalogo_productos (
  id uuid primary key,
  -- El cupo interno no sale en ninguna proyección; UNIQUE + rango acotan el total,
  -- incluso si dos altas concurrentes eligen el mismo espacio.
  cupo smallint not null unique check (cupo between 1 and 500),
  nombre text not null check (char_length(btrim(nombre)) between 1 and 120 and nombre !~ '[[:cntrl:]]'),
  descripcion text not null default '' check (char_length(descripcion)<=1200 and translate(descripcion,E'\n\t','') !~ '[[:cntrl:]]'),
  categoria text not null check (categoria in ('maquillaje','carteras','perfumes','ropa-interior')),
  marca text not null default '' check (char_length(marca)<=100 and marca !~ '[[:cntrl:]]'),
  opciones text not null default '' check (char_length(opciones)<=300 and opciones !~ '[[:cntrl:]]'),
  estado text not null default 'borrador' check (estado in ('borrador','publicado','archivado')),
  foto_ref text check (foto_ref is null or foto_ref ~ '^[a-f0-9]{64}$'),
  version integer not null default 1 check (version between 1 and 999999999),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  constraint reto_catalogo_publicar_completo check (estado<>'publicado' or (char_length(btrim(descripcion))>0 and foto_ref is not null))
);
create index reto_catalogo_publicados_idx on public.reto_catalogo_productos(categoria,nombre,id) where estado='publicado';
alter table public.reto_catalogo_productos enable row level security;
revoke all on public.reto_catalogo_productos from public,anon,authenticated,service_role;
grant select,insert,update on public.reto_catalogo_productos to authenticated;
-- The server-only credential reads published products via the dedicated public reader;
-- no anonymous Data API table access or service-role mutations in this module.
grant select on public.reto_catalogo_productos to service_role;
create policy reto_producto_lectura on public.reto_catalogo_productos for select to authenticated using (public.es_admin());
create policy reto_producto_alta on public.reto_catalogo_productos for insert to authenticated with check (public.es_admin());
create policy reto_producto_edicion on public.reto_catalogo_productos for update to authenticated using (public.es_admin()) with check (public.es_admin());
-- No DELETE policy or grant. Archive keeps identity and revision.
create function private.proteger_reto_catalogo()
returns trigger language plpgsql security invoker set search_path='' as $function$
begin
  if auth.uid() is null or not (select public.es_admin()) then
    raise exception using errcode='42501',message='Solo una administradora puede cambiar el catálogo del Reto.';
  end if;
  if tg_op='INSERT' then
    if new.version is distinct from 1 then raise exception using errcode='22023',message='Versión inicial inválida.'; end if;
  elsif tg_op='UPDATE' then
    if new.version is distinct from old.version or old.version>=999999999 then raise exception using errcode='22023',message='La versión la controla la plataforma.'; end if;
    new.version:=old.version+1;
  else raise exception using errcode='42501',message='Operación no permitida.';
  end if;
  if tg_table_name='reto_catalogo_productos' then
    if tg_op='INSERT' then
      select min(n)::smallint into new.cupo from pg_catalog.generate_series(1,500) as espacios(n)
      where not exists (select 1 from public.reto_catalogo_productos p where p.cupo=n);
      if new.cupo is null then raise exception using errcode='22023',message='Se alcanzó el cupo de 500 fichas.'; end if;
      new.creado_en:=statement_timestamp();
    elsif new.id is distinct from old.id or new.creado_en is distinct from old.creado_en or new.cupo is distinct from old.cupo then raise exception using errcode='42501',message='No cambiar la identidad.'; end if;
    new.actualizado_en:=statement_timestamp();
  else raise exception using errcode='42501',message='Operación no permitida.';
  end if;
  return new;
end $function$;
revoke all on function private.proteger_reto_catalogo() from public,anon,authenticated,service_role;
create trigger proteger_reto_catalogo_productos before insert or update on public.reto_catalogo_productos for each row execute function private.proteger_reto_catalogo();
