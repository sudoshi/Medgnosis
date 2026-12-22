#!/usr/bin/env bash
# =============================================================================
# Medgnosis — DEQM conformance check (Da Vinci DEQM 5.0.0)
# Validates all DEQM Gaps-in-Care document Bundles (open-gap, closed-gap,
# prospective-gap) and records validator run summary for Conformance telemetry.
# =============================================================================
set -euo pipefail

VALIDATOR="${VALIDATOR_JAR:-validator_cli.jar}"
DEQM_DIR="apps/api/test-fixtures/fhir/deqm"
RESULTS_FILE="apps/api/test-fixtures/fhir/validator-results.json"
TX_SERVER="${FHIR_VALIDATOR_TX:-n/a}"
TX_CACHE="${FHIR_VALIDATOR_TX_CACHE:-n/a}"

if [ ! -f "$VALIDATOR" ]; then
  echo "validator_cli.jar not found (set VALIDATOR_JAR or place it in CWD)." >&2
  exit 1
fi

FIXTURES=("$DEQM_DIR"/*.json)

java -jar "$VALIDATOR" \
  "${FIXTURES[@]}" \
  -version 4.0.1 \
  -ig hl7.fhir.us.davinci-deqm#5.0.0 \
  -level error \
  -tx="$TX_SERVER" \
  -txCache="$TX_CACHE"

node -e '
  const fs = require("fs");
  const path = process.argv[1];
  const count = Number(process.argv[2]);
  const prev = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) : {};
  prev.deqm = {
    status: "passed",
    errors: 0,
    fixturesValidated: count,
    igs: ["hl7.fhir.us.davinci-deqm#5.0.0"],
    validatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path, JSON.stringify(prev, null, 2) + "\n");
' "$RESULTS_FILE" "${#FIXTURES[@]}"
