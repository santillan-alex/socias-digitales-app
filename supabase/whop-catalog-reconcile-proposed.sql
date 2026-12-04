-- Additive candidate in the EXISTING Socias Supabase database.
-- Do not apply until the cutover of both readers and writers and the exact
-- production constraint names have been verified. No cron or flags enabled.
-- Retain approved product IDs privately so a temporary missing/sold-out item
-- does not change Flor's selection; preserve existing revision CAS.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
alter table public.whop_catalogo_public_snapshot add column selected_ids jsonb;
update public.whop_catalogo_public_snapshot
 set selected_ids=coalesce((select jsonb_agg(i.value->>'productId' order by i.ordinality)
 from jsonb_array_elements(items) with ordinality i(value,ordinality)), '[]'::jsonb)
 where selected_ids is null;
alter table public.whop_catalogo_public_snapshot alter column selected_ids set not null;
alter table public.whop_catalogo_public_snapshot add constraint whop_selected_ids_shape
 check (jsonb_typeof(selected_ids)='array' and jsonb_array_length(selected_ids) between 1 and 60 and octet_length(selected_ids::text)<20000);
-- Preserve service-only grants/RLS. The existing items min-one check must be
-- replaced in the verified migration after discovering its actual name;
-- until then an all-empty result is not written or labelled current.
commit;
