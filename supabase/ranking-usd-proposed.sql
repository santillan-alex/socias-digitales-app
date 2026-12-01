-- Proposed additive migration; do not apply without isolated QA and review.
-- No legacy points conversion, no seeds, no existing rows or grants modified.
set local lock_timeout='2s';
set local statement_timeout='30s';

-- Reuse the existing private Results bucket; require that it stays private.
do $$ begin
 if not exists(select 1 from storage.buckets where id='resultados' and public=false) then
  raise exception 'Expected existing private resultados bucket';
 end if;
end $$;
-- Only the new ranking prefix is affected; existing proof keys and grants stay intact.
create policy "ranking USD proof service only" on storage.objects
as restrictive for all to anon,authenticated
using (bucket_id <> 'resultados' or name not like 'ranking-usd/%')
with check (bucket_id <> 'resultados' or name not like 'ranking-usd/%');

create table public.ranking_usd_commissions (
 id uuid primary key,
 owner_id uuid not null,
 issuer text not null check (issuer ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
 commission_date date not null,
 reference_digest text not null unique check(reference_digest ~ '^[a-f0-9]{64}$'),
 receipt_digest text not null unique check(receipt_digest ~ '^[a-f0-9]{64}$'),
 proof_key text not null unique,
 claimed_usd_cents bigint not null check(claimed_usd_cents between 1 and 100000000000),
 verified_usd_cents bigint check(verified_usd_cents between 1 and 100000000000),
 state text not null default 'pending' check(state in ('pending','approved','rejected','reversed')),
 submitted_at timestamptz not null default now(),
 check (proof_key='ranking-usd/'||owner_id::text||'/'||id::text||'/'||receipt_digest||'.webp'),
 check ((state in ('approved','reversed'))=(verified_usd_cents is not null))
);
create table public.ranking_usd_ledger (
 commission_id uuid not null references public.ranking_usd_commissions(id) on delete restrict,
 action text not null check(action in ('approved','rejected','reversed')),
 actor_id uuid not null,
 delta_hundredths bigint not null check(delta_hundredths between -100000000000 and 100000000000),
 reviewed_at timestamptz not null default now(),
 primary key(commission_id,action),
 check((action='approved' and delta_hundredths>0) or (action='reversed' and delta_hundredths<0) or (action='rejected' and delta_hundredths=0))
);
create index ranking_usd_owner_idx on public.ranking_usd_commissions(owner_id);
alter table public.ranking_usd_commissions enable row level security;
alter table public.ranking_usd_ledger enable row level security;
revoke all on public.ranking_usd_commissions,public.ranking_usd_ledger from public,anon,authenticated,service_role;
grant select,insert,update(state,verified_usd_cents) on public.ranking_usd_commissions to service_role;
grant select,insert on public.ranking_usd_ledger to service_role;

-- Exact active cohort union, separate from all other module permissions.
create function public.ranking_usd_eligible(p_actor uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.perfiles p
 where p.id=p_actor and p.id<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid
 and p.estado='activa' and p.rol<>'admin' and (
 p.tipo_usuario='socia' or (p.desafio_socias_habilitada and p.desafio_socias_estado='habilitada')
 or p.socias_farmaci_habilitada
 or exists(select 1 from public.accesos_afiliadas a where a.usuaria_id=p.id and a.habilitada)
 or exists(select 1 from public.reto_diciembre_membresias r where r.usuaria_id=p.id and r.estado='aprobada')
 ));
$$;
revoke all on function public.ranking_usd_eligible(uuid) from public,anon,authenticated,service_role;
grant execute on function public.ranking_usd_eligible(uuid) to service_role;

create function public.ranking_usd_submit(p_actor uuid,p_id uuid,p_commission_date date,p_issuer text,p_reference_digest text,p_receipt_digest text,p_proof_key text,p_claimed_usd_cents bigint) returns text
language plpgsql security invoker set search_path='' as $$
declare saved public.ranking_usd_commissions%rowtype;
begin
 if not public.ranking_usd_eligible(p_actor) then return 'denied'; end if;
 if p_id is null or p_commission_date is null or p_commission_date>(now() at time zone 'America/Argentina/Buenos_Aires')::date
 or p_commission_date<'2026-12-01'::date or p_issuer is null or p_issuer !~ '^[a-z0-9][a-z0-9_-]{0,59}$'
 or p_reference_digest is null or p_reference_digest !~ '^[a-f0-9]{64}$'
 or p_receipt_digest is null or p_receipt_digest !~ '^[a-f0-9]{64}$'
 or p_proof_key is distinct from ('ranking-usd/'||p_actor::text||'/'||p_id::text||'/'||p_receipt_digest||'.webp')
 or p_claimed_usd_cents is null or p_claimed_usd_cents not between 1 and 100000000000 then return 'invalid'; end if;
 select * into saved from public.ranking_usd_commissions where id=p_id;
 if found then return case when saved.owner_id=p_actor and saved.issuer=p_issuer and saved.commission_date=p_commission_date
 and saved.reference_digest=p_reference_digest and saved.receipt_digest=p_receipt_digest and saved.proof_key=p_proof_key
 and saved.claimed_usd_cents=p_claimed_usd_cents then saved.state else 'conflict' end; end if;
 -- Exact known legacy digest collision only; no semantic conversion/backfill.
 if exists(select 1 from public.ranking_december_sales where receipt_digest=p_receipt_digest) then return 'duplicate'; end if;
 if not exists(select 1 from storage.objects where bucket_id='resultados' and name=p_proof_key) then return 'invalid'; end if;
 insert into public.ranking_usd_commissions(id,owner_id,issuer,commission_date,reference_digest,receipt_digest,proof_key,claimed_usd_cents)
 values(p_id,p_actor,p_issuer,p_commission_date,p_reference_digest,p_receipt_digest,p_proof_key,p_claimed_usd_cents) on conflict do nothing;
 select * into saved from public.ranking_usd_commissions where id=p_id;
 if not found then return 'duplicate'; end if;
 return case when saved.owner_id=p_actor and saved.issuer=p_issuer and saved.commission_date=p_commission_date
 and saved.reference_digest=p_reference_digest and saved.receipt_digest=p_receipt_digest and saved.proof_key=p_proof_key
 and saved.claimed_usd_cents=p_claimed_usd_cents then saved.state else 'conflict' end;
end $$;
revoke all on function public.ranking_usd_submit(uuid,uuid,date,text,text,text,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.ranking_usd_submit(uuid,uuid,date,text,text,text,text,bigint) to service_role;

create function public.ranking_usd_review(p_actor uuid,p_id uuid,p_action text,p_verified_usd_cents bigint) returns text
language plpgsql security invoker set search_path='' as $$
declare saved public.ranking_usd_commissions%rowtype; points bigint;
begin
 if not exists(select 1 from public.perfiles where id=p_actor and rol='admin' and estado='activa') then return 'denied'; end if;
 if p_action is null or p_action not in ('approved','rejected','reversed') or
 (p_action='approved' and (p_verified_usd_cents is null or p_verified_usd_cents not between 1 and 100000000000)) or
 (p_action<>'approved' and p_verified_usd_cents is not null) then return 'invalid'; end if;
 select * into saved from public.ranking_usd_commissions where id=p_id for update;
 if not found then return 'invalid'; end if;
 if saved.state=p_action then
 return case when p_action<>'approved' or saved.verified_usd_cents=p_verified_usd_cents then saved.state else 'conflict' end;
 end if;
 if p_action='reversed' then
 if saved.state<>'approved' then return 'conflict'; end if;
 select -delta_hundredths into points from public.ranking_usd_ledger where commission_id=p_id and action='approved';
 if not found or points<>-saved.verified_usd_cents then return 'conflict'; end if;
 else
 if saved.state<>'pending' then return 'conflict'; end if;
 points:=0;
 if p_action='approved' then
 if not public.ranking_usd_eligible(saved.owner_id) then return 'denied'; end if;
 if not exists(select 1 from storage.objects where bucket_id='resultados' and name=saved.proof_key)
 or exists(select 1 from public.ranking_december_sales where receipt_digest=saved.receipt_digest) then return 'conflict'; end if;
 -- USD cents equal hundredths of a point, no currency conversion or rounding.
 points:=p_verified_usd_cents;
 end if;
 end if;
 insert into public.ranking_usd_ledger(commission_id,action,actor_id,delta_hundredths) values(p_id,p_action,p_actor,points);
 update public.ranking_usd_commissions set state=p_action,verified_usd_cents=case when p_action='approved' then p_verified_usd_cents else saved.verified_usd_cents end where id=p_id;
 return p_action;
end $$;
revoke all on function public.ranking_usd_review(uuid,uuid,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.ranking_usd_review(uuid,uuid,text,bigint) to service_role;

create function public.ranking_usd_totals() returns table(owner_id uuid,points text)
language sql stable security invoker set search_path='' as $$
 select c.owner_id,sum(l.delta_hundredths)::text
 from public.ranking_usd_commissions c join public.ranking_usd_ledger l on l.commission_id=c.id
 group by c.owner_id;
$$;
revoke all on function public.ranking_usd_totals() from public,anon,authenticated,service_role;
grant execute on function public.ranking_usd_totals() to service_role;
