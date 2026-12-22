# Medgnosis — Owner Go-Live Action Guide (`EB-01`–`EB-14`)

> **Updated:** 2026-12-22
> **Scope:** Step-by-step operator, clinical-governance, vendor, and legal instructions for the **13 remaining external go-live gates** that cannot be completed by automated code changes alone.
> **Code Baseline:** All **42/42 in-code items (`GC-01`–`GC-42`)** are verified, merged on `main`, and live on `https://medgnosis.app`. `EB-04` (AHA PREVENT 2024 & authoritative eGFR clinical sign-off) was ratified on 2026-12-22.

---

## Quick Status & Execution Order

Work through these in four phases from fastest self-service host/ops actions to external vendor/legal sign-offs:

| Phase | Gate IDs | Owner Role | Estimated Time |
| :--- | :--- | :--- | :--- |
| **Phase 1 — Host & DB Readiness** | `EB-03`, `EB-02`, `EB-07`, `EB-08` | SRE / DBA / Platform Owner | 1–2 maintenance windows |
| **Phase 2 — Protected Auth & Retention Policy** | `EB-01`, `EB-09` | Platform Owner + Security Officer | 1–2 hours + review |
| **Phase 3 — Vendor Sandboxes & Regulatory Validators** | `EB-05`, `EB-06`, `EB-13`, `EB-14` | Interop Engineer + Vendor Portals | 1–4 weeks (portal lead times) |
| **Phase 4 — Enterprise Legal, Clinical & Pilot Governance** | `EB-10`, `EB-11`, `EB-12` | Privacy Officer, CMIO, Ops Lead | 1–2 weeks |

---

## Phase 1 — Host & Database Readiness

### 1. `EB-03` — Maintenance-Window Warehouse Indexes (`immunization` & `procedure_performed`)

- **Why you must run this:** `phm_edw.immunization` (~1.9 GB) currently has no `patient_id` index (only `immunization_pkey`), and `phm_edw.procedure_performed` (~19 GB) currently has a single-column `patient_id` partial index (`idx_procedure_performed_patient_active`) without `procedure_datetime`. Building concurrent indexes on multi-GB tables should run in a scheduled maintenance window to avoid I/O contention.
- **Steps (run during low-traffic maintenance window):**

```bash
cd /home/smudoshi/Github/Medgnosis
DB_URL=$(node -e "const fs=require('fs'); console.log(fs.readFileSync('.env.production','utf8').match(/^DATABASE_URL=(.+)$/m)[1].trim().replace(/^['\"]|['\"]$/g,''));")

# 1. Add patient-leading index on phm_edw.immunization (non-blocking CONCURRENTLY)
psql "$DB_URL" -c "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_immunization_patient_active ON phm_edw.immunization (patient_id, administration_datetime DESC) WHERE active_ind = 'Y';"

# 2. Optional covering index on phm_edw.procedure_performed for date-ordered screening lookups
psql "$DB_URL" -c "CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_procedure_performed_patient_dt_active ON phm_edw.procedure_performed (patient_id, procedure_datetime DESC) WHERE active_ind = 'Y';"

# 3. Refresh planner statistics
psql "$DB_URL" -c "ANALYZE phm_edw.immunization; ANALYZE phm_edw.procedure_performed;"
```

- **Verify:**

```bash
psql "$DB_URL" -c "SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'phm_edw' AND tablename IN ('immunization', 'procedure_performed') ORDER BY tablename, indexname;"
```

Confirm both `idx_immunization_patient_active` and `idx_procedure_performed_patient_dt_active` appear and are valid (`indisvalid = true`).

---

### 2. `EB-02` — Production Clinical Demo Cutover (`AETHERIS_DEMO_ARCHETYPES=false`)

- **Why you must run this:** Production currently serves the 4 seeded `SYN-AETH-*` golden archetypes for demo/verification. Flipping them off and disabling demo accounts is an explicit clinical go-live cutover decision.
- **Steps (execute right before onboarding real clinical users):**

1. Edit `/home/smudoshi/Github/Medgnosis/.env.production` and set:
   ```dotenv
   AETHERIS_DEMO_ARCHETYPES=false
   DEMO_QUICK_FILL_ENABLED=false
   PUBLIC_REGISTRATION_ENABLED=false
   PUBLIC_REGISTRATION_ALLOW_PRODUCTION=false
   ```
2. Deactivate seeded demo accounts (keep `admin@acumenus.net` active!):
   ```bash
   DB_URL=$(node -e "const fs=require('fs'); console.log(fs.readFileSync('/home/smudoshi/Github/Medgnosis/.env.production','utf8').match(/^DATABASE_URL=(.+)$/m)[1].trim().replace(/^['\"]|['\"]$/g,''));")
   psql "$DB_URL" -c "SELECT id, email, role, org_id, is_active FROM public.app_users ORDER BY created_at;"
   # Review the list above, then deactivate ONLY demo accounts (example):
   # psql "$DB_URL" -c "UPDATE public.app_users SET is_active = false WHERE email IN ('dr.chen@medgnosis.app', 'nurse.williams@medgnosis.app', 'analyst@medgnosis.app', 'coordinator@medgnosis.app', 'admin@medgnosis.app');"
   ```
3. Optional: mark the 4 `SYN-AETH-*` rows inactive (`active_ind = 'N'`) if you do not want them searchable in clinical production:
   ```bash
   # psql "$DB_URL" -c "UPDATE phm_edw.patient SET active_ind = 'N' WHERE mrn LIKE 'SYN-AETH-%';"
   ```
4. Restart API and worker:
   ```bash
   sudo systemctl restart medgnosis-api medgnosis-worker
   ```

- **Verify:** Open `https://medgnosis.app/dashboard` as a clinical provider and confirm zero `SYN-AETH-*` demo archetype badges appear in Panel Command, and `curl -fsS https://medgnosis.app/api/v1/auth/providers` returns `registration_enabled: false` and `demo_quick_fill_enabled: false`.

---

### 3. `EB-07` — Production Alert Webhooks & Incident Rehearsal

- **Why you must run this:** All PHI-safe aggregate alert webhooks (EHR sync, system health, and deploy failure) are wired in code and disabled until you supply real destination URLs and HMAC signing secrets.
- **Steps:**

1. Create an HTTPS webhook receiver in Slack, Teams, PagerDuty, or Opsgenie (ensure it is an authorized ops channel — payloads contain aggregate counts/status codes only, zero PHI).
2. Generate a random HMAC signing secret (`openssl rand -hex 32`) and add to `/home/smudoshi/Github/Medgnosis/.env.production`:
   ```dotenv
   EHR_SYNC_ALERTING_ENABLED=true
   EHR_SYNC_ALERT_WEBHOOK_URL=https://<your-ops-webhook>
   EHR_SYNC_ALERT_WEBHOOK_SECRET=<your-hmac-secret>
   EHR_SYNC_ALERT_NIGHTLY_ENABLED=true

   SYSTEM_ALERTING_ENABLED=true
   SYSTEM_ALERT_WEBHOOK_URL=https://<your-ops-webhook>
   SYSTEM_ALERT_WEBHOOK_SECRET=<your-hmac-secret>
   SYSTEM_ALERT_NIGHTLY_ENABLED=true

   DEPLOY_ALERT_WEBHOOK_URL=https://<your-ops-webhook>
   ```
3. Restart `medgnosis-api` and `medgnosis-worker`:
   ```bash
   sudo systemctl restart medgnosis-api medgnosis-worker
   ```
4. Rehearse delivery in the Admin Console:
   - Navigate to `https://medgnosis.app/admin/ops/alerts` (**Alerting & Escalations**).
   - Click **Dispatch System Alert Snapshot** and **Dispatch EHR Sync Alert Snapshot**.
   - Confirm HTTP delivery in your ops channel and verify `audit_log` records `ehr_sync_alert_dispatch` with zero PHI.
5. Rehearse one Bulk dead-letter/stale-data recovery drill following `docs/superpowers/runbooks/ehr-sync-alerts-stale-data.md` and `docs/superpowers/runbooks/ehr-bulk-replay-dead-letter.md`, and save the dated evidence log.

---

### 4. `EB-08` — 345 GB PostgreSQL Backup/Restore & Solr Rebuild Drill

- **Why you must run this:** Proving RTO/RPO requires executing a real restore onto scratch storage or a staging PostgreSQL instance and timing a full Solr reindex from PostgreSQL.
- **Steps:**

1. **PostgreSQL Backup & Restore Drill:**
   - Verify your automated backup artifact exists and record its timestamp and size.
   - Restore to a separate scratch database (never overwrite live `medgnosis`!) and record elapsed time:
     ```bash
     # Example (adjust path/format for pg_dump custom or pgBackRest):
     time pg_restore --dbname=medgnosis_restore_drill --jobs=4 --no-owner /path/to/latest-medgnosis.dump
     psql postgres://.../medgnosis_restore_drill -c "SELECT count(*) FROM phm_edw.patient; SELECT count(*) FROM public._migrations;"
     ```
   - Drop the scratch DB after verifying row counts and recording RTO/RPO.
2. **Solr Full Rebuild-from-DB Drill** (per `docs/superpowers/runbooks/deployment-runbooks.md` Section 5):
   ```bash
   cd /home/smudoshi/Github/Medgnosis
   sudo systemctl stop medgnosis-cdc
   set -a; . ./.env.production; set +a
   time npm run reindex:all --workspace=@medgnosis/solr
   sudo systemctl start medgnosis-cdc
   systemctl is-active medgnosis-cdc
   ```
3. Verify `https://medgnosis.app/admin/platform/search-omop` shows both `search` and `clinical` cores healthy with expected document counts, and archive the recorded RTO/RPO metrics.

---

## Phase 2 — Protected Auth & Retention Policy

### 5. `EB-01` — Provider Identity Binding Policy & Migration (`app_users.provider_id`)

- **Why you must authorize this:** `public.app_users` is part of the **protected authentication system** (`.claude/rules/auth-system.md`), which automated waves are forbidden to alter without explicit owner authorization. Today, `resolveProviderId()` looks up a provider via `org_id` (`LIMIT 1`), which means two clinicians in the same org share a panel until explicit `app_users.provider_id` binding is added.
- **Owner Decision Needed:**
  1. Confirm whether `app_users.provider_id` should be a nullable `INTEGER REFERENCES phm_edw.provider(provider_id)` column added by migration `101_app_users_provider_id.sql`.
  2. Confirm panel semantics for `analyst`, `care_coordinator`, and `admin` roles when `provider_id IS NULL` (full org panel vs. assigned care-team panel).
  3. Confirm whether Admin → **Users, RBAC & Auth** (`/admin/platform/access`) should expose a provider selector dropdown when creating/editing `provider` accounts.
- **Next Step:** Once you approve those three rules, ask your agent to implement `EB-01` inside a fresh worktree with full auth/RBAC regression tests.

---

### 6. `EB-09` — Compliance Data Retention Sign-Off

- **Why you must sign off:** `apps/api/src/services/dataRetention.ts` runs nightly in safe **dry-run mode** (`RETENTION_PURGE_ENABLED=false`) so no data is ever purged without compliance approval. Note that `public.audit_log` is **never auto-deleted** — `RETENTION_AUDIT_ARCHIVE_DAYS` only reports archive-eligible counts.
- **Steps:**
  1. Have Privacy/Compliance ratify retention durations (defaults: `30` days for hydrated `fhir_ingest_staging`, `14` days for export artifacts, `365` days archive window for `audit_log`).
  2. Inspect one nightly `system_data_retention_sweep` dry-run audit row in `/admin/ops/audit` to confirm expected candidate counts.
  3. Once approved, set in `/home/smudoshi/Github/Medgnosis/.env.production`:
     ```dotenv
     RETENTION_PURGE_ENABLED=true
     RETENTION_STAGING_DAYS=30
     RETENTION_EXPORT_DAYS=14
     RETENTION_AUDIT_ARCHIVE_DAYS=365
     ```
  4. Restart `medgnosis-worker` (`sudo systemctl restart medgnosis-worker`).

---

## Phase 3 — External Vendor Sandboxes, Regulatory Validators & HIE

### 7. `EB-05` — Live Epic & Oracle Health Sandbox / Production Credentials

- **Why you must run this:** Vendor app registration requires human logins in Epic Showroom (`fhir.epic.com`) and Oracle Health / Cerner Code Console (`code.cerner.com`) to mint client IDs and authorize redirect/JWKS URLs.
- **Steps:**

1. Generate your SMART Backend Services RSA/EC keypair (if not already provisioned):
   ```bash
   cd /home/smudoshi/Github/Medgnosis
   npm run ehr:keygen -- --kid backend-key-1
   ```
   Place the private JWK in `EHR_BACKEND_PRIVATE_JWK_JSON` and public JWK/JWKS in `EHR_BACKEND_PUBLIC_JWKS_JSON` in `.env.production` (served automatically at `https://medgnosis.app/.well-known/jwks.json`).
2. Generate the exact vendor onboarding workbook (redirect URI, launch URL, JWKS URL, scopes):
   ```bash
   npm run ehr:profile -- --vendor epic --environment sandbox --name "Epic Sandbox" --fhir-base-url https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4 --api-base-url https://medgnosis.app
   ```
3. Register the app in **Epic Showroom** / **Oracle Health Code Console** using the generated URLs and `https://medgnosis.app/.well-known/jwks.json`.
4. Onboard the tenant using `env:` secret references (never store raw secrets in PostgreSQL):
   ```bash
   npm run ehr:onboard -- --vendor epic --environment sandbox --name "Epic Sandbox" \
     --fhir-base-url https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4 \
     --smart-client-id <EPIC_SMART_CLIENT_ID> \
     --backend-client-id <EPIC_BACKEND_CLIENT_ID> \
     --backend-private-key-ref "env:EHR_BACKEND_PRIVATE_JWK_JSON?kid=backend-key-1&alg=RS384" \
     --run-smoke
   ```
5. Execute one interactive SMART launch from the vendor sandbox → confirm patient context resolves in `SmartLaunchCompletePage` → submit one test SuperNote `DocumentReference` → archive the readiness evidence and `audit_log` rows.

---

### 8. `EB-06` — Official Cypress CVU+ & CMS QPP Sandbox Validation

- **Why you must run this:** Local structural CI checks already pass (`./scripts/qrda-validate.sh`, `./scripts/qpp-validate.sh`), and HL7 Validator `v6.9.10` passes 13/13 US Core/QI-Core + 3/3 DEQM 5.0.0 fixtures at 0 errors. Official regulatory submission validation requires external Cypress CVU+ and CMS QPP sandbox accounts/endpoints.
- **Steps:**

1. Stand up or connect to **Cypress CVU+ v7.x** for the target CMS reporting year and obtain your **CMS QPP Submissions API** sandbox token.
2. Run the Medgnosis validator wrappers with the external hooks configured:
   ```bash
   cd /home/smudoshi/Github/Medgnosis

   # QRDA Cat I + Cat III against Cypress CVU+
   QRDA_CVU_CAT1_CMD='curl -fsS -F "file=@$QRDA_FILE" http://<cypress-host>/api/validate/cat1' \
   QRDA_CVU_CAT3_CMD='curl -fsS -F "file=@$QRDA_FILE" http://<cypress-host>/api/validate/cat3' \
     ./scripts/qrda-validate.sh

   # QPP JSON against CMS QPP Sandbox
   QPP_VALIDATE_CMD='curl -fsS -H "Authorization: Bearer $QPP_SANDBOX_TOKEN" -H "Content-Type: application/json" --data-binary "@$QPP_FILE" https://qpp.cms.gov/api/submissions/validate' \
     ./scripts/qpp-validate.sh
   ```
3. Confirm `apps/api/test-fixtures/fhir/validator-results.json` records `externalCvuValidated: true` and `externalSandboxValidated: true`, check `/admin/ops/conformance`, and archive the validator receipts before removing "not submission-ready" notices.

---

### 9. `EB-13` — UDAP PKI & TEFCA / HIE Enrollment

- **Why you must run this:** Requires X.509 client identity certificates with a `uniformResourceIdentifier` (URI) SAN issued by a UDAP/TEFCA-recognized CA (never Let's Encrypt — Let's Encrypt only issues DNS SANs and is not in a TEFCA trust community).
- **Steps:** Follow `docs/EMPI-UDAP-ENROLLMENT.md` end-to-end:
  1. Obtain sandbox certs from the UDAP test CA (`udap.org` / EMR Direct) or production certs through your QHIN / aggregator (Health Gorilla, 1upHealth, eHealth Exchange) Subparticipant agreement.
  2. Populate `UDAP_ENABLED=true`, `UDAP_ISSUER=https://medgnosis.app`, `UDAP_REGISTRATION_ENDPOINT`, `UDAP_PRIVATE_KEY`, and `UDAP_CERT_CHAIN` in `.env.production`.
  3. Restart `medgnosis-api` and validate Dynamic Client Registration against the sandbox server.

---

### 10. `EB-14` — Live External Payer, Claims & HL7v2 / ADT Event Feeds

- **Why you must run this:** Requires signed data-sharing agreements with health plans / hospitals. Until connected, Inpatient Surveillance honestly displays its `Simulated data` badge.
- **Steps:**
  1. Establish payer attribution roster SFTP/FHIR Bulk feeds and payer Claims/ExplanationOfBenefit (`$export`) credentials.
  2. Stand up the live HL7v2 ORU/ADT feed (or FHIR Subscription webhook) into the surveillance ingest pipeline.
  3. Update `/home/smudoshi/Github/Medgnosis/.env.production`:
     ```dotenv
     SURVEILLANCE_SOURCE=hl7v2
     SURVEILLANCE_ALLOW_SIMULATOR_TICK=false
     ```
  4. Restart `medgnosis-api` and `medgnosis-worker`, and verify `/surveillance` clears the `Simulated data` notice.

---

## Phase 4 — Enterprise Legal, Clinical & Pilot Governance

### 11. `EB-10` — HIPAA & BAA Evidence Package

Assemble and store in your compliance binder:
1. **Subprocessor / Vendor Inventory:** Host infrastructure, PostgreSQL backups, Authentik IdP, Resend (`noreply@acumenus.net`), Sentry (if `SENTRY_DSN` is set), and any enabled cloud AI providers.
2. **AI Privacy Posture:** Document that production defaults to zero-egress local GPU **`ollama` (`medgemma2`)** (`phiMode: full`). If enabling Anthropic, Gemini, or OpenAI for PHI, attach the executed **HIPAA Business Associate Agreement** before setting `ANTHROPIC_BAA_SIGNED=true`, `GEMINI_BAA_SIGNED=true`, or `OPENAI_BAA_SIGNED=true`.
3. **Technical Safeguards Evidence:** Export a sample PHI-free audit log from `/admin/ops/audit`, attach `docs/superpowers/runbooks/role-permission-matrix.md`, and archive the latest `npm audit` (0 critical / 0 high) + `verify:release` logs.

### 12. `EB-11` — Clinical Safety Governance Sign-Off

Have the CMIO / Clinical Safety Committee ratify and sign:
1. **Human-Review & Attestation Policy:** AI-assisted drafts (`AIAST`) require licensed clinician review and explicit attestation; zero autonomous order execution.
2. **Alert-Fatigue & Override Thresholds:** Monthly review cadence of `/admin/clinical/ai-cds` CDS Burden & override rates.
3. **EHR Write-Back & EMPI Auto-Merge Policy:** Explicit approval criteria before turning on live external EHR `DocumentReference` relay (`EB-05`) or SanteMPI probabilistic auto-attach (`MPI_ENABLED=true`, after reviewing `mpiCalibration.test.ts` on customer data).

### 13. `EB-12` — Customer Pilot Onboarding & Training Pack

Customize and package these existing guides for your first pilot site:
- Clinician & Admin Handbook: `docs/MEDGNOSIS-INTRODUCTION-GUIDE.md` (9 role-based HOWTO playbooks)
- Admin Operations Runbook: `docs/ADMIN-OPERATOR-GUIDE.md`
- Transparent Boundaries Disclosure: `docs/KNOWN-LIMITATIONS.md`
- Measure Authority Guide: `docs/SQL-MEASURE-GOVERNANCE.md`
- Add your site-specific support escalation contacts, pilot timeline (sandbox → initial Bulk load → DQ scorecard review → clinician training → production cutover), and go/no-go criteria.

---

## Recording Gate Closure

As you complete each `EB-*` item above:
1. Archive the dated evidence artifact (screenshots, CLI logs, signed PDFs, RTO/RPO times) in your compliance/ops repository.
2. Mark the checkbox `[x]` with date and evidence note in:
   - `docs/superpowers/plans/2026-12-22-global-completion-checklist.md`
   - `docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md`
   - `packages/shared/src/roadmap/ledger.ts` (so the Admin Console **Roadmap Ledger** reflects the live completion status automatically).
