# AETHERIS Clinical Intelligence Engine (`aegis-clinical-engine`)

Production-architected **4-Layer Neuro-Symbolic Clinical Decision De-Obfuscation Engine** powering the **AETHERIS Two-Tier Cockpit** (`../aegis-clinical-cockpit/`).

## Hardware Profiles Supported Out of the Box

| Environment | Hardware | Command | MedGemma 2 Runtime |
| :--- | :--- | :--- | :--- |
| **Mac Dev Workstation (Current)** | 32 GB RAM + AMD RX 6900 XT | `make seed && make test && make run-api` (optional `make docker-mac`) | Native macOS `ollama serve` running `medgemma2:e4b` (plus `offline_deterministic` zero-GPU CI mode) |
| **Dedicated Linux Dev Server** | i9-10900K + **RTX 3080 (10 GB)** + **128 GB DDR4** + 4 TB SSD | `make docker-rtx3080` | Dual `llama.cpp`: `MedGemma 2 E4B` 100% on RTX 3080 VRAM (`:8081`) + `MedGemma 2 26B MoE (A4B)` hybrid GPU attention + 128 GB DDR4 routed experts (`:8082`) |
| **Cloud HIPAA VPC / On-Prem** | GCP Vertex AI / A100-H100 80 GB | `docker compose --profile core --profile enterprise-vllm up -d` | OpenAI-compatible gateway pointed at Vertex Private Endpoint or air-gapped vLLM |

## 60-Second Quickstart (Zero External Dependencies Required)

```bash
cd aegis-clinical-engine

# 1. Generate valid US Core FHIR R4 Bundles (4 full clinical archetypes + 1,648-patient panel)
make seed

# 2. Run the Golden-Patient + Adversarial Layer 4 Verification Gate test suite
make test

# 3. Launch the live Clinical Intelligence API on http://127.0.0.1:8000
make run-api
```

Then open the AETHERIS frontend at http://127.0.0.1:8765/ — it automatically detects the live Python engine on `:8000` and displays **`LIVE ENGINE · FHIR R4`**.
