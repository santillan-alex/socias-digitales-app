-- DRAFT ONLY; no migration applied. Alias does not enable commercial access.
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.catalogo_personal_aliases (
 slug text primary key,
 owner_id uuid unique references public.perfiles(id) on delete set null,
 consentimiento_publico boolean not null default false,
 revision integer not null default 1 check (revision between 1 and 999999999),
 constraint catalogo_personal_alias_valido check (
 length(slug) between 3 and 32 and slug~'^[a-z]+(-[a-z]+)*$'
 and slug not in ('admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www'))
);
alter table public.catalogo_personal_aliases enable row level security;
revoke all on table public.catalogo_personal_aliases from public,anon,authenticated,service_role;
grant select on table public.catalogo_personal_aliases to authenticated,service_role;
grant insert(slug,owner_id,consentimiento_publico),update(consentimiento_publico,revision) on table public.catalogo_personal_aliases to service_role;
create policy catalogo_personal_alias_propio on public.catalogo_personal_aliases for select to authenticated
 using(owner_id=(select auth.uid()) and coalesce((select auth.jwt()->>'is_anonymous'),'true')='false');
create function public.guardar_alias_catalogo_personal(p_actor uuid,p_alias text,p_consentimiento boolean,p_esperado integer)
returns text language plpgsql security invoker set search_path='' as $$
declare actual record; elegible boolean;
begin
 if p_actor is null or p_consentimiento is null or p_alias is null or length(p_alias) not between 3 and 32 or p_alias!~'^[a-z]+(-[a-z]+)*$'
 or (p_esperado is not null and p_esperado not between 1 and 999999999)
 or p_alias in ('admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www') then return 'no_disponible';end if;
 select exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin' and p.id<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
 and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada') or p.socias_farmaci_habilitada is true
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada is true)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) into elegible;
 select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor;
 if not found then
  if not elegible then return 'sin_acceso';end if;
  if p_esperado is not null then return 'conflicto';end if;
  insert into public.catalogo_personal_aliases(slug,owner_id,consentimiento_publico) values(p_alias,p_actor,p_consentimiento) on conflict do nothing;
  select slug,consentimiento_publico,revision into actual from public.catalogo_personal_aliases where owner_id=p_actor;
  if not found then return 'no_disponible';end if;
  if actual.slug=p_alias and actual.consentimiento_publico=p_consentimiento and actual.revision=1 then return 'guardado';end if;
  return 'conflicto';
 end if;
 if actual.slug<>p_alias then return 'conflicto';end if;
 if p_consentimiento and not elegible then return 'sin_acceso';end if;
 if p_esperado is null or actual.revision<>p_esperado then return 'conflicto';end if;
 if actual.consentimiento_publico=p_consentimiento then return 'guardado';end if;
 if actual.revision>=999999999 then return 'conflicto';end if;
 update public.catalogo_personal_aliases set consentimiento_publico=p_consentimiento,revision=revision+1 where owner_id=p_actor and slug=p_alias and revision=p_esperado;
 if found then return 'guardado';end if;
 return 'conflicto';
end $$;
revoke all on function public.guardar_alias_catalogo_personal(uuid,text,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.guardar_alias_catalogo_personal(uuid,text,boolean,integer) to service_role;

