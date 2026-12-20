.PHONY: help bootstrap seed test run-api run-fastapi run-cockpit up-dev docker-core docker-rtx3080 docker-down

HOST ?= 0.0.0.0

help:
	@echo "AETHERIS Platform — Unified Root Targets (Ubuntu Dev Server / Mac)"
	@echo "  make bootstrap      Run Ubuntu RTX 3080 preflight, .env setup, FHIR seed & 12/12 tests"
	@echo "  make seed           Regenerate 4 US Core FHIR R4 bundles + 1,648-patient panel"
	@echo "  make test           Run Golden-Patient + Adversarial Layer 4 Verification Gate tests"
	@echo "  make docker-core    Boot Postgres 17 (TimescaleDB/pgvector) + Redis 7 + HAPI FHIR R4"
	@echo "  make docker-rtx3080 Boot core + Dual MedGemma 2 llama.cpp (RTX 3080 10GB + 128GB DDR4)"
	@echo "  make docker-down    Stop all Docker Compose services"
	@echo "  make run-api        Run zero-dependency Python clinical engine API on :8000"
	@echo "  make run-fastapi    Run FastAPI/Uvicorn server on :8000 (requires uv sync)"
	@echo "  make run-cockpit    Serve AETHERIS neomorphic cockpit on :8765"
	@echo "  make up-dev         Launch both API (:8000) and Cockpit (:8765) together (Ctrl+C stops both)"

bootstrap:
	./scripts/bootstrap_ubuntu_rtx3080.sh

seed:
	$(MAKE) -C aegis-clinical-engine seed

test:
	$(MAKE) -C aegis-clinical-engine test

docker-core:
	$(MAKE) -C aegis-clinical-engine docker-mac

docker-rtx3080:
	$(MAKE) -C aegis-clinical-engine docker-rtx3080

docker-down:
	$(MAKE) -C aegis-clinical-engine docker-down

run-api:
	cd aegis-clinical-engine && python3 -m services.api.dev_server --host $(HOST) --port 8000

run-fastapi:
	cd aegis-clinical-engine && uv run uvicorn services.api.app_fastapi:app --host $(HOST) --port 8000 --reload

run-cockpit:
	python3 -m http.server 8765 --bind $(HOST) --directory aegis-clinical-cockpit

up-dev:
	@echo "Starting AETHERIS Clinical Engine (http://$(HOST):8000) and Cockpit UI (http://$(HOST):8765)..."
	@trap 'kill 0' INT TERM EXIT; \
	(cd aegis-clinical-engine && python3 -m services.api.dev_server --host $(HOST) --port 8000) & \
	(python3 -m http.server 8765 --bind $(HOST) --directory aegis-clinical-cockpit) & \
	wait
