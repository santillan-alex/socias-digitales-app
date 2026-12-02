-- Commercial QA only: retain the original Alex pilot and isolate the explicitly
-- registered second test account from public rankings and production revenue.
-- No sale, ownership, affiliation or survey data is modified by this migration.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

lock table public.reto_business_sales in access exclusive mode;

do $baseline$
declare matches integer; old_name text; fn regprocedure;
begin
 if exists(select 1 from public.reto_business_sales where owner_id='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid) then
  raise exception 'Second QA already has sales; stop and review before reclassifying the account';
 end if;
 select count(*),min(c.conname::text) into matches,old_name
 from pg_constraint c
 where c.conrelid='public.reto_business_sales'::regclass and c.contype='c' and c.convalidated
 and position('is_test' in pg_get_constraintdef(c.oid))>0
 and position('owner_id' in pg_get_constraintdef(c.oid))>0
 and position('06bb7999-997b-49c8-ba80-b8d05bca4a84' in pg_get_constraintdef(c.oid))>0;
 if matches<>1 then raise exception 'Expected exactly one original QA sale-classification check, found %',matches;end if;
 if (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_eligible(uuid)')) is distinct from '22d9953d66cf0758433a0378bccff72d'
 or (select md5(p.prosrc) from pg_proc p where p.oid=to_regprocedure('public.reto_business_test_eligible(uuid)')) is distinct from 'bf343af583b5030f6eb2f95eac218463' then
  raise exception 'Reto business eligibility changed after review; stop before replacing it';
 end if;
 foreach fn in array array['public.reto_business_eligible(uuid)'::regprocedure,'public.reto_business_test_eligible(uuid)'::regprocedure] loop
  if exists(select 1 from pg_proc p where p.oid=fn and (p.prosecdef or p.provolatile<>'s' or pg_get_userbyid(p.proowner)<>'postgres'))
  or has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE')
  or not has_function_privilege('service_role',fn,'EXECUTE') then
   raise exception 'Unexpected eligibility function security or ACL';
  end if;
 end loop;
 execute format('alter table public.reto_business_sales drop constraint %I',old_name);
end $baseline$;

alter table public.reto_business_sales
 add constraint reto_business_sales_explicit_test_owner_check check (
  is_test=(owner_id in ('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid))
 );

create or replace function public.reto_business_eligible(p_owner uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_owner not in ('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid,'7113b596-5e18-4a72-822e-21b85d8c611c'::uuid) and exists (
  select 1 from public.perfiles p
  join public.reto_diciembre_membresias m on m.usuaria_id=p.id and m.estado='aprobada'
  join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.state='revisada'
  join public.whop_oauth_verified_identities i on i.owner_id=p.id and i.whop_user_id=c.whop_user_id
  where p.id=p_owner and p.rol='alumna' and p.estado='activa'
   and i.issuer='https://api.whop.com' and i.revoked_at is null
   and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
 );
$$;

-- Retain the pre-existing DB-only legacy fixture contract for Alex; application
-- access still requires verified OAuth for BOTH accounts. The new account has
-- no legacy exception: its DB test totals and manual submissions require the
-- very same cohort/identity/connection predicates as real business eligibility.
create or replace function public.reto_business_test_eligible(p_owner uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select (
  p_owner='06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
  and exists(select 1 from public.perfiles where id=p_owner and rol='alumna' and estado='activa')
 ) or (
  p_owner='7113b596-5e18-4a72-822e-21b85d8c611c'::uuid and exists (
   select 1 from public.perfiles p
   join public.reto_diciembre_membresias m on m.usuaria_id=p.id and m.estado='aprobada'
   join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.state='revisada'
   join public.whop_oauth_verified_identities i on i.owner_id=p.id and i.whop_user_id=c.whop_user_id
   where p.id=p_owner and p.rol='alumna' and p.estado='activa'
    and i.issuer='https://api.whop.com' and i.revoked_at is null
    and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
  )
 );
$$;

do $verify_acl$
declare fn regprocedure;
begin
 foreach fn in array array['public.reto_business_eligible(uuid)'::regprocedure,'public.reto_business_test_eligible(uuid)'::regprocedure] loop
  if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('authenticated',fn,'EXECUTE')
  or not has_function_privilege('service_role',fn,'EXECUTE') then
   raise exception 'Eligibility RPC privileges were not preserved';
  end if;
 end loop;
 if public.reto_business_eligible('06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid)
 or public.reto_business_eligible('7113b596-5e18-4a72-822e-21b85d8c611c'::uuid) then
  raise exception 'QA owner entered the production eligibility set';
 end if;
end $verify_acl$;
commit;
