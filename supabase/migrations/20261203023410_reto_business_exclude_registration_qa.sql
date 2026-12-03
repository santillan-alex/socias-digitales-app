-- A verified registration-only QA account must not enter financial rankings.
-- It is NOT a commercial test owner and remains ineligible for both ledgers.
-- Preserve the two existing commercial pilot classifications. No data changes.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
lock table public.reto_business_sales in share row exclusive mode;

do $baseline$
declare fn regprocedure;
begin
 if exists(select 1 from public.reto_business_sales where owner_id='e9dc8f9e-f5c4-47cd-9f15-50185a4bd743'::uuid) then
  raise exception 'Registration QA already has financial rows: stop and review without reclassifying';
 end if;
 if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_eligible(uuid)')) is distinct from 'f77f6b482a2fc380d40758b8b615c9b9'
 or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_test_eligible(uuid)')) is distinct from 'df989fc208f0369d4da99da4110e94f8'
 then raise exception 'Unexpected Reto eligibility function baseline';end if;
 foreach fn in array array['public.reto_business_eligible(uuid)'::regprocedure,'public.reto_business_test_eligible(uuid)'::regprocedure] loop
  if exists(select 1 from pg_proc p where p.oid=fn and (p.prosecdef or p.provolatile<>'s' or pg_get_userbyid(p.proowner)<>'postgres'))
  or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE')
  or not has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'Unexpected function ACL';end if;
 end loop;
end $baseline$;

create or replace function public.reto_business_eligible(p_owner uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_owner not in ('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid,'e9dc8f9e-f5c4-47cd-9f15-50185a4bd743'::uuid) and exists (
  select 1 from public.perfiles p
  join public.reto_diciembre_membresias m on m.usuaria_id=p.id and m.estado='aprobada'
  join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.state='revisada'
  join public.whop_oauth_verified_identities i on i.owner_id=p.id and i.whop_user_id=c.whop_user_id
  where p.id=p_owner and p.rol='alumna' and p.estado='activa'
   and i.issuer='https://api.whop.com' and i.revoked_at is null
   and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
 );
$$;

do $verify$
declare fn regprocedure;
begin
 if public.reto_business_eligible('e9dc8f9e-f5c4-47cd-9f15-50185a4bd743'::uuid)
 or public.reto_business_test_eligible('e9dc8f9e-f5c4-47cd-9f15-50185a4bd743'::uuid)
 or public.reto_business_eligible('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid)
 or public.reto_business_eligible('7113b596-5e18-4a72-822e-21b85d8c611c'::uuid)
 then raise exception 'QA financial eligibility mismatch';end if;
 foreach fn in array array['public.reto_business_eligible(uuid)'::regprocedure,'public.reto_business_test_eligible(uuid)'::regprocedure] loop
  if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE') or not has_function_privilege('service_role',fn,'EXECUTE')
  then raise exception 'Function ACL changed';end if;
 end loop;
end $verify$;
commit;
