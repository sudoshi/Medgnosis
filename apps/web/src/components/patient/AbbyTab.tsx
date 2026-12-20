// =============================================================================
// Medgnosis — Abby AI Tab (Embedded Wrapper around Abby 2.0 Glance Engine)
// Keeps classic PatientDetailPage (/patients/:id/classic) powered by the exact
// same context-aware, streaming, tool-capable Abby 2.0 co-pilot.
// =============================================================================

import { AbbyPanel } from '../abby/AbbyPanel.js';

interface AbbyTabProps {
  patientId: string;
}

export function AbbyTab({ patientId }: AbbyTabProps) {
  return <AbbyPanel embedded patientId={patientId} />;
}
