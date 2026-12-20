"""
Zero-Dependency Live Python Workstation HTTP Server (Python 3.14 stdlib ThreadingHTTPServer).
Runs the EXACT same AetherisClinicalService endpoints as app_fastapi.py without requiring pip installs.
"""

from __future__ import annotations

import argparse
import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from services.api.service import AetherisClinicalService


def make_handler(service: AetherisClinicalService) -> type[BaseHTTPRequestHandler]:
    class AetherisHandler(BaseHTTPRequestHandler):
        def _send_json(self, payload: dict, status: int = HTTPStatus.OK) -> None:
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.end_headers()
            self.wfile.write(body)

        def do_OPTIONS(self) -> None:
            self.send_response(HTTPStatus.NO_CONTENT)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
            self.end_headers()

        def do_GET(self) -> None:
            path = urlparse(self.path).path.rstrip("/")
            try:
                if path == "/healthz":
                    return self._send_json(service.health())
                parts = [p for p in path.split("/") if p]
                if len(parts) == 5 and parts[:3] == ["api", "v1", "panel"] and parts[4] == "command":
                    return self._send_json(service.get_panel_command(parts[3]))
                if len(parts) == 5 and parts[:3] == ["api", "v1", "patients"] and parts[4] == "cockpit":
                    return self._send_json(service.get_patient_cockpit(parts[3]))
                return self._send_json({"error": "Not found", "path": path}, HTTPStatus.NOT_FOUND)
            except FileNotFoundError as exc:
                return self._send_json({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except Exception as exc:
                return self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

        def do_POST(self) -> None:
            path = urlparse(self.path).path.rstrip("/")
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8"))
            try:
                parts = [p for p in path.split("/") if p]
                if len(parts) == 5 and parts[:3] == ["api", "v1", "patients"] and parts[4] == "commit-todo":
                    return self._send_json(service.commit_patient_todo(parts[3], payload))
                if len(parts) == 5 and parts[:3] == ["api", "v1", "panel"] and parts[4] == "delegate":
                    return self._send_json(service.delegate_panel_batch(parts[3], payload))
                return self._send_json({"error": "Not found", "path": path}, HTTPStatus.NOT_FOUND)
            except FileNotFoundError as exc:
                return self._send_json({"error": str(exc)}, HTTPStatus.NOT_FOUND)
            except Exception as exc:
                return self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

        def log_message(self, format: str, *args: object) -> None:  # noqa: A002
            print(f"[AETHERIS-API] {self.address_string()} - {format % args}")

    return AetherisHandler


def main() -> None:
    parser = argparse.ArgumentParser(description="AETHERIS Live Clinical API Dev Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    service = AetherisClinicalService()
    server = ThreadingHTTPServer((args.host, args.port), make_handler(service))
    print(f"AETHERIS Clinical Intelligence Engine listening on http://{args.host}:{args.port} (FHIR: {type(service.fhir).__name__})")
    server.serve_forever()


if __name__ == "__main__":
    main()
