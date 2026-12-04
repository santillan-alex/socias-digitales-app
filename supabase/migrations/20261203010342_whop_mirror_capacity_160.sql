-- Owner-approved capacity only. Retains service-only access and existing byte bound.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.whop_catalogo_public_snapshot
 drop constraint whop_catalogo_public_snapshot_items_check,
 add constraint whop_catalogo_public_snapshot_items_check
 check (jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 160 and octet_length(items::text)<80000);
commit;
