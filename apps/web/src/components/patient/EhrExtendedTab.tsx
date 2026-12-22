// =============================================================================
// Medgnosis — EHR Extended Clinical Data Tab (GC-13 / D4)
// Surfaces hydrated USCDI / EHR tables (Immunizations, Care Plans, Goals,
// Care Team, Medication Dispenses, Medication Administrations, Service Requests)
// in clean clinician-ready cards (zero raw FHIR JSON).
// =============================================================================

import {
  ClipboardList,
  Loader2,
  Pill,
  Syringe,
  Target,
  Users,
  Activity,
} from 'lucide-react';
import { usePatientEhrExtended } from '../../hooks/useApi.js';

interface EhrExtendedTabProps {
  patientId: string;
}

function fmtDate(val: string | null | undefined): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function EhrExtendedTab({ patientId }: EhrExtendedTabProps) {
  const { data, isLoading, error } = usePatientEhrExtended(patientId);
  const ext = data?.data;

  if (isLoading) {
    return (
      <div className="neo-surface p-8 flex items-center justify-center gap-2 text-dim">
        <Loader2 size={16} className="animate-spin" />
        <span className="text-xs">Loading hydrated EHR clinical records...</span>
      </div>
    );
  }

  if (error || !ext) {
    return (
      <div className="neo-surface p-6 text-xs text-crimson">
        Unable to load extended EHR clinical records for this patient.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
      {/* Immunizations */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Syringe size={13} className="text-emerald" aria-hidden="true" />
            Immunizations
          </h3>
          <span className="sig-chip info font-data tabular-nums">{ext.immunizations.length}</span>
        </div>
        {ext.immunizations.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No immunization records on file.</p>
        ) : (
          <div className="space-y-1.5 max-h-[240px] overflow-y-auto scrollbar-thin">
            {ext.immunizations.map((imm) => (
              <div key={imm.id} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-bright truncate">
                    {imm.name ?? imm.code ?? 'Immunization'}
                  </div>
                  <div className="text-[10.5px] font-data text-dim">
                    {imm.code ? `CVX ${imm.code}` : 'Coded vaccine'}
                    {imm.lot_number ? ` · Lot ${imm.lot_number}` : ''}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="sig-chip optimal">{imm.status ?? 'completed'}</span>
                  <div className="text-[10px] font-data text-ghost mt-0.5">{fmtDate(imm.administered_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Care Plans & Goals */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Target size={13} className="text-info" aria-hidden="true" />
            Care Plans &amp; Goals
          </h3>
          <span className="sig-chip info font-data tabular-nums">
            {ext.carePlans.length} plans · {ext.goals.length} goals
          </span>
        </div>
        {ext.carePlans.length === 0 && ext.goals.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No active care plans or documented goals on file.</p>
        ) : (
          <div className="space-y-2 max-h-[240px] overflow-y-auto scrollbar-thin">
            {ext.carePlans.map((cp) => (
              <div key={`cp-${cp.id}`} className="neo-well p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-bright truncate">{cp.title ?? 'Care Plan'}</span>
                  <span className="sig-chip info">{cp.status ?? 'active'}</span>
                </div>
                {cp.description && <p className="text-[11px] text-dim leading-snug">{cp.description}</p>}
                <div className="text-[10px] font-data text-ghost">
                  {fmtDate(cp.start_date)} → {cp.end_date ? fmtDate(cp.end_date) : 'Ongoing'}
                </div>
              </div>
            ))}
            {ext.goals.map((g) => (
              <div key={`g-${g.id}`} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-bright truncate">
                    {g.description ?? g.item_type ?? 'Care Plan Goal'}
                  </div>
                  <div className="text-[10px] font-data text-ghost">Target: {fmtDate(g.target_date)}</div>
                </div>
                <span className="sig-chip optimal flex-shrink-0">{g.status ?? 'active'}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Care Team */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Users size={13} className="text-violet" aria-hidden="true" />
            Care Team
          </h3>
          <span className="sig-chip info font-data tabular-nums">{ext.careTeam.length}</span>
        </div>
        {ext.careTeam.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No structured care-team members linked yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
            {ext.careTeam.map((m) => (
              <div key={m.id} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-bright truncate">
                    {m.name ?? 'Care Team Member'}
                    {m.is_lead ? ' (Lead)' : ''}
                  </div>
                  <div className="text-[10.5px] text-dim truncate">
                    {m.role ?? 'Clinician'}
                    {m.team_name ? ` · ${m.team_name}` : ''}
                  </div>
                </div>
                <span className="text-[10px] font-data text-ghost flex-shrink-0">
                  {fmtDate(m.joined_date)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Service Requests / Clinical Orders */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <ClipboardList size={13} className="text-amber" aria-hidden="true" />
            Service Requests &amp; Clinical Orders
          </h3>
          <span className="sig-chip info font-data tabular-nums">{ext.serviceRequests.length}</span>
        </div>
        {ext.serviceRequests.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No hydrated service requests on file.</p>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
            {ext.serviceRequests.map((sr) => (
              <div key={sr.id} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-bright truncate">
                    {sr.name ?? sr.order_type ?? 'Service Request'}
                  </div>
                  <div className="text-[10.5px] font-data text-dim">
                    {sr.order_type ?? 'order'}
                    {sr.loinc_code ? ` · LOINC ${sr.loinc_code}` : ''}
                    {sr.cpt_code ? ` · CPT ${sr.cpt_code}` : ''}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="sig-chip caution">{sr.status ?? 'active'}</span>
                  <div className="text-[10px] font-data text-ghost mt-0.5">{fmtDate(sr.ordered_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Medication Dispenses */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Pill size={13} className="text-emerald" aria-hidden="true" />
            Pharmacy Dispenses
          </h3>
          <span className="sig-chip info font-data tabular-nums">{ext.medicationDispenses.length}</span>
        </div>
        {ext.medicationDispenses.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No pharmacy dispense events recorded.</p>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
            {ext.medicationDispenses.map((md) => (
              <div key={md.id} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-bright truncate">{md.name ?? md.code ?? 'Medication'}</div>
                  <div className="text-[10.5px] font-data text-dim">
                    {md.quantity_value != null ? `${md.quantity_value} ${md.quantity_unit ?? ''}`.trim() : 'Dispensed'}
                    {md.days_supply != null ? ` · ${md.days_supply}d supply` : ''}
                    {md.performer ? ` · ${md.performer}` : ''}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="sig-chip optimal">{md.status ?? 'completed'}</span>
                  <div className="text-[10px] font-data text-ghost mt-0.5">{fmtDate(md.dispensed_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Medication Administrations */}
      <section className="neo-surface p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-bright flex items-center gap-1.5">
            <Activity size={13} className="text-info" aria-hidden="true" />
            Medication Administrations
          </h3>
          <span className="sig-chip info font-data tabular-nums">{ext.medicationAdministrations.length}</span>
        </div>
        {ext.medicationAdministrations.length === 0 ? (
          <p className="text-xs text-dim neo-well p-3">No inpatient/clinic medication administrations recorded.</p>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin">
            {ext.medicationAdministrations.map((ma) => (
              <div key={ma.id} className="neo-well p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-bright truncate">{ma.name ?? ma.code ?? 'Medication'}</div>
                  <div className="text-[10.5px] text-dim truncate">
                    {ma.dosage_text ?? 'Administered'}
                    {ma.performer ? ` · ${ma.performer}` : ''}
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <span className="sig-chip info">{ma.status ?? 'completed'}</span>
                  <div className="text-[10px] font-data text-ghost mt-0.5">{fmtDate(ma.administered_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
