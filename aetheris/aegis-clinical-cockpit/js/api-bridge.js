/**
 * AETHERIS Frontend <-> Live Python Clinical Intelligence Engine Bridge
 * Connects transparently to http://127.0.0.1:8000 (dev_server.py or uvicorn app_fastapi.py).
 * Gracefully degrades to local deterministic demo mode if the backend is offline.
 */

const DEFAULT_HOST = (typeof window !== 'undefined' && window.location?.hostname)
  ? window.location.hostname
  : '127.0.0.1';
const ENGINE_BASE_URL = (typeof window !== 'undefined' && window.AETHERIS_ENGINE_URL)
  ? window.AETHERIS_ENGINE_URL
  : `http://${DEFAULT_HOST}:8000`;

export const liveEngineState = {
  connected: false,
  health: null,
  lastPanelSweepMs: null
};

export async function probeLiveEngine() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1400);
    const resp = await fetch(`${ENGINE_BASE_URL}/healthz`, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return false;
    const data = await resp.json();
    liveEngineState.connected = data.status === 'ok';
    liveEngineState.health = data;
    if (liveEngineState.connected) {
      // Warm live panel telemetry benchmark
      const pResp = await fetch(`${ENGINE_BASE_URL}/api/v1/panel/dr-rostova/command`);
      if (pResp.ok) {
        const pData = await pResp.json();
        liveEngineState.lastPanelSweepMs = pData.sweepLatencyMs;
      }
    }
    return liveEngineState.connected;
  } catch {
    liveEngineState.connected = false;
    return false;
  }
}

export async function fetchLivePatientEvaluation(patientId) {
  if (!liveEngineState.connected) return null;
  try {
    const resp = await fetch(`${ENGINE_BASE_URL}/api/v1/patients/${encodeURIComponent(patientId)}/cockpit`);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function commitPatientTodoLive(patientId, payload) {
  if (!liveEngineState.connected) return null;
  try {
    const resp = await fetch(`${ENGINE_BASE_URL}/api/v1/patients/${encodeURIComponent(patientId)}/commit-todo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function delegatePanelBatchLive(providerId, protocols) {
  if (!liveEngineState.connected) return null;
  try {
    const resp = await fetch(`${ENGINE_BASE_URL}/api/v1/panel/${encodeURIComponent(providerId)}/delegate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ protocols })
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}
