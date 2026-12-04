-- QA ONLY. Run as one transaction in the existing project after review.
-- DML and assertions only: no DDL, no grants, no roles/users created, no COMMIT.
-- Writes affect only the explicitly authorized Alex Prueba UUID and roll back.
-- The second JWT subject is a synthetic UUID; no real learner is read or changed.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

do $qa_init$
declare
 qa constant uuid:='06bb7999-997b-49c8-ba80-b8d05bca4a84';
 v public.reto_encuesta_versiones%rowtype;
 original_profile jsonb; original_welcome jsonb; current_profile jsonb; current_welcome jsonb;
 original_membership text; current_membership text;
 row_before jsonb; row_after jsonb; result text; immutable_rejected boolean:=false;
begin
 select to_jsonb(p) into original_profile from public.perfiles p where p.id=qa and p.rol<>'admin' and p.estado='activa' for update;
 if original_profile is null then raise exception 'QA account is missing or not an active non-admin; stop';end if;
 select to_jsonb(b) into original_welcome from public.bienvenida_perfiles b where b.usuaria_id=qa;
 select estado into original_membership from public.reto_diciembre_membresias where usuaria_id=qa;
 if original_membership='revocada' then raise exception 'QA cohort is revoked; do not change access for this test';end if;
 select * into v from public.reto_encuesta_versiones where edicion='reto-diciembre-2026' and estado='publicada' and activa;
 if not found or v.definicion->'preguntas'->0->>'id'<>'nombre' then raise exception 'Expected published survey with nombre first; stop';end if;

 -- A currently published definition must reject mutation. Even if its guard
 -- were broken, the synthetic error rolls back this subtransaction first.
 begin
  update public.reto_encuesta_versiones set definicion=jsonb_set(definicion,'{titulo}','"QA mutation must be blocked"'::jsonb) where id=v.id;
  raise exception using errcode='ZQ001',message='QA rollback of unexpected published mutation';
 exception
  when sqlstate 'ZQ001' then immutable_rejected:=false;
  when raise_exception then
   if sqlerrm<>'A published survey definition is immutable' then raise;end if;
   immutable_rejected:=true;
 end;
 if not immutable_rejected then raise exception 'Published version guard did not reject a definition change';end if;

 -- Reset only this authorized QA response inside the transaction, so one
 -- first-time initialization is tested even if QA had an earlier response.
 delete from public.reto_encuesta_respuestas where usuaria_id=qa and edicion='reto-diciembre-2026';
 result:=public.guardar_encuesta_reto(qa,v.id,null,'{"nombre":"QA Integración"}'::jsonb,array['nombre'],array[]::text[],false);
 if result<>'guardado' then raise exception 'First QA initialization failed: %',result;end if;
 select to_jsonb(r) into row_before from public.reto_encuesta_respuestas r where r.usuaria_id=qa and r.edicion='reto-diciembre-2026';
 if row_before is null or (row_before->>'revision')::integer<>1 or row_before->>'version_id'<>v.id::text or row_before->'completado_at'<>'null'::jsonb then raise exception 'First QA readback is not the expected incomplete revision';end if;
 result:=public.guardar_encuesta_reto(qa,v.id,null,'{"nombre":"QA duplicate"}'::jsonb,array['nombre'],array[]::text[],false);
 if result<>'conflicto' then raise exception 'Duplicate first initialization did not conflict';end if;
 result:=public.guardar_encuesta_reto(qa,v.id,2,'{"nombre":"QA stale"}'::jsonb,array['nombre'],array[]::text[],false);
 if result<>'conflicto' then raise exception 'Stale expected revision did not conflict';end if;
 select to_jsonb(r) into row_after from public.reto_encuesta_respuestas r where r.usuaria_id=qa and r.edicion='reto-diciembre-2026';
 if row_after is distinct from row_before then raise exception 'A conflicting write changed the QA response';end if;
 result:=public.guardar_encuesta_reto(qa,v.id,1,'{"nombre":"QA Integración","whatsapp":"+549111111111"}'::jsonb,array['nombre','whatsapp'],array[]::text[],false);
 if result<>'guardado' then raise exception 'Valid expected revision did not save';end if;
 if not exists(select 1 from public.reto_encuesta_respuestas where usuaria_id=qa and edicion='reto-diciembre-2026' and revision=2 and version_id=v.id and completado_at is null) then raise exception 'CAS readback is invalid';end if;

 select to_jsonb(p) into current_profile from public.perfiles p where p.id=qa;
 select to_jsonb(b) into current_welcome from public.bienvenida_perfiles b where b.usuaria_id=qa;
 if original_profile is distinct from current_profile or original_welcome is distinct from current_welcome then raise exception 'The Reto RPC changed global profile/welcome data';end if;
 select estado into current_membership from public.reto_diciembre_membresias where usuaria_id=qa;
 if current_membership is distinct from coalesce(original_membership,'pendiente') then raise exception 'The survey changed or approved cohort access';end if;
end $qa_init$;

select set_config('request.jwt.claims','{"sub":"06bb7999-997b-49c8-ba80-b8d05bca4a84","role":"authenticated","is_anonymous":false}',true);
select set_config('request.jwt.claim.sub','06bb7999-997b-49c8-ba80-b8d05bca4a84',true);
set local role authenticated;
do $qa_own_rls$
declare n integer;
begin
 select count(*) into n from public.reto_encuesta_respuestas where usuaria_id='06bb7999-997b-49c8-ba80-b8d05bca4a84' and edicion='reto-diciembre-2026';
 if n<>1 then raise exception 'Authenticated QA owner cannot read its one response';end if;
 if has_table_privilege(current_user,'public.reto_encuesta_respuestas','INSERT') or has_table_privilege(current_user,'public.reto_encuesta_respuestas','UPDATE') or has_table_privilege(current_user,'public.reto_encuesta_respuestas','DELETE') then raise exception 'Owner has an unexpected direct write grant';end if;
 if has_function_privilege(current_user,'public.guardar_encuesta_reto(uuid,uuid,integer,jsonb,text[],text[],boolean)','EXECUTE') or has_function_privilege(current_user,'public.editar_version_encuesta_reto(uuid,uuid,integer,jsonb,boolean)','EXECUTE') then raise exception 'Owner has an unexpected service RPC grant';end if;
 if exists(select 1 from public.reto_encuesta_versiones where estado='borrador') then raise exception 'Owner can read an admin draft';end if;
end $qa_own_rls$;
reset role;

select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000099","role":"authenticated","is_anonymous":false}',true);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000099',true);
set local role authenticated;
do $qa_other_rls$
begin
 if exists(select 1 from public.reto_encuesta_respuestas where usuaria_id='06bb7999-997b-49c8-ba80-b8d05bca4a84') then raise exception 'A different authenticated subject can read the QA response';end if;
end $qa_other_rls$;
reset role;

select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
set local role anon;
do $qa_anon_rls$
declare denied boolean:=false;
begin
 begin perform 1 from public.reto_encuesta_respuestas limit 1;
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Anonymous read of responses was not denied';end if;
 denied:=false;
 begin perform 1 from public.reto_encuesta_versiones limit 1;
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Anonymous read of definitions was not denied';end if;
 if has_function_privilege(current_user,'public.guardar_encuesta_reto(uuid,uuid,integer,jsonb,text[],text[],boolean)','EXECUTE') then raise exception 'Anonymous has an unexpected RPC grant';end if;
end $qa_anon_rls$;
reset role;

-- Restore every QA row/answer/membership and all transaction-local JWT settings.
rollback;
