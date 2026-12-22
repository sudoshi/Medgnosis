// =============================================================================
// Medgnosis API — Environment configuration
// All env vars are validated at startup. Missing required vars cause a crash.
// =============================================================================

function required(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function optional(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function optionalBool(key: string, fallback: boolean): boolean {
  const val = process.env[key];
  if (val === undefined) return fallback;
  return val === 'true';
}

function optionalList(key: string, fallback: string[]): string[] {
  const val = process.env[key];
  if (!val) return fallback;
  return val
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export const config = {
  // Server
  port: Number(optional('API_PORT', '3000')),
  host: optional('API_HOST', '0.0.0.0'),
  nodeEnv: optional('NODE_ENV', 'development'),
  corsOrigin: optional('CORS_ORIGIN', 'http://localhost:5173'),
  // Canonical base URL for FHIR Bundle fullUrl construction (no trailing slash)
  fhirBaseUrl: optional('FHIR_BASE_URL', 'http://localhost:3000/api/fhir'),
  // CQL clinical-reasoning sidecar (internal Docker network)

  // Database
  databaseUrl: required('DATABASE_URL'),

  // Auth
  jwtSecret: required('JWT_SECRET'),
  jwtAccessExpiry: optional('JWT_ACCESS_EXPIRY', '15m'),
  jwtRefreshExpiry: optional('JWT_REFRESH_EXPIRY', '7d'),
  publicRegistrationEnabled: optionalBool('PUBLIC_REGISTRATION_ENABLED', false),
  publicRegistrationAllowProduction: optionalBool('PUBLIC_REGISTRATION_ALLOW_PRODUCTION', false),
  demoQuickFillEnabled: optionalBool('DEMO_QUICK_FILL_ENABLED', false),
  localAuthEnabled: optionalBool('LOCAL_AUTH_ENABLED', true),
  oidcEnabled: optionalBool('OIDC_ENABLED', false),
  oidcLabel: optional('OIDC_LABEL', 'Authentik'),
  oidcDiscoveryUrl: process.env['OIDC_DISCOVERY_URL'] ?? '',
  oidcClientId: process.env['OIDC_CLIENT_ID'] ?? '',
  oidcClientSecret: process.env['OIDC_CLIENT_SECRET'] ?? '',
  oidcClientSecretRef: optional('OIDC_CLIENT_SECRET_REF', 'OIDC_CLIENT_SECRET'),
  oidcRedirectUri: optional(
    'OIDC_REDIRECT_URI',
    'http://localhost:3000/api/v1/auth/oidc/callback',
  ),
  oidcScopes: optionalList('OIDC_SCOPES', ['openid', 'profile', 'email', 'groups']),
  oidcAllowedGroups: optionalList('OIDC_ALLOWED_GROUPS', ['Medgnosis Admins']),
  oidcAdminGroups: optionalList('OIDC_ADMIN_GROUPS', ['Medgnosis Admins']),
  oidcStateTtlSeconds: Number(optional('OIDC_STATE_TTL_SECONDS', '300')),
  oidcExchangeTtlSeconds: Number(optional('OIDC_EXCHANGE_TTL_SECONDS', '60')),

  // EMPI probabilistic matching (SanteMPI). OFF by default — deterministic-only
  // identity resolution until an MPI sidecar is deployed and configured.
  mpiEnabled: optionalBool('MPI_ENABLED', false),
  mpiBaseUrl: optional('MPI_BASE_URL', 'http://santempi:8080/fhir'),
  // Assigning-authority system URI of the MPI master/enterprise identifier.
  mpiMasterIdSystem: optional('MPI_MASTER_ID_SYSTEM', 'urn:oid:2.16.840.1.113883.3.999.mpi'),
  // Static token (overrides client_credentials) — leave blank in production.
  mpiAccessToken: process.env['MPI_ACCESS_TOKEN'] ?? '',
  // OAuth2 client_credentials for the MPI (preferred machine-to-machine auth).
  mpiTokenUrl: process.env['MPI_TOKEN_URL'] ?? '',
  mpiClientId: process.env['MPI_CLIENT_ID'] ?? '',
  mpiClientSecret: process.env['MPI_CLIENT_SECRET'] ?? '',
  mpiScope: optional('MPI_SCOPE', '*'),
  // Auto-accept >= auto; route [review, auto) to the steward queue; ignore < review.
  mpiAutoThreshold: Number(optional('MPI_AUTO_THRESHOLD', '0.9')),
  mpiReviewThreshold: Number(optional('MPI_REVIEW_THRESHOLD', '0.6')),

  // Redis
  redisUrl: optional('REDIS_URL', 'redis://localhost:6379'),

  // Solr (full-text search acceleration)
  solrEnabled: optionalBool('SOLR_ENABLED', false),
  solrUrl: optional('SOLR_URL', 'http://localhost:8984/solr'),
  solrSearchCore: optional('SOLR_SEARCH_CORE', 'search'),
  solrClinicalCore: optional('SOLR_CLINICAL_CORE', 'clinical'),
  solrAuthUser: optional('SOLR_AUTH_USER', 'medgnosis'),
  solrAuthPassword: optional('SOLR_AUTH_PASSWORD', 'devsecret'),

  // Compliance gates — NEVER enable without BAA in place
  aiInsightsEnabled: optionalBool('AI_INSIGHTS_ENABLED', false),
  anthropicBaaSigned: optionalBool('ANTHROPIC_BAA_SIGNED', false),
  // Without a vendor BAA, Abby sends that vendor de-identified context only.
  geminiBaaSigned: optionalBool('GEMINI_BAA_SIGNED', false),
  openaiBaaSigned: optionalBool('OPENAI_BAA_SIGNED', false),

  // AI provider: 'anthropic' (cloud, requires BAA) or 'ollama' (local, no BAA)
  aiProvider: optional('AI_PROVIDER', 'ollama') as 'anthropic' | 'ollama',

  // Anthropic (gated — only used if both flags above are true)
  anthropicApiKey: process.env['ANTHROPIC_API_KEY'] ?? '',
  anthropicModel: optional('ANTHROPIC_MODEL', 'claude-sonnet-4-5-20250929'),

  // Ollama (local inference — no BAA required, data never leaves the machine)
  ollamaBaseUrl: optional('OLLAMA_BASE_URL', 'http://localhost:11434'),
  ollamaModel: optional('OLLAMA_MODEL', 'medgemma2'),

  // Abby 2.0 (Glance-architecture Gemini / Ollama / Multi-Provider Assistant)
  abbyAiProvider: optional(
    'ABBY_AI_PROVIDER',
    process.env['GEMINI_API_KEY']
      ? 'gemini'
      : process.env['OLLAMA_BASE_URL'] || optional('AI_PROVIDER', 'ollama') === 'ollama'
        ? 'ollama'
        : 'offline',
  ) as 'gemini' | 'ollama' | 'anthropic' | 'openai' | 'offline',
  geminiApiKey: process.env['GEMINI_API_KEY'] ?? '',
  geminiBaseUrl: optional('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com'),
  geminiModel: optional('ABBY_AI_MODEL', optional('GEMINI_MODEL', 'gemini-helium')),
  geminiProModel: optional('ABBY_AI_PRO_MODEL', optional('GEMINI_PRO_MODEL', 'gemini-helium')),
  geminiLiveModel: optional(
    'ABBY_GEMINI_LIVE_MODEL',
    'gemini-2.5-flash-native-audio-preview-12-2025',
  ),
  geminiTtsModel: optional('ABBY_GEMINI_TTS_MODEL', 'gemini-2.5-flash-preview-tts'),
  // Off by default: grounding sends query text to Google Search.
  geminiSearchGrounding: optionalBool('ABBY_GEMINI_SEARCH_GROUNDING', false),
  openaiApiKey: process.env['OPENAI_API_KEY'] ?? '',
  openaiBaseUrl: optional('OPENAI_BASE_URL', 'https://api.openai.com'),
  openaiModel: optional('OPENAI_MODEL', 'gpt-4o-mini'),
  abbyOllamaModel: optional('ABBY_OLLAMA_MODEL', optional('OLLAMA_MODEL', 'medgemma2')),
  abbyTtsProvider: optional(
    'ABBY_TTS_PROVIDER',
    process.env['GEMINI_API_KEY'] ? 'gemini' : 'none',
  ) as 'gemini' | 'openai' | 'none',
  abbyTtsVoice: optional('ABBY_TTS_VOICE', 'Kore'),

  // Aetheris Python neuro-symbolic sidecar (optional GPU MedGemma synthesis + Layer 4 gate)
  aetherisEngineUrl: process.env['AETHERIS_ENGINE_URL'] ?? '',
  // Seeded SYN-AETH golden archetypes in Panel Command (demo environments).
  aetherisDemoArchetypes: optionalBool('AETHERIS_DEMO_ARCHETYPES', true),
  // Manual simulator tick (POST /surveillance/tick) in production; never allowed for a real feed.
  surveillanceAllowSimulatorTick: optionalBool('SURVEILLANCE_ALLOW_SIMULATOR_TICK', false),
  aetherisEngineTimeoutMs: Number(optional('AETHERIS_ENGINE_TIMEOUT_MS', '30000')),

  // Notifications — email via Resend
  resendApiKey: process.env['RESEND_API_KEY'] ?? '',
  emailFrom: optional('EMAIL_FROM', 'alerts@medgnosis.app'),
  webAppUrl: optional('WEB_APP_URL', 'http://localhost:5173'),

  // Observability
  sentryDsn: process.env['SENTRY_DSN'] ?? '',
  ehrSyncAlertingEnabled: optionalBool('EHR_SYNC_ALERTING_ENABLED', false),
  ehrSyncAlertWebhookUrl: process.env['EHR_SYNC_ALERT_WEBHOOK_URL'] ?? '',
  ehrSyncAlertWebhookSecret: process.env['EHR_SYNC_ALERT_WEBHOOK_SECRET'] ?? '',
  ehrSyncAlertNightlyEnabled: optionalBool('EHR_SYNC_ALERT_NIGHTLY_ENABLED', false),
  ehrSyncAlertTimeoutMs: Number(optional('EHR_SYNC_ALERT_TIMEOUT_MS', '5000')),

  // Data retention & purge automation (opt-in by default until EB-09 compliance sign-off)
  retentionPurgeEnabled: optionalBool('RETENTION_PURGE_ENABLED', false),
  retentionStagingDays: Number(optional('RETENTION_STAGING_DAYS', '30')),
  retentionExportDays: Number(optional('RETENTION_EXPORT_DAYS', '14')),
  retentionAuditArchiveDays: Number(optional('RETENTION_AUDIT_ARCHIVE_DAYS', '365')),
  exportArtifactsDir: process.env['EXPORT_ARTIFACTS_DIR'] ?? '',

  // External integrations / API documentation
  cdsHooksSecret: process.env['CDS_HOOKS_SECRET'] ?? '',
  cdsFhirAuthRequired: optionalBool('CDS_FHIR_AUTH_REQUIRED', false),
  cdsSharedSecretCompat: optionalBool('CDS_SHARED_SECRET_COMPAT', true),
  cdsJwksCacheTtlSeconds: Number(optional('CDS_JWKS_CACHE_TTL_SECONDS', '300')),
  cdsFhirAuthIssuer: process.env['CDS_FHIR_AUTH_ISSUER'] ?? '',
  cdsFhirAuthAudience: process.env['CDS_FHIR_AUTH_AUDIENCE'] ?? '',
  cdsFhirAuthJwksUrl: process.env['CDS_FHIR_AUTH_JWKS_URL'] ?? '',
  cdsFhirAuthRequiredScopes: process.env['CDS_FHIR_AUTH_REQUIRED_SCOPES'] ?? '',
  swaggerEnabled: optionalBool('SWAGGER_ENABLED', optional('NODE_ENV', 'development') !== 'production'),

  get isDev(): boolean {
    return this.nodeEnv === 'development';
  },
  get isProd(): boolean {
    return this.nodeEnv === 'production';
  },
} as const;
