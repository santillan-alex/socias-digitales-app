-- Existing product-only Reto proof may predate the account-wide approval
-- requirement. Reuse the original, exact consent and existing one-attempt
-- merchant audit, without rewriting the connection or any financial record.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

create or replace function public.whop_reto_merchant_request_context(p_owner uuid,p_expected integer,p_client_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid text;c public.whop_single_affiliate_connections%rowtype;request_revision integer;upgrade boolean:=false;
begin
 if p_expected is null or p_expected not between 1 and 999999998 then return null;end if;
 uid:=public.whop_reto_merchant_owner_identity(p_owner,p_client_id);if uid is null then return null;end if;
 select * into c from public.whop_single_affiliate_connections where owner_id=p_owner for share;
 if not found or c.seller_id<>'biz_wCQ2aqZn3wJXuV' or c.revision<>p_expected or c.consent_version<>2
  or c.code is null or c.reference is null then return null;end if;
 if c.state='pendiente' then
  if c.affiliate_id is not null or c.whop_user_id is not null or c.proof_kind is not null
   or c.proof_product_id is not null or c.reviewed_at is not null or c.reviewed_by is not null then return null;end if;
  request_revision:=c.revision;
 elsif c.state='revisada' then
  -- A single successful automatic review of the exact student request, not
  -- a manual review, a withdrawn/new request, a different subject, or a legacy
  -- general affiliate. The provider still independently verifies the proof
  -- and the merchant must explicitly claim and reserve the existing attempt.
  if c.revision<2 or c.proof_kind is distinct from 'product_affiliate'
   or c.affiliate_id is null or c.affiliate_id !~ '^apaf_[A-Za-z0-9]{1,80}$'
   or c.proof_product_id is null or c.proof_product_id !~ '^prod_[A-Za-z0-9]{1,80}$'
   or c.whop_user_id is distinct from uid or c.reviewed_by is not null
   or c.reviewed_at is null or c.reviewed_at<c.submitted_at then return null;end if;
  request_revision:=c.revision-1;
  upgrade:=true;
 else return null;
 end if;
 perform 1 from public.catalogo_personal_aliases where owner_id=p_owner and muestra_publica and version_consentimiento_muestra=3
  and revision_muestra=c.showcase_revision and slug is not null for share;
 if not found then return null;end if;
 perform 1 from public.reto_diciembre_membresias where usuaria_id=p_owner
  and (estado='aprobada' or (not upgrade and estado='pendiente')) for share;
 if not found then return null;end if;
 perform 1 from public.whop_reto_merchant_requests where owner_id=p_owner and seller_id=c.seller_id and client_id=p_client_id
  and whop_user_id=uid and code=c.code and reference=c.reference and consent_version=1
  and connection_revision=request_revision and showcase_revision=c.showcase_revision
  and (not upgrade or consented_at<=c.reviewed_at) for share;
 if not found or exists(select 1 from public.whop_single_affiliate_connections x where x.owner_id<>p_owner and x.seller_id=c.seller_id
  and x.state='revisada' and (lower(x.code)=lower(c.code) or x.whop_user_id=uid)) then return null;end if;
 return jsonb_build_object('user_id',uid,'code',c.code,'reference',c.reference,'showcase_revision',c.showcase_revision);
end $$;
-- CREATE OR REPLACE preserves ownership and ACL. The helper remains internal:
-- only the prior session-authenticated read/claim/confirm functions call it.
commit;
