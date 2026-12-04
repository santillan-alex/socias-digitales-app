-- Production-safe QA: all temporary evidence and test entries roll back.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$
declare
 actor uuid; learner constant uuid='06bb7999-997b-49c8-ba80-b8d05bca4a84';
 sale uuid=gen_random_uuid(); receipt text=encode(gen_random_bytes(32),'hex'); ref text=encode(gen_random_bytes(32),'hex'); key text;
 outcome text; total record; blocked boolean=false;
begin
 select id into actor from public.perfiles where rol='admin' and estado='activa' order by id limit 1;
 if actor is null then raise exception 'QA requires an existing active administrator';end if;
 if not public.reto_business_test_eligible(learner) then raise exception 'QA account unavailable';end if;
 key='reto-business/'||learner::text||'/'||sale::text||'/'||receipt||'.webp';
 -- Metadata exists only inside this rolled-back transaction, no object upload.
 insert into storage.objects(bucket_id,name) values('resultados',key);
 outcome=public.reto_business_submit_manual(learner,sale,'hotmart',ref,date '2026-12-02','ARS',170000,'ARS',17000,receipt,key);
 if outcome<>'pending' then raise exception 'Submission failed: %',outcome;end if;
 if not exists(select 1 from public.reto_business_sales where id=sale and is_test and revision=1) then raise exception 'Test isolation missing';end if;
 outcome=public.reto_business_submit_manual(learner,sale,'hotmart',ref,date '2026-12-02','ARS',170000,'ARS',17000,receipt,key);
 if outcome<>'pending' then raise exception 'Retry is not idempotent';end if;
 if public.reto_business_review_manual(learner,sale,1,'approved',ref,170000,'ARS',17000)<>'denied' then raise exception 'Learner can approve a sale';end if;
 outcome=public.reto_business_review_manual(actor,sale,1,'approved',ref,170000,'ARS',17000);
 if outcome<>'approved' then raise exception 'Approval failed: %',outcome;end if;
 select * into total from public.reto_business_test_totals(learner);
 if total.owner_id<>learner or total.gross_ars_minor<>'170000' or total.commission_ars_minor<>'17000' or total.unknown_commissions<>0 then raise exception 'Gross and commission projection does not reconcile';end if;
 if exists(select 1 from public.reto_business_totals() where owner_id=learner) then raise exception 'Test account entered the real ranking';end if;
 if public.reto_business_review_manual(actor,sale,1,'approved',ref,170000,'ARS',17000)<>'approved' then raise exception 'Approval retry failed';end if;
 if (select count(*) from public.reto_business_ledger where sale_id=sale)<>1 then raise exception 'Duplicate credit';end if;
 if public.reto_business_review_manual(actor,sale,1,'approved',ref,170001,'ARS',17000)<>'conflict' then raise exception 'Changed approval accepted';end if;
 if public.reto_business_review_manual(actor,sale,1,'reversed',null,null,null,null)<>'conflict' then raise exception 'Stale reversal accepted';end if;
 if public.reto_business_review_manual(actor,sale,2,'reversed',null,null,null,null)<>'reversed' then raise exception 'Reversal failed';end if;
 select * into total from public.reto_business_test_totals(learner);
 if total.gross_ars_minor<>'0' or total.commission_ars_minor<>'0' then raise exception 'Reversal does not reconcile';end if;
 begin update public.reto_business_ledger set gross_ars_minor=0 where sale_id=sale;exception when others then blocked=true;end;
 if not blocked then raise exception 'History is not append-only';end if;
end $$;
set local role anon;
do $$
declare blocked boolean=false;
begin
 begin perform 1 from public.reto_business_sales;exception when insufficient_privilege then blocked=true;end;
 if not blocked then raise exception 'Anonymous sales access';end if;
end $$;
reset role;
rollback;
