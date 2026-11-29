-- Rollback ShowUp M3 staged migration.

drop index if exists public.pow_items_owner_url_unique;
