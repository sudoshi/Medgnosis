-- =============================================================================
-- Migration 101: Explicit Provider Identity Binding on public.app_users (EB-01)
--
-- Owner-authorized additive schema enhancement to public.app_users allowing
-- multiple clinicians within the same organization to bind to distinct
-- phm_edw.provider panels while leaving non-provider roles population/org-wide
-- unless explicitly bound.
-- =============================================================================

ALTER TABLE public.app_users
  ADD COLUMN IF NOT EXISTS provider_id INTEGER
    REFERENCES phm_edw.provider(provider_id)
    ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_app_users_provider_id
  ON public.app_users (provider_id)
  WHERE provider_id IS NOT NULL;

-- Safe deterministic backfill: link existing provider-role users whose email
-- uniquely matches exactly one active phm_edw.provider record.
UPDATE public.app_users u
SET provider_id = matched.provider_id,
    updated_at = NOW()
FROM (
  SELECT lower(email) AS norm_email, MIN(provider_id) AS provider_id
  FROM phm_edw.provider
  WHERE active_ind = 'Y'
    AND email IS NOT NULL
    AND trim(email) <> ''
  GROUP BY lower(email)
  HAVING COUNT(*) = 1
) matched
WHERE u.provider_id IS NULL
  AND u.role = 'provider'
  AND lower(u.email) = matched.norm_email;
