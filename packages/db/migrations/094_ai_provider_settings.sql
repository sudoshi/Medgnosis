-- =============================================================================
-- Migration 094 — Persisted Clinical AI & Abby Provider Governance Settings
-- Stores non-secret routing & BAA posture metadata so Admin AI Governance
-- changes survive API restarts. Secrets remain strictly in environment vars.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ai_provider_settings (
  setting_key         TEXT PRIMARY KEY DEFAULT 'default',
  active_provider     TEXT NOT NULL DEFAULT 'ollama'
                      CHECK (active_provider IN ('ollama', 'anthropic', 'gemini', 'openai', 'offline')),
  ai_insights_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ollama_base_url     TEXT,
  ollama_model        TEXT,
  abby_provider       TEXT NOT NULL DEFAULT 'ollama'
                      CHECK (abby_provider IN ('gemini', 'ollama', 'openai', 'offline')),
  abby_fast_model     TEXT,
  abby_deep_model     TEXT,
  abby_tts_enabled    BOOLEAN NOT NULL DEFAULT FALSE,
  notes               TEXT,
  updated_by          UUID REFERENCES public.app_users(id) ON DELETE SET NULL,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.ai_provider_settings IS
  'Persisted clinical AI and Abby routing settings (zero secrets — API keys remain env-var referenced only).';
