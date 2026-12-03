-- Allow the second specifically authorized administrator to operate only the
-- existing synthetic demo. Preserve its singleton state and existing RPC ACL.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create or replace function public.reto_envio_demo_flor_role(p_actor uuid,p_session uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare r text;
begin
 r:=case when p_actor='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726'::uuid then 'alumna'
         when p_actor in ('37cde110-6dc0-457f-adf2-aca62746788f'::uuid,'4b07d2d8-c1e7-4663-8403-ff08c738fc55'::uuid) then 'admin' else null end;
 if r is null or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,r),false) then return null;end if;
 if r='alumna' and not exists(select 1 from auth.users where id=p_actor and lower(email)='herramientas@mujerblack.com') then return null;end if;
 return r;
end $$;
revoke all on function public.reto_envio_demo_flor_role(uuid,uuid) from public,anon,authenticated,service_role;
commit;
