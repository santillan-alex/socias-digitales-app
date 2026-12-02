begin;
set local lock_timeout='2s';
set local statement_timeout='30s';

-- A new Reto ledger: gross sales are never inferred from legacy commissions.
-- Requires the separately reviewed OAuth ownership migration. No historical
-- amounts, fabricated sales, webhooks or payment credentials are imported.
create table public.reto_business_sales (
 id uuid primary key,
 owner_id uuid not null references public.perfiles(id) on delete restrict,
 edition text not null default '2026-12' check (edition='2026-12'),
 origin text not null check (origin in ('manual','whop')),
 is_test boolean not null default false check (is_test=(owner_id='06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid)),
 provider text not null check (provider in ('whop','hotmart','mercadopago','otro')),
 reference_digest text not null check (reference_digest ~ '^[a-f0-9]{64}$'),
 sale_date date not null check (sale_date between date '2026-12-01' and date '2026-12-31'),
 gross_currency text not null check (gross_currency in ('ARS','USD')),
 claimed_gross_minor bigint not null check (claimed_gross_minor between 1 and 100000000000),
 commission_currency text check (commission_currency in ('ARS','USD')),
 claimed_commission_minor bigint check (claimed_commission_minor between 0 and 100000000000),
 receipt_digest text check (receipt_digest ~ '^[a-f0-9]{64}$'),
 proof_key text,
 state text not null default 'pending' check (state in ('pending','approved','rejected','reversed')),
 revision integer not null default 1 check (revision between 1 and 999999999),
 submitted_at timestamptz not null default now(),
 -- Test submissions must not reserve production payment references or proofs.
 unique (is_test,provider,reference_digest),
 unique (is_test,receipt_digest),
 unique (id,owner_id),
 check ((commission_currency is null)=(claimed_commission_minor is null)),
 check (claimed_commission_minor is null or claimed_commission_minor*(case commission_currency when 'USD' then 1700 else 1 end)<=claimed_gross_minor*(case gross_currency when 'USD' then 1700 else 1 end)),
 check ((origin='manual' and receipt_digest is not null and proof_key is not null and proof_key='reto-business/'||owner_id::text||'/'||id::text||'/'||receipt_digest||'.webp')
    or (origin='whop' and provider='whop' and receipt_digest is null and proof_key is null))
);
create index reto_business_sales_owner_date on public.reto_business_sales(owner_id,sale_date,id);
create index reto_business_sales_pending on public.reto_business_sales(submitted_at,id) where state='pending';

create table public.reto_business_ledger (
 event_key text primary key check (length(event_key) between 3 and 240),
 sale_id uuid not null,
 owner_id uuid not null,
 kind text not null check (kind in ('credit','refund')),
 origin text not null check (origin in ('manual','whop')),
 gross_ars_minor bigint not null,
 gross_usd_minor bigint not null,
 commission_ars_minor bigint not null,
 commission_usd_minor bigint not null,
 commission_known boolean not null,
 commission_currency text check (commission_currency in ('ARS','USD')),
 actor_id uuid references public.perfiles(id) on delete restrict,
 provider_event_id text unique,
 provider_payload_digest text,
 provider_verified_at timestamptz,
 recorded_at timestamptz not null default now(),
 foreign key (sale_id,owner_id) references public.reto_business_sales(id,owner_id) on delete restrict,
 check (abs(gross_ars_minor)<=100000000000 and abs(gross_usd_minor)<=100000000000 and abs(commission_ars_minor)<=100000000000 and abs(commission_usd_minor)<=100000000000),
 check ((kind='credit' and gross_ars_minor>=0 and gross_usd_minor>=0 and gross_ars_minor+gross_usd_minor>0 and commission_ars_minor>=0 and commission_usd_minor>=0)
    or (kind='refund' and gross_ars_minor<=0 and gross_usd_minor<=0 and gross_ars_minor+gross_usd_minor<0 and commission_ars_minor<=0 and commission_usd_minor<=0)),
 check (commission_known or commission_ars_minor=0 and commission_usd_minor=0),
 check (commission_known=(commission_currency is not null)),
 check (commission_currency is null or commission_currency='ARS' and commission_usd_minor=0 or commission_currency='USD' and commission_ars_minor=0),
 check ((origin='manual' and actor_id is not null and provider_event_id is null and provider_payload_digest is null and provider_verified_at is null)
    or (origin='whop' and actor_id is null and provider_event_id is not null and provider_event_id ~ '^[A-Za-z0-9._:-]{3,160}$' and provider_payload_digest is not null and provider_payload_digest ~ '^[a-f0-9]{64}$' and provider_verified_at is not null))
);
create unique index reto_business_one_credit on public.reto_business_ledger(sale_id) where kind='credit';
create index reto_business_ledger_owner on public.reto_business_ledger(owner_id,sale_id);

create table public.reto_business_reviews (
 sale_id uuid not null references public.reto_business_sales(id) on delete restrict,
 revision integer not null check (revision between 2 and 999999999),
 action text not null check (action in ('approved','rejected','reversed')),
 origin text not null default 'manual' check (origin in ('manual','whop')),
 actor_id uuid references public.perfiles(id) on delete restrict,
 provider_event_id text,
 reviewed_at timestamptz not null default now(),
 primary key (sale_id,revision),
 check ((origin='manual' and actor_id is not null and provider_event_id is null) or (origin='whop' and actor_id is null and provider_event_id is not null))
);
alter table public.reto_business_sales enable row level security;
alter table public.reto_business_ledger enable row level security;
alter table public.reto_business_reviews enable row level security;
revoke all on public.reto_business_sales,public.reto_business_ledger,public.reto_business_reviews from public,anon,authenticated,service_role;
grant select on public.reto_business_sales to service_role;
grant insert(id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,commission_currency,claimed_commission_minor,receipt_digest,proof_key) on public.reto_business_sales to service_role;
grant select,insert on public.reto_business_ledger,public.reto_business_reviews to service_role;
grant update(state,revision) on public.reto_business_sales to service_role;

-- Existing private bucket, separate namespace: even an authenticated/admin
-- browser must use the own/admin server endpoint, never a storage public URL.
create policy "Reto business proof service only" on storage.objects as restrictive for all to anon,authenticated
using (bucket_id<>'resultados' or name not like 'reto-business/%')
with check (bucket_id<>'resultados' or name not like 'reto-business/%');

create function public.reto_business_eligible(p_owner uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_owner<>'06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid and exists (
  select 1 from public.perfiles p
  join public.reto_diciembre_membresias m on m.usuaria_id=p.id and m.estado='aprobada'
  join public.whop_single_affiliate_connections c on c.owner_id=p.id and c.state='revisada'
  join public.whop_oauth_verified_identities i on i.owner_id=p.id and i.whop_user_id=c.whop_user_id
  where p.id=p_owner and p.rol='alumna' and p.estado='activa'
   and i.issuer='https://api.whop.com' and i.revoked_at is null
   and i.verified_at<=statement_timestamp() and i.expires_at>statement_timestamp()
 );
$$;

create function public.reto_business_test_eligible(p_owner uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select p_owner='06bb7999-997b-49c8-ba80-b8d05bca4a84'::uuid and exists(select 1 from public.perfiles where id=p_owner and rol='alumna' and estado='activa');
$$;

create function public.reto_business_ledger_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare s public.reto_business_sales; g_ars bigint; g_usd bigint; c_ars bigint; c_usd bigint; known boolean; known_currency text;
begin
 select * into s from public.reto_business_sales where id=new.sale_id and owner_id=new.owner_id for update;
 if not found then raise exception 'Unknown Reto sale'; end if;
 if new.origin='manual' and not exists(select 1 from public.perfiles where id=new.actor_id and rol='admin' and estado='activa') then raise exception 'Active reviewer required'; end if;
 if new.origin='whop' and s.provider<>'whop' then raise exception 'Provider mismatch'; end if;
 if new.kind='credit' then
  if s.state<>'pending' or new.origin<>s.origin or not (public.reto_business_eligible(s.owner_id) or s.is_test and public.reto_business_test_eligible(s.owner_id)) then raise exception 'Sale not eligible for credit'; end if;
  if new.origin='manual' and not exists(select 1 from storage.objects where bucket_id='resultados' and name=s.proof_key) then raise exception 'Private receipt required'; end if;
  if new.gross_ars_minor>0 and s.gross_currency<>'ARS' or new.gross_usd_minor>0 and s.gross_currency<>'USD' then raise exception 'Gross currency mismatch'; end if;
  if new.commission_ars_minor+new.commission_usd_minor*1700>new.gross_ars_minor+new.gross_usd_minor*1700 then raise exception 'Commission exceeds gross'; end if;
 else
  if s.state<>'approved' then raise exception 'Sale not eligible for refund'; end if;
  select coalesce(sum(gross_ars_minor),0),coalesce(sum(gross_usd_minor),0),coalesce(sum(commission_ars_minor),0),coalesce(sum(commission_usd_minor),0)
   into g_ars,g_usd,c_ars,c_usd from public.reto_business_ledger where sale_id=s.id;
  select commission_known,commission_currency into known,known_currency from public.reto_business_ledger where sale_id=s.id and kind='credit';
  if new.commission_known is distinct from known or new.commission_currency is distinct from known_currency or g_ars+new.gross_ars_minor<0 or g_usd+new.gross_usd_minor<0 or c_ars+new.commission_ars_minor<0 or c_usd+new.commission_usd_minor<0 then raise exception 'Refund exceeds verified balance'; end if;
  if c_ars+new.commission_ars_minor+(c_usd+new.commission_usd_minor)*1700>g_ars+new.gross_ars_minor+(g_usd+new.gross_usd_minor)*1700 then raise exception 'Refund commission does not reconcile'; end if;
  if g_ars+new.gross_ars_minor=0 and g_usd+new.gross_usd_minor=0 and (c_ars+new.commission_ars_minor<>0 or c_usd+new.commission_usd_minor<>0) then raise exception 'Full refund must reverse commission'; end if;
 end if;
 return new;
end $$;
create trigger reto_business_guard_ledger before insert on public.reto_business_ledger for each row execute function public.reto_business_ledger_guard();

create function public.reto_business_append_only() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Reto audit history is append-only'; end $$;
create trigger reto_business_ledger_append_only before update or delete on public.reto_business_ledger for each row execute function public.reto_business_append_only();
create trigger reto_business_reviews_append_only before update or delete on public.reto_business_reviews for each row execute function public.reto_business_append_only();

create function public.reto_business_review_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.origin='manual' then
  if not exists(select 1 from public.perfiles where id=new.actor_id and rol='admin' and estado='activa') then raise exception 'Active reviewer required'; end if;
 else
  if not exists(select 1 from public.reto_business_ledger where sale_id=new.sale_id and origin='whop' and provider_event_id=new.provider_event_id and ((new.action='approved' and kind='credit') or (new.action='reversed' and kind='refund'))) then raise exception 'Verified provider event required'; end if;
 end if;
 return new;
end $$;
create trigger reto_business_guard_review before insert on public.reto_business_reviews for each row execute function public.reto_business_review_guard();

create function public.reto_business_sale_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (to_jsonb(new)-'state'-'revision') is distinct from (to_jsonb(old)-'state'-'revision') or new.revision<>old.revision+1
 or not ((old.state='pending' and new.state in ('approved','rejected')) or (old.state='approved' and new.state='reversed'))
 or not exists(select 1 from public.reto_business_reviews r where r.sale_id=new.id and r.revision=new.revision and r.action=new.state)
 then raise exception 'Invalid Reto sale transition'; end if;
 if new.state='approved' and not exists(select 1 from public.reto_business_ledger where sale_id=new.id and kind='credit') then raise exception 'Verified credit required'; end if;
 if new.state='reversed' and exists(select 1 from public.reto_business_ledger where sale_id=new.id group by sale_id having sum(gross_ars_minor)<>0 or sum(gross_usd_minor)<>0 or sum(commission_ars_minor)<>0 or sum(commission_usd_minor)<>0) then raise exception 'Verified full reversal required'; end if;
 return new;
end $$;
create trigger reto_business_guard_sale before update on public.reto_business_sales for each row execute function public.reto_business_sale_guard();

create function public.reto_business_submit_manual(p_actor uuid,p_id uuid,p_provider text,p_reference_digest text,p_sale_date date,p_gross_currency text,p_gross_minor bigint,p_commission_currency text,p_commission_minor bigint,p_receipt_digest text,p_proof_key text)
returns text language plpgsql security invoker set search_path='' as $$
declare saved public.reto_business_sales;
begin
 if not (public.reto_business_eligible(p_actor) or public.reto_business_test_eligible(p_actor)) then return 'denied'; end if;
 if p_id is null or p_provider is null or p_provider not in ('whop','hotmart','mercadopago','otro') or p_reference_digest is null or p_reference_digest !~ '^[a-f0-9]{64}$'
 or p_sale_date is null or p_sale_date<date '2026-12-01' or p_sale_date>date '2026-12-31' or p_sale_date>(now() at time zone 'America/Argentina/Cordoba')::date
 or p_gross_currency is null or p_gross_currency not in ('ARS','USD') or p_gross_minor is null or p_gross_minor not between 1 and 100000000000
 or (p_commission_currency is null)<>(p_commission_minor is null) or p_commission_currency is not null and p_commission_currency not in ('ARS','USD')
 or p_commission_minor is not null and p_commission_minor not between 0 and 100000000000
 or p_receipt_digest is null or p_receipt_digest !~ '^[a-f0-9]{64}$' or p_proof_key is distinct from 'reto-business/'||p_actor::text||'/'||p_id::text||'/'||p_receipt_digest||'.webp'
 then return 'invalid'; end if;
 select * into saved from public.reto_business_sales where id=p_id;
 if not found then
  if not exists(select 1 from storage.objects where bucket_id='resultados' and name=p_proof_key) then return 'proof_missing'; end if;
  insert into public.reto_business_sales(id,owner_id,origin,is_test,provider,reference_digest,sale_date,gross_currency,claimed_gross_minor,commission_currency,claimed_commission_minor,receipt_digest,proof_key)
   values(p_id,p_actor,'manual',public.reto_business_test_eligible(p_actor),p_provider,p_reference_digest,p_sale_date,p_gross_currency,p_gross_minor,p_commission_currency,p_commission_minor,p_receipt_digest,p_proof_key) on conflict do nothing;
  select * into saved from public.reto_business_sales where id=p_id;
 end if;
 if saved.id=p_id and saved.owner_id=p_actor and saved.origin='manual' and saved.provider=p_provider and saved.reference_digest=p_reference_digest and saved.sale_date=p_sale_date and saved.gross_currency=p_gross_currency and saved.claimed_gross_minor=p_gross_minor
 and saved.commission_currency is not distinct from p_commission_currency and saved.claimed_commission_minor is not distinct from p_commission_minor and saved.receipt_digest=p_receipt_digest and saved.proof_key=p_proof_key then return saved.state; end if;
 return 'conflict';
end $$;

create function public.reto_business_review_manual(p_actor uuid,p_id uuid,p_revision integer,p_action text,p_reference_digest text,p_gross_minor bigint,p_commission_currency text,p_commission_minor bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare s public.reto_business_sales; e public.reto_business_ledger; g_ars bigint; g_usd bigint; c_ars bigint; c_usd bigint; known boolean;
begin
 if not exists(select 1 from public.perfiles where id=p_actor and rol='admin' and estado='activa') then return 'denied'; end if;
 if p_action is null or p_action not in ('approved','rejected','reversed') or p_revision is null or p_revision not between 1 and 999999998 then return 'invalid'; end if;
 select * into s from public.reto_business_sales where id=p_id for update;
 if not found or s.origin<>'manual' then return 'not_found'; end if;
 if s.state=p_action and s.revision=p_revision+1 then
  if p_action<>'approved' then return s.state; end if;
  select * into e from public.reto_business_ledger where sale_id=s.id and kind='credit';
  if e.gross_ars_minor+e.gross_usd_minor=p_gross_minor and e.commission_known=(p_commission_minor is not null)
   and (p_commission_minor is null or e.commission_ars_minor+e.commission_usd_minor=p_commission_minor and ((p_commission_currency='ARS' and e.commission_usd_minor=0) or (p_commission_currency='USD' and e.commission_ars_minor=0)))
   and p_reference_digest=s.reference_digest then return s.state; end if;
  return 'conflict';
 end if;
 if s.revision<>p_revision then return 'conflict'; end if;
 if p_action='approved' then
  if s.state<>'pending' or not (public.reto_business_eligible(s.owner_id) or s.is_test and public.reto_business_test_eligible(s.owner_id)) then return 'denied'; end if;
  if p_reference_digest is distinct from s.reference_digest or p_gross_minor is null or p_gross_minor not between 1 and 100000000000
   or (p_commission_currency is null)<>(p_commission_minor is null) or p_commission_currency is not null and p_commission_currency not in ('ARS','USD')
   or p_commission_minor is not null and p_commission_minor not between 0 and 100000000000 then return 'invalid'; end if;
  if not exists(select 1 from storage.objects where bucket_id='resultados' and name=s.proof_key) then return 'proof_missing'; end if;
  insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,actor_id)
   values('manual:'||s.id::text||':approved',s.id,s.owner_id,'credit','manual',case s.gross_currency when 'ARS' then p_gross_minor else 0 end,case s.gross_currency when 'USD' then p_gross_minor else 0 end,case p_commission_currency when 'ARS' then p_commission_minor else 0 end,case p_commission_currency when 'USD' then p_commission_minor else 0 end,p_commission_minor is not null,p_commission_currency,p_actor);
 elsif p_action='rejected' then
  if s.state<>'pending' then return 'conflict'; end if;
  if p_reference_digest is not null or p_gross_minor is not null or p_commission_currency is not null or p_commission_minor is not null then return 'invalid'; end if;
 else
  if s.state<>'approved' then return 'conflict'; end if;
  if p_reference_digest is not null or p_gross_minor is not null or p_commission_currency is not null or p_commission_minor is not null then return 'invalid'; end if;
  select sum(gross_ars_minor),sum(gross_usd_minor),sum(commission_ars_minor),sum(commission_usd_minor) into g_ars,g_usd,c_ars,c_usd from public.reto_business_ledger where sale_id=s.id;
  select commission_known into known from public.reto_business_ledger where sale_id=s.id and kind='credit';
  if g_ars+g_usd>0 then
   insert into public.reto_business_ledger(event_key,sale_id,owner_id,kind,origin,gross_ars_minor,gross_usd_minor,commission_ars_minor,commission_usd_minor,commission_known,commission_currency,actor_id)
    values('manual:'||s.id::text||':reversed',s.id,s.owner_id,'refund','manual',-g_ars,-g_usd,-c_ars,-c_usd,known,(select commission_currency from public.reto_business_ledger where sale_id=s.id and kind='credit'),p_actor);
  end if;
 end if;
 insert into public.reto_business_reviews(sale_id,revision,action,actor_id) values(s.id,s.revision+1,p_action,p_actor);
 update public.reto_business_sales set state=p_action,revision=s.revision+1 where id=s.id and revision=s.revision;
 return p_action;
end $$;

create function public.reto_business_totals(p_owner uuid default null)
returns table(owner_id uuid,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with eligible as (
  select p.id from public.perfiles p where (p_owner is null or p.id=p_owner) and public.reto_business_eligible(p.id)
 ), balances as (
  select s.owner_id,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.edition='2026-12' and not s.is_test and s.state in ('approved','reversed') and (p_owner is null or s.owner_id=p_owner) and public.reto_business_eligible(s.owner_id)
  group by s.owner_id,s.id
 ) select e.id,coalesce(sum(b.g_ars),0)::text,coalesce(sum(b.g_usd),0)::text,coalesce(sum(b.c_ars),0)::text,coalesce(sum(b.c_usd),0)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from eligible e left join balances b on b.owner_id=e.id group by e.id;
$$;

create function public.reto_business_platform_totals(p_owner uuid,p_test boolean default false)
returns table(provider text,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 with balances as (
  select s.provider,s.id,sum(l.gross_ars_minor) g_ars,sum(l.gross_usd_minor) g_usd,sum(l.commission_ars_minor) c_ars,sum(l.commission_usd_minor) c_usd,bool_or(l.kind='credit' and not l.commission_known) unknown_commission
  from public.reto_business_sales s join public.reto_business_ledger l on l.sale_id=s.id and l.owner_id=s.owner_id
  where s.owner_id=p_owner and s.is_test=p_test and s.state in ('approved','reversed')
   and ((not p_test and public.reto_business_eligible(p_owner)) or (p_test and public.reto_business_test_eligible(p_owner)))
  group by s.provider,s.id
 ) select b.provider,sum(b.g_ars)::text,sum(b.g_usd)::text,sum(b.c_ars)::text,sum(b.c_usd)::text,count(b.id) filter(where b.unknown_commission and b.g_ars+b.g_usd>0)::integer
 from balances b group by b.provider;
$$;
create function public.reto_business_test_totals(p_owner uuid)
returns table(owner_id uuid,gross_ars_minor text,gross_usd_minor text,commission_ars_minor text,commission_usd_minor text,unknown_commissions integer)
language sql stable security invoker set search_path='' as $$
 select p_owner,coalesce(sum(p.gross_ars_minor::numeric),0)::text,coalesce(sum(p.gross_usd_minor::numeric),0)::text,coalesce(sum(p.commission_ars_minor::numeric),0)::text,coalesce(sum(p.commission_usd_minor::numeric),0)::text,coalesce(sum(p.unknown_commissions),0)::integer
 from public.reto_business_platform_totals(p_owner,true) p
 having public.reto_business_test_eligible(p_owner);
$$;
revoke all on function public.reto_business_eligible(uuid),public.reto_business_test_eligible(uuid),public.reto_business_ledger_guard(),public.reto_business_append_only(),public.reto_business_review_guard(),public.reto_business_sale_guard(),public.reto_business_submit_manual(uuid,uuid,text,text,date,text,bigint,text,bigint,text,text),public.reto_business_review_manual(uuid,uuid,integer,text,text,bigint,text,bigint),public.reto_business_totals(uuid),public.reto_business_platform_totals(uuid,boolean),public.reto_business_test_totals(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reto_business_eligible(uuid),public.reto_business_test_eligible(uuid),public.reto_business_submit_manual(uuid,uuid,text,text,date,text,bigint,text,bigint,text,text),public.reto_business_review_manual(uuid,uuid,integer,text,text,bigint,text,bigint),public.reto_business_totals(uuid),public.reto_business_platform_totals(uuid,boolean),public.reto_business_test_totals(uuid) to service_role;
comment on table public.reto_business_ledger is 'Separate Reto gross revenue and commission ledger. ARS minor amounts are summed before a fixed 1700 ARS/USD conversion. One USD gross revenue is one point. No legacy commission import. Provider ingestion requires a future verified webhook and exact payment-owner correlation; these tables do not activate automation.';
commit;
