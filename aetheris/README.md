# AETHERIS // Clinical Population Command & Patient De-Obfuscation Platform

A **22nd-century adaptive neomorphic clinical cockpit** paired with a **4-Layer Neuro-Symbolic Clinical Intelligence Engine** designed for diligent, zero-click application of evidence-based guidelines across primary and secondary care (FDA §3060 Non-Device CDS).

## Repository Layout

```text
aetheris/
├── aegis-clinical-cockpit/        # Dual-mode (Dark Obsidian / Ceramic Light) Frontend Cockpit
├── aegis-clinical-engine/         # 4-Layer Neuro-Symbolic Python Engine + FHIR R4 + MedGemma 2 Gateway
├── docs/                          # Full HFE UI Specs + Neuro-Symbolic Architecture & Phase 0–6 Plan
├── scripts/
│   └── bootstrap_ubuntu_rtx3080.sh  # Preflight & automated setup for Ubuntu + RTX 3080 dev server
├── UBUNTU_MIGRATION_HANDOFF.md    # Complete Ubuntu migration guide + Antigravity session resume prompt
└── Makefile                       # Unified root commands
```

## 2-Minute Launch on Ubuntu Dev Server (i9-10900K · RTX 3080 10 GB · 128 GB DDR4)

```bash
# 1. Run preflight checks, configure .env, seed 1,648-patient FHIR R4 panel, and run all 12 tests
./scripts/bootstrap_ubuntu_rtx3080.sh

# 2. Boot PostgreSQL 17 (TimescaleDB + pgvector) + Redis 7 + HAPI FHIR R4
make docker-core

# 3. Start the live Python Clinical Engine (:8000) and Cockpit UI (:8765)
make up-dev
```

Open `http://127.0.0.1:8765/` (or `http://<ubuntu-lan-ip>:8765/` from your Mac). The cockpit automatically detects the live engine on port `8000` and illuminates **`Live Engine · FHIR R4`**.

See [UBUNTU_MIGRATION_HANDOFF.md](./UBUNTU_MIGRATION_HANDOFF.md) for NVIDIA Container Toolkit / MedGemma 2 GGUF setup (`make docker-rtx3080`) and the Phase 1–6 continuation prompt.
