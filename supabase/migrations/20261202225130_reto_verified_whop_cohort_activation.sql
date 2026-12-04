begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- Only the trusted server may complete this narrowly scoped transition after
-- live Whop proof. OAuth evidence is not itself a plan, sale or affiliation.
-- The definer bridge is needed solely to inspect the confirmed auth identity;
-- browsers receive no EXECUTE, table grants, or ability to choose an actor.
create function public.activar_reto_diciembre_con_whop_verificado(
 p_owner uuid,p_connection_revision integer,p_whop_user_id text,p_client_id text,p_issuer text
) returns text language plpgsql security definer set search_path='' as $$
declare c public.whop_single_affiliate_connections%rowtype; m text;
begin
 if p_owner is null or p_connection_revision is null or p_connection_revision not between 1 and 999999999
  or p_whop_user_id is null or p_whop_user_id !~ '^user_[A-Za-z0-9]{1,80}$'
  or p_client_id is null or p_client_id !~ '^app_[A-Za-z0-9]{1,80}$'
  or p_issuer is distinct from 'https://api.whop.com' then return 'denied';end if;
 perform 1 from public.perfiles where id=p_owner and estado='activa' and rol='alumna' for update;
 if not found then return 'denied';end if;
 perform 1 from auth.users where id=p_owner and email is not null and email_confirmed_at is not null
  and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=statement_timestamp()) for share;
 if not found then return 'denied';end if;
 perform 1 from public.reto_encuesta_respuestas e join public.reto_encuesta_versiones v
  on v.id=e.version_id and v.version=e.version and v.edicion=e.edicion and v.estado='publicada'
  where e.usuaria_id=p_owner and e.edicion='reto-diciembre-2026'
  and e.completado_at is not null and e.completado_at<=statement_timestamp() for share of e,v;
 if not found then return 'denied';end if;
 perform 1 from public.whop_oauth_verified_identities where owner_id=p_owner and whop_user_id=p_whop_user_id
  and issuer=p_issuer and client_id=p_client_id and revoked_at is null
  and verified_at<=statement_timestamp() and expires_at>statement_timestamp()
  and expires_at<=verified_at+interval '30 days' for share;
 if not found then return 'denied';end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_owner for share;
 if not found or c.revision<>p_connection_revision or c.state<>'revisada'
  or c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.whop_user_id<>p_whop_user_id
  or c.consent_version<>2 or c.code is null or c.reference is null
  or c.affiliate_id is null or c.reviewed_at is null then return 'stale';end if;
 perform 1 from public.catalogo_personal_aliases where owner_id=p_owner
  and muestra_publica and version_consentimiento_muestra=3
  and revision_muestra=c.showcase_revision and slug is not null for share;
 if not found then return 'stale';end if;
 select estado into m from public.reto_diciembre_membresias where usuaria_id=p_owner for update;
 if not found or m not in ('pendiente','aprobada') then return 'denied';end if;
 if m='pendiente' then
  update public.reto_diciembre_membresias set estado='aprobada',revisada_at=statement_timestamp()
   where usuaria_id=p_owner and estado='pendiente';
  if not found then return 'stale';end if;
 end if;
 return 'aprobada';
end $$;
revoke all on function public.activar_reto_diciembre_con_whop_verificado(uuid,integer,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.activar_reto_diciembre_con_whop_verificado(uuid,integer,text,text,text) to service_role;
comment on function public.activar_reto_diciembre_con_whop_verificado(uuid,integer,text,text,text) is
 'Server-only idempotent pending-to-approved Reto transition after current own OAuth and live Whop affiliation proof; never reinstates revoked membership or changes plans.';
commit;
