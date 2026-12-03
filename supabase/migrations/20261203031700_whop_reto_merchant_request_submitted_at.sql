-- New requests need an explicit submitted_at: the column is NOT NULL and has no default.
-- Keep the signature, SECURITY DEFINER, empty search_path and existing ACL intact.
-- No production rows are updated or submitted by this migration.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create or replace function public.request_whop_reto_merchant_approval(p_actor uuid,p_session uuid,p_expected integer,p_client_id text,p_whop_user_id text,p_code text,p_consent_version integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.whop_single_affiliate_connections%rowtype; uid text; muestra integer; rev integer; ref text; existed boolean;
begin
 if not coalesce(public.whop_reto_merchant_live_session(p_actor,p_session,'alumna'),false) or p_consent_version is distinct from 1
  or p_code is null or p_code !~ '^[A-Za-z0-9-]{1,80}$' or (p_expected is not null and p_expected not between 1 and 999999998)
 then return jsonb_build_object('status','denied');end if;
 uid:=public.whop_reto_merchant_owner_identity(p_actor,p_client_id);
 if uid is null or uid is distinct from p_whop_user_id then return jsonb_build_object('status','blocked');end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_actor for update; existed:=found;
 if (existed and (p_expected is null or c.revision<>p_expected or c.revision>=999999998)) or (not existed and p_expected is not null)
 then return jsonb_build_object('status','stale');end if;
 select revision_muestra into muestra from public.catalogo_personal_aliases where owner_id=p_actor and muestra_publica
  and version_consentimiento_muestra=3 and slug is not null for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_actor and estado in ('pendiente','aprobada') for share;
 if not found then return jsonb_build_object('status','blocked');end if;
 if existed and (c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.consent_version<>2 or c.state='revisada') then return jsonb_build_object('status','blocked');end if;
 if existed and c.state='pendiente' then
  if c.code is distinct from p_code or c.showcase_revision<>muestra or c.reference is null or c.affiliate_id is not null or c.whop_user_id is not null
   or c.proof_kind is not null or c.proof_product_id is not null or c.reviewed_at is not null or c.reviewed_by is not null
  then return jsonb_build_object('status','blocked');end if;
  rev:=c.revision;ref:=c.reference;
 else
  rev:=coalesce(c.revision,0)+1;ref:=p_code;
  if existed then
   update public.whop_single_affiliate_connections set code=p_code,reference=p_code,affiliate_id=null,whop_user_id=null,
    proof_kind=null,proof_product_id=null,showcase_revision=muestra,state='pendiente',revision=rev,submitted_at=statement_timestamp(),reviewed_at=null,reviewed_by=null
    where owner_id=p_actor and revision=p_expected and state in ('retirada','rechazada');
  else
   insert into public.whop_single_affiliate_connections(owner_id,seller_id,code,reference,showcase_revision,consent_version,state,revision,submitted_at)
    values(p_actor,'biz_wCQ2aqZn3wJXuV',p_code,p_code,muestra,2,'pendiente',rev,statement_timestamp()) on conflict(owner_id) do nothing;
  end if;
  if not found then return jsonb_build_object('status','stale');end if;
 end if;
 insert into public.whop_reto_merchant_requests(owner_id,seller_id,whop_user_id,client_id,code,reference,connection_revision,showcase_revision,consent_version)
 values(p_actor,'biz_wCQ2aqZn3wJXuV',uid,p_client_id,p_code,ref,rev,muestra,1)
 on conflict(owner_id) do update set whop_user_id=excluded.whop_user_id,client_id=excluded.client_id,code=excluded.code,reference=excluded.reference,
  connection_revision=excluded.connection_revision,showcase_revision=excluded.showcase_revision,consented_at=statement_timestamp();
 return jsonb_build_object('status','requested','revision',rev);
end $$;

commit;
