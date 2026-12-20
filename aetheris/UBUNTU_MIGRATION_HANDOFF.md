# AETHERIS // Ubuntu Dev Server Migration & Continuation Handoff

**Packaged from Mac (`x86_64`, 32 GB RAM, RX 6900 XT) → Target Ubuntu Dev Machine (`Intel i9-10900K`, `NVIDIA RTX 3080 10 GB`, `128 GB DDR4`, `4 TB SSD`)**

---

## 1. Transfer & Unpack on Ubuntu

### Option A — Direct `scp` from Mac to Ubuntu
```bash
# Run on your Mac:
scp /Users/sudoshi/Github/waynes-world/aetheris-ubuntu-handoff.tar.gz \
    /Users/sudoshi/Github/waynes-world/aetheris-ubuntu-handoff.tar.gz.sha256 \
    <ubuntu-user>@<ubuntu-ip>:~/
```

### Unpack & Verify Integrity on Ubuntu
```bash
# Run on your Ubuntu dev machine:
sha256sum -c ~/aetheris-ubuntu-handoff.tar.gz.sha256
mkdir -p ~/Github
tar -xzf ~/aetheris-ubuntu-handoff.tar.gz -C ~/Github
cd ~/Github/aetheris
```

### (Optional) Initialize as its Own Clean Git Repo on Ubuntu
```bash
cd ~/Github/aetheris
git init -b main
git add .
git commit -m "Phase 0: AETHERIS Clinical Cockpit & 4-Layer Neuro-Symbolic Engine"
```

---

## 2. Bootstrap & Verify on Ubuntu (2 Minutes)

```bash
cd ~/Github/aetheris
chmod +x scripts/bootstrap_ubuntu_rtx3080.sh
./scripts/bootstrap_ubuntu_rtx3080.sh
```

What the bootstrap script does automatically:
1. Verifies Python ≥ 3.11, `uv` (or `pip`), Docker + Compose v2, `nvidia-smi`, and NVIDIA Container Toolkit readiness.
2. Copies `aegis-clinical-engine/.env.ubuntu-rtx3080.example` → `aegis-clinical-engine/.env` (if not already present).
3. Generates / refreshes the 1,648-patient US Core FHIR R4 synthetic panel (`aegis-clinical-engine/data/fhir_seed/`).
4. Runs the 12-test Golden-Patient + Adversarial Layer 4 Safety Gate suite (`12/12` must pass in <100 ms).
5. Optionally installs FastAPI/Uvicorn/asyncpg/httpx via `uv sync --extra dev` if `uv` is installed.

### Start Core Infrastructure + Live App
```bash
# Terminal 1 (Docker core: PostgreSQL 17/TimescaleDB/pgvector + Redis 7 + HAPI FHIR R4)
make docker-core

# Terminal 2 (Live Clinical Engine API on :8000 — binds 0.0.0.0 so Mac LAN browsers work too!)
make run-api        # zero-dependency stdlib server
# OR after `uv sync`:
make run-fastapi    # full FastAPI + Uvicorn with Swagger at http://<ubuntu-ip>:8000/docs

# Terminal 3 (Cockpit UI on :8765)
make run-cockpit
```

> **LAN Preview Tip:** `aegis-clinical-cockpit/js/api-bridge.js` dynamically resolves `window.location.hostname`, so opening `http://<ubuntu-ip>:8765/` from your Mac automatically talks to `http://<ubuntu-ip>:8000`.

---

## 3. Enabling Dual MedGemma 2 on RTX 3080 (10 GB VRAM) + 128 GB DDR4

Your Ubuntu server's **RTX 3080 (10 GB VRAM) + 128 GB DDR4 RAM** is configured in `aegis-clinical-engine/docker-compose.yml` (`--profile rtx3080-llm`) to run **both** MedGemma 2 tiers simultaneously within ~8.0 GB total VRAM (leaving ~2 GB headroom):

| Tier | Model | Port | Placement | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Tier-A (Fast Extractor)** | `medgemma-2-e4b-it-Q4_K_M.gguf` (~3.2 GB) | `:8081` | **100% RTX 3080 VRAM** (`--ctx-size 16384`, Q8 KV) | Async unstructured note / PDF / OTC NSAID extraction with verbatim span offsets |
| **Tier-B (Deep Reasoner)** | `medgemma-2-26b-moe-it-Q4_K_M.gguf` (~16 GB, ~4B active) | `:8082` | **Hybrid**: Attention + KV on RTX 3080 (`~4.2 GB`) + Routed FFN experts in **128 GB DDR4** (`--override-tensor "\.ffn_.*_exps\.=CPU"`, 16 threads on i9-10900K) | Complex differential reasoning, structured A&P drafting, patient AVS narrative |

### Steps to Activate Live MedGemma 2
1. Ensure NVIDIA Container Toolkit is installed for Docker GPU passthrough:
   ```bash
   docker run --rm --gpus all nvidia/cuda:12.4.1-base-ubuntu22.04 nvidia-smi
   ```
2. Place the two GGUF model files into `aegis-clinical-engine/models/`:
   - `medgemma-2-e4b-it-Q4_K_M.gguf`
   - `medgemma-2-26b-moe-it-Q4_K_M.gguf`
   *(Alternative while awaiting exact GGUF quantization: run Ollama natively on Ubuntu with `ollama pull` and point `LLM_EXTRACTOR_BASE_URL` / `LLM_SYNTH_BASE_URL` in `.env` to `http://127.0.0.1:11434/v1`.)*
3. Boot the full GPU stack:
   ```bash
   make docker-rtx3080
   ```
4. In `aegis-clinical-engine/.env`, flip:
   ```env
   LLM_MODE=openai_compatible
   ```
   and restart the Python API.

---

## 4. Exact Completed State (Phase 0 Done & Verified)

### Completed Frontend (`aegis-clinical-cockpit/`)
- **Dual-Mode 22nd-Century Neomorphism**: Dark Obsidian default + Daylight Ceramic Alabaster (`L`).
- **Tier 1 (Population Command · 1,648 Adults)** + **Tier 2 (4 Full Patient Drill-Downs: Marcus Vance 62M, Elena Morales 58F, David Okafor 71M, Priya Nair 51F)** connected via top nav bar + `P` hotkey.
- **Ultra-Narrow Left Clinical Navigation Rail** (`184px` / `52px` collapsible via `[`), strictly ordered Critical Safety Top → Guidelines Mid → Background Context Bottom, with **Global Controls** (`Hover-Agg: ON [A]`, `Compare All`, `⚡ Stage Critical Gaps` / `⚡ Stage All Protocols`) docked at the bottom of the left rail.
- **Full-Viewport Population Command Layout**: `.is-viewport-fit` stretches the Left Rail, Actionable Clinical Leverage Matrix (`ResizeObserver` aspect-matched SVG), and Ranked Actionable Queue (all 26 patients scrollable) evenly to the bottom dock with zero wasted vertical space.
- **Clinician-First Bottom EHR "To-Do" Drawers (`S`)**: **Zero raw JSON** (grouped To-Do checklist + ready-to-sign A&P / Huddle Brief + Pre-Commit Safety Guardrails & Patient AVS) + clear post-action handoff banners after `Apply Optimal Bundle`.
- **Hover-Morphing 2×2 Organ Labs + Auto Differentials**, **Always-On Hover Longitudinal Vitals Graph** (with full 4-digit years `Jun 2024 – Dec 2026`), and **Progress Notes Summary** under Background Demographics.
- **Live API Bridge (`js/api-bridge.js`)**: Auto-detects `:8000`, updates status pill to `Live Engine · FHIR R4 (<ms>ms)`, and routes panel delegation and patient EHR commits through Layer 4 verification.

### Completed Backend (`aegis-clinical-engine/`)
- **Layer 1**: `services/fhir/adapter.py` (`LocalSeedFHIRAdapter` + `HapiRestFHIRAdapter`) + `scripts/seed_fhir_panel.py` (4 US Core R4 bundles + 1,648-patient NDJSON panel).
- **Layer 2 (Deterministic Clinical Core)**: `models.py`, `terminology.py`, `calculators.py` (CKD-EPI 2021, Cockcroft-Gault, FIB-4, De Ritis, KDIGO, calibrated AHA PREVENT™, CHA₂DS₂-VASc, Anion Gap, BUN/Cr, TG/HDL), `velocity.py`, `safety.py`, `guidelines.py`.
- **Layer 3 & 4**: `services/ai_orchestrator/gateway.py` (OpenAI-compatible MedGemma 2 client + verbatim span verifier + negation-aware offline fallback) + `services/ai_orchestrator/verifier.py` (Deterministic Verification Gate + append-only `AuditLedger`).
- **API & Tests**: `services/api/service.py`, `app_fastapi.py`, `dev_server.py`, and `tests/test_clinical_engine.py` (**12/12 passing in 0.056s**; live `:8765 ↔ :8000` E2E verified).

---

## 5. Strict Design & Regulatory Guardrails (Do Not Regress)
1. **Never display raw FHIR JSON** in clinician-facing drawers (FHIR R4 runs silently underneath).
2. **Never re-add** `"Zero-Click Synthesis"` filler banners or `"57% EHR Accuracy Gap Solver"` copy.
3. Keep Left Navigation Rail narrow (`184px` / `52px` collapsed), Critical Top → Context Bottom, with Global Controls docked at bottom of left rail.
4. Keep hover **Longitudinal Vitals Graph** with 4-digit years (`2024–2026`), **Progress Notes Summary** under Demographics, clear post-action handoff banners, and full-viewport vertical stretch on Population Command.
5. **FDA §3060 Non-Device CDS**: Never let LLMs compute deterministic clinical math or override hard drug-safety vetoes (Layer 2 + Layer 4 remain authoritative).

---

## 6. Copy-Paste Prompt to Resume Immediately in Antigravity on Ubuntu

Open `~/Github/aetheris` on your Ubuntu dev server and paste:

> I migrated **AETHERIS** from my Mac to this Ubuntu dev machine (`i9-10900K / RTX 3080 10 GB / 128 GB DDR4 / 4 TB SSD`).
> Please read `UBUNTU_MIGRATION_HANDOFF.md` and `docs/ARCHITECTURE_AND_DEV_PLAN.md` first so you have the full architecture, completed Phase 0 status, and strict HFE UI + FDA §3060 guardrails.
>
> Then let's start **Phase 1 & Phase 2** on this server:
> 1. Verify Docker (`postgres` TimescaleDB, `redis`, `hapi-fhir`) and seed our 4 golden patients + 1,648-patient panel into HAPI FHIR R4 & PostgreSQL.
> 2. Hydrate the frontend cockpit (`aegis-clinical-cockpit/`) dynamically from the live FastAPI engine (`aegis-clinical-engine/`) instead of static JS fixtures.
> 3. Wire live **MedGemma 2** on my RTX 3080 10 GB + 128 GB DDR4 (`--profile rtx3080-llm` or local Ollama) with real SSE streaming and Layer 4 deterministic verification.
