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
   - Never display raw FHIR JSON in clinician-facing drawers; never let LLMs perform deterministic clinical math or override Layer 2/4 hard drug-safety vetoes; SQL is the only measure evaluator; the CQL engine, QDM bridge, semantic-drift review and CQL promotion were retired 2026-12-20 (owner decision: drift is a regulator concern, not a clinician one). Do not reintroduce a second evaluator without an owner decision.
5. **Replace, then remove — no dead code (core practice, owner directive 2026-12-20):**
   - When a screen, route, service or feature is superseded or retired, delete the old implementation in the same change set: component, route, API handler, service, tests, E2E mocks, nav/registry entries, Abby tool targets and types. Git history is the archive; never keep unrouted files "for reference", and never import from a legacy file into a live one.
   - **Prove parity before deleting.** Diff the API calls and controls of the old and new code. Every capability the old code had must be reachable in the new UI, or deliberately retired and recorded in the active plan. The 2026-12-20 Admin rebuild silently lost Measure Governance and EHR client configuration because this step was skipped.
   - **Retiring code never deletes data.** Tables and rows stay until a separate drop migration the owner has explicitly confirmed.
   - Before merging, list the deletions (`git diff --stat main...HEAD --diff-filter=D`) and run both `tsc --noEmit` and `vite build`; the build catches unresolved imports that tsc misses.
6. **Core Clinical AI Ethos — AI Augments, It Never Replaces the Human Element:**
   - **Abby is strictly a clinician-only ambient harness.** Abby must **NEVER** interact with, speak to, message, or surface UI to patients—only authenticated clinicians and authorized care/operations staff should know Abby exists.
   - All clinical communication, shared decision-making, attestation (`attested: true`), and delivery of written patient materials (such as After-Visit Summaries) occur exclusively through the licensed clinician. AI augments clinical cognition behind the scenes; it never steps between clinician and patient.
