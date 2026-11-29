-- ShowUp M3: GitHub import and onboarding support.
-- Staged only; apply to staging after approval.

create unique index if not exists pow_items_owner_url_unique
  on public.pow_items(owner_id, url);
