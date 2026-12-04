-- One synthetic teaching order shared by two exact authenticated identities.
-- No sales, fulfillment, payments, receipt bytes, PII or provider operations.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table public.reto_demo_envios_flor(
 singleton boolean primary key default true check(singleton),
 estado text not null check(estado in('recibido','envio_pago_informado','preparando')),
 revision integer not null check(revision between 0 and 999999999),
 last_action text check(last_action in('informar','preparar','reset')),
 actor_role text check(actor_role in('alumna','admin')),
 check((revision=0 and estado='recibido' and last_action is null and actor_role is null) or
 (revision>0 and last_action is not null and actor_role is not null and
 ((last_action='informar' and estado='envio_pago_informado' and actor_role='alumna') or
 (last_action='preparar' and estado='preparando' and actor_role='admin') or
 (last_action='reset' and estado='recibido'))))
);
alter table public.reto_demo_envios_flor enable row level security;
revoke all on public.reto_demo_envios_flor from public,anon,authenticated,service_role;
insert into public.reto_demo_envios_flor(singleton,estado,revision,last_action,actor_role) values(true,'recibido',0,null,null);

create function public.reto_envio_demo_flor_role(p_actor uuid,p_session uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare r text;
begin
 r:=case when p_actor='f92cf1e6-9c1e-4f8e-a8f4-a3f1161a5726'::uuid then 'alumna'
         when p_actor='37cde110-6dc0-457f-adf2-aca62746788f'::uuid then 'admin' else null end;
 if r is null or not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,r),false) then return null;end if;
 if r='alumna' and not exists(select 1 from auth.users where id=p_actor and lower(email)='herramientas@mujerblack.com') then return null;end if;
 return r;
end $$;
create function public.leer_reto_envio_demo_flor(p_actor uuid,p_session uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r text;d public.reto_demo_envios_flor%rowtype;
begin
 r:=public.reto_envio_demo_flor_role(p_actor,p_session);
 if r is null then return jsonb_build_object('status','denied');end if;
 select * into d from public.reto_demo_envios_flor where singleton;
 if not found then return jsonb_build_object('status','unavailable');end if;
 return jsonb_build_object('status','ready','role',r,'estado',d.estado,'revision',d.revision);
end $$;
create function public.actualizar_reto_envio_demo_flor(p_actor uuid,p_session uuid,p_revision integer,p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r text;d public.reto_demo_envios_flor%rowtype;s text;
begin
 r:=public.reto_envio_demo_flor_role(p_actor,p_session);
 if r is null then return jsonb_build_object('status','denied');end if;
 if p_revision is null or p_revision not between 0 and 999999998 or p_action is null or p_action not in('informar','preparar','reset') then return jsonb_build_object('status','invalid');end if;
 if (p_action='informar' and r<>'alumna') or (p_action='preparar' and r<>'admin') then return jsonb_build_object('status','denied');end if;
 select * into d from public.reto_demo_envios_flor where singleton for update;
 if not found then return jsonb_build_object('status','unavailable');end if;
 if public.reto_envio_demo_flor_role(p_actor,p_session) is distinct from r then return jsonb_build_object('status','denied');end if;
 if d.revision<>p_revision then
  if d.revision=p_revision+1 and d.last_action=p_action and d.actor_role=r then
   return jsonb_build_object('status','ready','role',r,'estado',d.estado,'revision',d.revision);
  end if;
  return jsonb_build_object('status','stale');
 end if;
 s:=case when p_action='reset' then 'recibido'
 when p_action='informar' and d.estado='recibido' then 'envio_pago_informado'
 when p_action='preparar' and d.estado='envio_pago_informado' then 'preparando' else null end;
 if s is null then return jsonb_build_object('status','transition');end if;
 update public.reto_demo_envios_flor set estado=s,revision=revision+1,last_action=p_action,actor_role=r where singleton and revision=p_revision returning * into d;
 if not found then return jsonb_build_object('status','stale');end if;
 return jsonb_build_object('status','ready','role',r,'estado',d.estado,'revision',d.revision);
end $$;

revoke all on function public.reto_envio_demo_flor_role(uuid,uuid),public.leer_reto_envio_demo_flor(uuid,uuid),public.actualizar_reto_envio_demo_flor(uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.leer_reto_envio_demo_flor(uuid,uuid),public.actualizar_reto_envio_demo_flor(uuid,uuid,integer,text) to service_role;
commit;
