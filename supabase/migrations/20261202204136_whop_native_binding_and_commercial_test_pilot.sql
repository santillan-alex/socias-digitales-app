-- Native Whop product-affiliate proof and a separately gated commercial test pilot.
-- Generated with official Supabase CLI v3.5.0; reviewed against production on 2026-12-02.
-- No remote changes are performed by generating this file.
-- Apply only after disabling/draining positive commercial writers and reviewing this transaction.
-- RPC replacements come from the live definitions below: only the fixed QA veto is removed.
-- Existing Farmasi/cohort eligibility, owner bindings, CAS, grants, RLS and ranking remain intact.
-- The server-only QA allowlist must be enabled separately for the exact known test account.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
-- Serialize this migration/rehearsal; exact baseline hashes detect independently changed RPCs.
select pg_advisory_xact_lock(hashtextextended('socias.whop.native-binding-commercial-pilot.20261202',0));
lock table public.perfiles, public.accesos_afiliadas, public.reto_diciembre_membresias,
 public.catalogo_personal_aliases, public.whop_single_affiliate_connections
 in share row exclusive mode;

do $function_baseline$
begin
 if md5(pg_get_functiondef(to_regprocedure('public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)')::oid))
    is distinct from 'b809453f117050a3b0a687fa7cdadf45'
 or md5(pg_get_functiondef(to_regprocedure('public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)')::oid))
    is distinct from '65d4b6d4e61877224cf71521822fe485'
 then raise exception 'Catalog RPC definitions changed after review; stop and review the concurrent change'; end if;
 if exists (
  select 1 from pg_proc p where p.oid in (
   to_regprocedure('public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)')::oid,
   to_regprocedure('public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)')::oid
  ) and (p.prosecdef or pg_get_userbyid(p.proowner) <> 'postgres')
 ) then raise exception 'Catalog RPC security or ownership changed after review'; end if;
end $function_baseline$;

do $qa_privileges$
begin
 if has_function_privilege('anon','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or has_function_privilege('anon','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 then raise exception 'Commercial RPC privileges changed; stop before applying the QA adjustment'; end if;
end $qa_privileges$;

alter table public.whop_single_affiliate_connections
 add column proof_kind text,
 add column proof_product_id text;

do $proof$
declare matches integer; old_name text;
begin
 select count(*),min(c.conname::text)
 into matches,old_name
 from pg_constraint c
 where c.conrelid='public.whop_single_affiliate_connections'::regclass
 and c.contype='c'
 and position('affiliate_id' in pg_get_constraintdef(c.oid))>0
 and position('whop_user_id' in pg_get_constraintdef(c.oid))>0
 and position('revisada' in pg_get_constraintdef(c.oid))>0
 and position('^aff_' in pg_get_constraintdef(c.oid))>0;
 if matches<>1 then raise exception 'Expected exactly one legacy affiliate proof check, found %',matches; end if;
 execute format('alter table public.whop_single_affiliate_connections drop constraint %I',old_name);
end $proof$;

update public.whop_single_affiliate_connections
 set proof_kind='legacy_affiliate'
 where state='revisada' and affiliate_id~'^aff_[A-Za-z0-9]{1,80}$';

alter table public.whop_single_affiliate_connections
 add constraint whop_single_affiliate_typed_proof_check check (
  case when state='revisada' then
   whop_user_id is not null and whop_user_id~'^user_[A-Za-z0-9]{1,80}$'
   and proof_kind is not null
   and affiliate_id is not null
   and (
    (proof_kind='legacy_affiliate'
     and affiliate_id~'^aff_[A-Za-z0-9]{1,80}$'
     and proof_product_id is null)
    or
    (proof_kind='product_affiliate'
     and affiliate_id~'^apaf_[A-Za-z0-9]{1,80}$'
     and proof_product_id is not null
     and proof_product_id~'^prod_[A-Za-z0-9]{1,80}$')
   )
  else affiliate_id is null and whop_user_id is null
   and proof_kind is null and proof_product_id is null
  end
 );

grant insert(proof_kind,proof_product_id),update(proof_kind,proof_product_id)
 on public.whop_single_affiliate_connections to service_role;
-- Existing RLS, ownership, consent, CAS revisions and unique seller/user/code/proof
-- indexes stay unchanged. No grants for public, anon or authenticated are added.

CREATE OR REPLACE FUNCTION public.guardar_alias_catalogo_personal(p_actor uuid, p_alias text, p_consentimiento boolean, p_esperado integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare actual record; elegible boolean;
begin
 if p_actor is null or p_consentimiento is null or p_alias is null or length(p_alias) not between 3 and 32 or p_alias!~'^[a-z]+(-[a-z]+)*$'
 or (p_esperado is not null and p_esperado not between 1 and 999999999)
 or p_alias in ('admin','api','app','catalogo','catalogos','checkout','comprar','contacto','desafio','farmasi','flor','inicio','login','logout','mujerblack','perfil','registro','reto','socias','soporte','ventas','whop','www') then return 'no_disponible';end if;
 select exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin' 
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
end $function$;

CREATE OR REPLACE FUNCTION public.guardar_muestra_catalogo_personal(p_actor uuid, p_publica boolean, p_revision integer, p_consent_version integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
begin
 if p_actor is null or p_publica is null or p_revision is null or p_revision not between 1 and 999999998 or p_consent_version is distinct from 3 then return 'conflicto';end if;
 if p_publica and not exists(select 1 from public.perfiles p where p.id=p_actor and p.estado='activa' and p.rol<>'admin'
 
 and exists(select 1 from public.bienvenida_perfiles b where b.usuaria_id=p_actor and b.completado_at is not null)
 and (p.tipo_usuario='socia' or (p.desafio_socias_habilitada is true and p.desafio_socias_estado='habilitada') or p.socias_farmaci_habilitada is true
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p_actor and a.habilitada)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p_actor and r.estado='aprobada'))) then return 'sin_acceso';end if;
 update public.catalogo_personal_aliases set muestra_publica=p_publica,version_consentimiento_muestra=3,revision_muestra=revision_muestra+1
 where owner_id=p_actor and revision_muestra=p_revision and muestra_publica is distinct from p_publica;
 if found then return 'guardado';end if;
 return 'conflicto';
end $function$;

do $qa_privileges$
begin
 if has_function_privilege('anon','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or has_function_privilege('anon','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.guardar_alias_catalogo_personal(uuid,text,boolean,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.guardar_muestra_catalogo_personal(uuid,boolean,integer,integer)','EXECUTE')
 then raise exception 'Commercial RPC privileges changed; stop before applying the QA adjustment'; end if;
end $qa_privileges$;

commit;

