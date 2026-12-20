# Medgnosis — Agent Initialization & Engineering Guardrails

Read **[docs/KNOWLEDGE_BASE.md](docs/KNOWLEDGE_BASE.md)** first for the complete architecture, locked-in Medgnosis + Aetheris overhaul decisions, zero-loss legacy preservation matrix, and validation commands.

## Mandatory Pre-Flight Rules

1. **CRITICAL — Live Production Auto-Deploy (`scripts/auto-deploy.sh`):**
   - `medgnosis-auto-deploy` is active on this host and polls `/home/smudoshi/Github/Medgnosis` every 60 seconds for `.ts/.tsx/.css/.html` changes in `apps/api/src`, `apps/web/src`, `packages/shared/src`, and `packages/db/src` — **regardless of git branch**.
   - **NEVER edit or checkout overhaul source files directly in `/home/smudoshi/Github/Medgnosis`.** Always develop in an isolated `git worktree` (e.g. `git worktree add ../Medgnosis-aetheris -b feat/aetheris-overhaul`) and merge to `main` only when intentionally deploying to production (`https://medgnosis.acumenus.net`).
2. **Protected Authentication System (`.claude/rules/auth-system.md`):**
   - Do not modify, weaken, or remove auth endpoints, `must_change_password` JWT/modal enforcement, OIDC/MFA flows, or Resend sender (`noreply@acumenus.net`) without explicit user authorization.
3. **Current-State Source of Truth:**
   - Check `docs/superpowers/current-state.md`, `docs/superpowers/plans/2026-06-18-medgnosis-application-completion-plan.md`, and `docs/superpowers/EXTERNAL-BLOCKED-ITEMS.md` before reopening historical plans.
4. **Aetheris HFE & FDA §3060 Non-Device CDS Guardrails (`aetheris/UBUNTU_MIGRATION_HANDOFF.md`):**
   - Never display raw FHIR JSON in clinician-facing drawers; never let LLMs perform deterministic clinical math or override Layer 2/4 hard drug-safety vetoes; SQL remains the authoritative measure evaluator (`MEASURE_EVALUATOR=sql`) unless promoted per-measure with accepted evidence.
