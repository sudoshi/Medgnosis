#!/usr/bin/env bash
# =============================================================================
# Medgnosis — FHIR conformance check (US Core 7.0.0 + QI-Core 7.0.2)
# Validates all golden FHIR/QI-Core/MeasureReport/SuperNote fixtures and records
# the latest validator run summary for ConformanceDqPage telemetry (GC-37).
# =============================================================================
set -euo pipefail

VALIDATOR="${VALIDATOR_JAR:-validator_cli.jar}"
FIXTURES_DIR="apps/api/test-fixtures/fhir"
RESULTS_FILE="$FIXTURES_DIR/validator-results.json"
TX_SERVER="${FHIR_VALIDATOR_TX:-n/a}"
TX_CACHE="${FHIR_VALIDATOR_TX_CACHE:-n/a}"

if [ ! -f "$VALIDATOR" ]; then
  echo "validator_cli.jar not found (set VALIDATOR_JAR or place it in CWD)." >&2
  exit 1
fi

FIXTURES=()
for f in "$FIXTURES_DIR"/*.json; do
  [ "$(basename "$f")" = "validator-results.json" ] && continue
  FIXTURES+=("$f")
done

java -jar "$VALIDATOR" \
  "${FIXTURES[@]}" \
  -version 4.0.1 \
  -ig hl7.fhir.us.core#7.0.0 \
  -ig hl7.fhir.us.qicore#7.0.2 \
  -level error \
  -tx="$TX_SERVER" \
  -txCache="$TX_CACHE"

node -e '
  const fs = require("fs");
  const path = process.argv[1];
  const count = Number(process.argv[2]);
  const prev = fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) : {};
  prev.fhir = {
    status: "passed",
    errors: 0,
    fixturesValidated: count,
    igs: ["hl7.fhir.us.core#7.0.0", "hl7.fhir.us.qicore#7.0.2"],
    validatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path, JSON.stringify(prev, null, 2) + "\n");
' "$RESULTS_FILE" "${#FIXTURES[@]}"
