.PHONY: help seed test run-api run-fastapi docker-mac docker-rtx3080 docker-down

help:
	@echo "AETHERIS Clinical Intelligence Engine — Workstation & Server Targets"
	@echo "  make seed            Generate 4 curated FHIR R4 bundles + 1,648-patient synthetic panel"
	@echo "  make test            Run Golden-Patient + Adversarial Layer 4 Safety Veto test suite"
	@echo "  make run-api         Start zero-dependency live Python API server on :8000"
	@echo "  make run-fastapi     Start full FastAPI/Uvicorn server on :8000 (after uv sync)"
	@echo "  make docker-mac      Boot core stack (Postgres/TimescaleDB + Redis + HAPI FHIR) on Mac"
	@echo "  make docker-rtx3080  Boot core + Dual MedGemma 2 llama.cpp (RTX 3080 10GB + 128GB DDR4)"
	@echo "  make docker-down     Stop Docker Compose stack"

seed:
	python3 scripts/seed_fhir_panel.py --output ./data/fhir_seed --panel-size 1648

test:
	python3 -m unittest discover -s tests -v

run-api:
	python3 -m services.api.dev_server --host 127.0.0.1 --port 8000

run-fastapi:
	uvicorn services.api.app_fastapi:app --host 127.0.0.1 --port 8000 --reload

docker-mac:
	docker compose --profile core up -d

docker-rtx3080:
	docker compose --profile core --profile rtx3080-llm up -d

docker-down:
	docker compose --profile core --profile rtx3080-llm --profile enterprise-vllm down
