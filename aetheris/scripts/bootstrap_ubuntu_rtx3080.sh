#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENGINE_DIR="${ROOT_DIR}/aegis-clinical-engine"

echo "=================================================================="
echo " AETHERIS // Ubuntu RTX 3080 Dev Server Preflight & Bootstrap"
echo "=================================================================="

# 1. Python check
if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERROR] python3 not found. Install Python 3.11+ first (sudo apt install python3 python3-venv)."
  exit 1
fi
PY_VER="$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}")')"
echo "[OK] Python ${PY_VER}"

# 2. Hardware / GPU check
if command -v nvidia-smi >/dev/null 2>&1; then
  GPU_INFO="$(nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader | head -n 1)"
  echo "[OK] NVIDIA GPU detected: ${GPU_INFO}"
else
  echo "[WARN] nvidia-smi not found — CPU/offline deterministic mode works fine; install NVIDIA driver + Container Toolkit before running MedGemma 2 CUDA containers."
fi

# 3. Docker & Compose check
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  echo "[OK] $(docker compose version)"
else
  echo "[WARN] Docker / docker compose v2 not detected — required for Postgres/TimescaleDB, Redis, HAPI FHIR, and llama.cpp CUDA containers."
fi

# 4. Environment file setup
if [ ! -f "${ENGINE_DIR}/.env" ]; then
  cp "${ENGINE_DIR}/.env.ubuntu-rtx3080.example" "${ENGINE_DIR}/.env"
  echo "[OK] Created aegis-clinical-engine/.env from Ubuntu RTX 3080 preset"
else
  echo "[OK] Existing aegis-clinical-engine/.env preserved"
fi

# 5. Optional uv virtual environment sync
if command -v uv >/dev/null 2>&1; then
  echo "[INFO] uv detected ($(uv --version)). Run 'cd aegis-clinical-engine && uv sync --extra dev' when online to install FastAPI/Uvicorn/pytest."
else
  echo "[INFO] uv not installed yet (optional: curl -LsSf https://astral.sh/uv/install.sh | sh)."
fi

# 6. Seed US Core FHIR R4 synthetic panel (4 curated patients + 1,648-adult panel)
echo ""
echo "[STEP] Seeding 1,648-patient US Core FHIR R4 panel..."
(cd "${ENGINE_DIR}" && python3 scripts/seed_fhir_panel.py --output ./data/fhir_seed --panel-size 1648)

# 7. Run full deterministic clinical + Layer 4 adversarial safety verification suite
echo ""
echo "[STEP] Running Golden-Patient + Adversarial Layer 4 Verification Gate tests..."
(cd "${ENGINE_DIR}" && python3 -m unittest discover -s tests -v)

echo ""
echo "=================================================================="
echo " AETHERIS Ubuntu Bootstrap Complete!"
echo " Next commands:"
echo "   make docker-core     # Postgres 17 (TimescaleDB) + Redis + HAPI FHIR R4"
echo "   make up-dev          # Live API (:8000) + Cockpit UI (:8765)"
echo "   make docker-rtx3080  # After placing GGUF weights in aegis-clinical-engine/models/"
echo "=================================================================="
