-- Safe to run after applying the explicit second-test-account migration.
-- No affiliation, identity, cohort, profile or payment is synthesized. Temporary
-- manual receipt metadata and rows, when used, are always in a rollback.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $qa$
declare
 actor uuid;
 first_qa constant uuid='06bb7999-997b-49c8-ba80-b8d05bca4a84';
 second_qa constant uuid='7113b596-5e18-4a72-822e-21b85d8c611c';
 sale uuid=gen_random_uuid(); receipt text=encode(gen_random_bytes(32),'hex'); ref text=encode(gen_random_bytes(32),'hex'); proof text;
 real_qa_proof boolean; denied boolean=false; outcome text; before_count bigint; total record;
begin
 if not exists(select 1 from public.perfiles where id=second_qa and rol='alumna' and estado='activa') then raise exception 'Expected registered active second QA';end if;
 if public.reto_business_eligible(first_qa) or public.reto_business_eligible(second_qa) then raise exception 'A QA account became production eligible';end if;
 if exists(select 1 from public.reto_business_totals() where owner_id in (first_qa,second_qa))
 or exists(select 1 from public.reto_business_totals(first_qa)) or exists(select 1 from public.reto_business_totals(second_qa)) then
  raise exception 'A QA account entered the real totals or ranking';end if;
 if not public.reto_business_test_eligible(first_qa) then raise exception 'Original Alex test access regressed';end if;
 select exists(
  select 1 from public.perfiles p join public.reto_diciembre_membresias m on m.usuaria_id=p.id and m.estado='aprobada'
  join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.state='revisada'
  join public.whop_oauth_verified_identities i on i.owner_id=p.id and i.whop_user_id=c.whop_user_id
  where p.id=second_qa and p.rol='alumna' and p.estado='activa' and i.issuer='https://api.whop.com'
   and i.revoked_at is null and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
 ) into real_qa_proof;
 if public.reto_business_test_eligible(second_qa) is distinct from real_qa_proof then raise exception 'Second QA proof requirement does not match real eligibility';end if;
 proof='reto-business/'||second_qa::text||'/'||sale::text||'/'||receipt||'.webp';
 -- A QA row can never be inserted as a real sale, irrespective of access.
 begin
  insert into public.reto_business_sales(id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,receipt_digest,proof_key)
  values(sale,second_qa,'manual',false,'hotmart',ref,date '2026-12-02','ARS',170000,receipt,proof);
 exception when check_violation then denied=true;
 end;
 if not denied then raise exception 'Second QA could be persisted as a production sale';end if;
 if not real_qa_proof then
  if public.reto_business_submit_manual(second_qa,sale,'hotmart',ref,date '2026-12-02','ARS',170000,null,null,receipt,proof)<>'denied'
  or exists(select 1 from public.reto_business_test_totals(second_qa)) then raise exception 'Unverified QA could access test business totals or write';end if;
  -- Even direct service insertion must classify the immutable sale as test.
  insert into public.reto_business_sales(id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,receipt_digest,proof_key)
  values(sale,second_qa,'manual',true,'hotmart',ref,date '2026-12-02','ARS',170000,receipt,proof);
  if not exists(select 1 from public.reto_business_sales where id=sale and is_test) then raise exception 'Test tagging failed';end if;
 else
  -- Run again after the actual new account has proved ownership and affiliation.
  -- Test the normal manual approval and reversal with temporary metadata only.
  select id into actor from public.perfiles where rol='admin' and estado='activa' order by id limit 1;
  if actor is null then raise exception 'Existing active administrator required';end if;
  select * into total from public.reto_business_test_totals(second_qa);
  before_count=total.gross_ars_minor::bigint;
  insert into storage.objects(bucket_id,name) values('resultados',proof);
  outcome=public.reto_business_submit_manual(second_qa,sale,'hotmart',ref,date '2026-12-02','ARS',170000,'ARS',17000,receipt,proof);
  if outcome<>'pending' or not exists(select 1 from public.reto_business_sales where id=sale and is_test and revision=1) then raise exception 'Verified QA submission failed';end if;
  if public.reto_business_review_manual(actor,sale,1,'approved',ref,170000,'ARS',17000)<>'approved' then raise exception 'Test approval failed';end if;
  select * into total from public.reto_business_test_totals(second_qa);
  if total.gross_ars_minor::bigint<>before_count+170000 then raise exception 'Test totals did not reconcile';end if;
  if exists(select 1 from public.reto_business_totals() where owner_id in (first_qa,second_qa)) then raise exception 'QA approval contaminated real ranking';end if;
  if public.reto_business_review_manual(actor,sale,2,'reversed',null,null,null,null)<>'reversed' then raise exception 'Test reversal failed';end if;
  select * into total from public.reto_business_test_totals(second_qa);
  if total.gross_ars_minor::bigint<>before_count then raise exception 'Test reversal did not reconcile';end if;
 end if;
end $qa$;
set local role anon;
do $acl$
declare denied boolean=false;
begin
 begin perform public.reto_business_test_eligible('7113b596-5e18-4a72-822e-21b85d8c611c'::uuid);exception when insufficient_privilege then denied=true;end;
 if not denied then raise exception 'Anonymous eligibility execution was enabled';end if;
end $acl$;
reset role;
rollback;
select 'Second QA isolation checks passed; every test write rolled back' as result;
