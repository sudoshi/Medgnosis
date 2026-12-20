// =============================================================================
// Admin Pillar I — Clinical AI, HTI-1 Predictive DSI & CDS Alert Burden
// Operationalizes FDA §3060 / ONC HTI-1 FAVES transparency, Layer 4 safety veto
// surveillance, BAA cloud-PHI guardrails, and Bates' CDS alert-burden monitor.
// =============================================================================

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BrainCircuit,
  Lock,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { useAuthStore } from '../../../stores/auth.js';
import { MetricCard, fmtDateTime } from '../helpers.js';
import { AdminActionGuard } from '../components/AdminActionGuard.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import { QueryError } from '../../../components/QueryError.js';
import type {
  AiGovernanceSummary,
  CdsBurdenServiceMetric,
  Hti1SourceAttributeCard,
} from '../types/governance.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function AiCdsGovernancePage() {
  const toast = useToast();
  const qc = useQueryClient();
  const isSuperAdmin = useAuthStore((s) => s.isSuperAdmin());

  const [selectedCard, setSelectedCard] = useState<Hti1SourceAttributeCard | null>(null);
  const [saveGuardOpen, setSaveGuardOpen] = useState(false);

  const [activeProvider, setActiveProvider] = useState('ollama');
  const [aiInsightsEnabled, setAiInsightsEnabled] = useState(false);
  const [ollamaModel, setOllamaModel] = useState('medgemma2');
  const [abbyProvider, setAbbyProvider] = useState('ollama');
  const [abbyTtsEnabled, setAbbyTtsEnabled] = useState(false);

  const govQ = useQuery({
    queryKey: ['admin', 'ai', 'governance'],
    queryFn: () => api.get<AiGovernanceSummary>('/admin/ai/governance'),
    staleTime: 30_000,
  });

  const burdenQ = useQuery({
    queryKey: ['admin', 'cds', 'burden'],
    queryFn: () => api.get<CdsBurdenServiceMetric[] | CdsBurdenServiceMetric>('/cds/burden'),
    staleTime: 60_000,
  });

  const gov = govQ.data?.data;

  useEffect(() => {
    if (!gov) return;
    setActiveProvider(gov.providerConfig.activeProvider);
    setAiInsightsEnabled(gov.providerConfig.aiInsightsEnabled);
    setOllamaModel(gov.providerConfig.ollamaModel);
    setAbbyProvider(gov.providerConfig.abbyProvider);
    setAbbyTtsEnabled(gov.providerConfig.abbyTtsEnabled);
  }, [gov]);

  const saveMut = useMutation({
    mutationFn: (reason: string) =>
      api.patch('/admin/ai/provider', {
        activeProvider,
        aiInsightsEnabled,
        ollamaModel,
        abbyProvider,
        abbyTtsEnabled,
        reason,
      }),
    onSuccess: () => {
      toast.success('Persisted AI & Abby routing settings updated');
      setSaveGuardOpen(false);
      void qc.invalidateQueries({ queryKey: ['admin', 'ai', 'governance'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'command-summary'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to save AI routing settings')),
  });

  const rawBurden = burdenQ.data?.data;
  const burdenList: CdsBurdenServiceMetric[] = Array.isArray(rawBurden)
    ? rawBurden
    : rawBurden && typeof rawBurden === 'object' && 'service_id' in rawBurden
      ? [rawBurden]
      : [];

  return (
    <div className="space-y-4">
      <div className="neo-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--primary-bg)] text-[var(--primary)]">
            <BrainCircuit size={16} strokeWidth={1.7} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-bright">Clinical AI, HTI-1 Predictive DSI &amp; CDS Burden</h2>
            <p className="text-[11px] text-dim">
              MedGemma 2 / Layer 4 deterministic verification vetoes, ONC HTI-1 FAVES source attributes, BAA cloud-PHI gates, and CDS Hooks alert fatigue monitoring
            </p>
          </div>
        </div>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void govQ.refetch();
            void burdenQ.refetch();
          }}
          className="gap-1.5"
        >
          <RefreshCw size={13} className={govQ.isFetching ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </Button>
      </div>

      {govQ.isError && <QueryError what="AI governance telemetry" onRetry={() => void govQ.refetch()} />}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Active AI Provider"
          value={gov?.providerConfig.activeProvider.toUpperCase() ?? null}
          sub={gov?.providerConfig.anthropicBaaSigned ? 'Anthropic BAA Signed' : 'Local GPU / Cloud BAA Gated'}
          color="teal"
        />
        <MetricCard
          label="Aetheris GPU Sidecar"
          value={gov?.aetherisSidecar.reachable ? 'REACHABLE' : gov?.aetherisSidecar.status.toUpperCase() ?? null}
          sub={gov?.aetherisSidecar.synthModel ?? 'Deterministic TS fallback active'}
          color={gov?.aetherisSidecar.reachable ? 'emerald' : 'amber'}
        />
        <MetricCard
          label="Layer 4 Safety Vetoes (30d)"
          value={gov?.layer4Vetoes30d.total ?? null}
          sub={gov?.layer4Vetoes30d.latestAt ? `Latest ${fmtDateTime(gov.layer4Vetoes30d.latestAt)}` : 'Zero vetoes in 30d'}
          color={(gov?.layer4Vetoes30d.total ?? 0) > 0 ? 'amber' : 'emerald'}
        />
        <MetricCard
          label="Clinician AI Consent"
          value={gov ? `${gov.consentCoverage.adoptionPct}%` : null}
          sub={gov ? `${gov.consentCoverage.consentedUsers}/${gov.consentCoverage.activeUsers} active users` : undefined}
          color="teal"
        />
      </div>

      {/* Provider Governance + Layer 4 Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        <section className="xl:col-span-7 neo-surface p-4 space-y-3.5">
          <div className="flex items-center justify-between border-b border-edge/25 pb-2.5">
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
                Persisted AI &amp; Abby Provider Routing
              </h3>
              <p className="text-[10.5px] text-dim">
                Secrets stay strictly in environment variables; cloud Anthropic requires <code className="font-data">ANTHROPIC_BAA_SIGNED=true</code>.
              </p>
            </div>
            {!isSuperAdmin && (
              <span className="sig-chip nominal text-[9px]">
                <Lock size={10} />
                <span>Super-Admin Edit Only</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-dim">Clinical AI Provider</span>
              <Select value={activeProvider} onValueChange={setActiveProvider} disabled={!isSuperAdmin}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ollama">Ollama Local GPU (Zero-BAA)</SelectItem>
                  <SelectItem value="anthropic">Anthropic Claude (BAA Required)</SelectItem>
                  <SelectItem value="offline">Offline Deterministic Core Only</SelectItem>
                </SelectContent>
              </Select>
            </label>

            <label className="space-y-1">
              <span className="text-xs text-dim">Abby 2.0 Co-Pilot Provider</span>
              <Select value={abbyProvider} onValueChange={setAbbyProvider} disabled={!isSuperAdmin}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ollama">Ollama (MedGemma / Local)</SelectItem>
                  <SelectItem value="gemini">Gemini 2.5 Flash / Pro</SelectItem>
                  <SelectItem value="offline">Deterministic Offline Fallback</SelectItem>
                </SelectContent>
              </Select>
            </label>

            <label className="space-y-1">
              <span className="text-xs text-dim">Local Ollama Model</span>
              <Input
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                disabled={!isSuperAdmin}
                className="h-8 font-data text-xs"
              />
            </label>

            <div className="flex flex-col justify-center gap-2 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-dim">AI Insights Enabled</span>
                <Switch
                  checked={aiInsightsEnabled}
                  onCheckedChange={setAiInsightsEnabled}
                  disabled={!isSuperAdmin}
                />
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-dim">Abby HD Voice TTS</span>
                <Switch
                  checked={abbyTtsEnabled}
                  onCheckedChange={setAbbyTtsEnabled}
                  disabled={!isSuperAdmin}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-edge/20">
            <span className="text-[10.5px] text-ghost">
              {gov?.providerConfig.persistedUpdatedAt
                ? `Last updated ${fmtDateTime(gov.providerConfig.persistedUpdatedAt)} by ${gov.providerConfig.persistedUpdatedBy ?? 'admin'}`
                : 'Using environment defaults (not yet persisted to ai_provider_settings)'}
            </span>
            {isSuperAdmin && (
              <Button size="sm" onClick={() => setSaveGuardOpen(true)} className="gap-1.5">
                <Save size={13} />
                <span>Save Routing Policy</span>
              </Button>
            )}
          </div>
        </section>

        <section className="xl:col-span-5 neo-surface p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert size={14} className="text-amber" />
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
              Layer 4 Deterministic Verification Gate (30d)
            </h3>
          </div>
          <p className="text-[11px] text-dim">
            Hard pharmacologic, allergy, renal-dosing, and numeric-fidelity vetoes are non-overridable by any LLM.
          </p>
          {(gov?.layer4Vetoes30d.byReason ?? []).length === 0 ? (
            <div className="neo-well p-4 text-center text-xs text-emerald">
              <ShieldCheck size={16} className="mx-auto mb-1" />
              No Layer 4 veto interventions logged in the past 30 days.
            </div>
          ) : (
            <div className="space-y-1.5">
              {(gov?.layer4Vetoes30d.byReason ?? []).map((item) => (
                <div key={item.reason} className="neo-well px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-data text-bright">{item.reason}</span>
                  <span className="sig-chip caution font-data tabular-nums">{item.count}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ONC HTI-1 Predictive DSI FAVES Registry */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
          <div>
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-info">
              ONC HTI-1 Decision Support Intervention (DSI) FAVES Source Attributes
            </h3>
            <p className="text-[10.5px] text-dim">
              Select any active clinical model to inspect intended use, out-of-scope cautions, validation basis, and fairness notes.
            </p>
          </div>
          <span className="sig-chip optimal text-[9px]">FDA §3060 Non-Device CDS</span>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Intervention / Model</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Version</TableHead>
              <TableHead>FDA Posture</TableHead>
              <TableHead>Layer 4 Guard</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(gov?.dsiRegistry ?? []).map((card) => (
              <TableRow
                key={card.id}
                className="cursor-pointer hover:bg-[var(--bg-surface-hover)]/70"
                onClick={() => setSelectedCard(card)}
              >
                <TableCell className="text-xs font-semibold text-bright">{card.name}</TableCell>
                <TableCell>
                  <span className="sig-chip nominal text-[9px]">{card.category.replace(/_/g, ' ')}</span>
                </TableCell>
                <TableCell className="font-data text-[11px] text-info">{card.version}</TableCell>
                <TableCell className="text-[11px] text-dim">{card.fdaClassification}</TableCell>
                <TableCell>
                  <span className="sig-chip optimal text-[9px]">Enforced</span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      {/* CDS Hooks 2.0.1 Alert Burden Monitor */}
      <section className="neo-surface p-0 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-edge/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity size={13} className="text-info" />
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.09em] text-bright">
              CDS Hooks 2.0.1 Alert Burden &amp; Override Surveillance
            </h3>
          </div>
          <span className="text-[10.5px] text-ghost">Bates’ “Monitor &amp; Respond” Feedback Loop</span>
        </div>

        {burdenQ.isError ? (
          <div className="p-4">
            <QueryError what="CDS alert burden metrics" onRetry={() => void burdenQ.refetch()} />
          </div>
        ) : burdenList.length === 0 ? (
          <div className="p-6 text-center text-xs text-ghost">
            No CDS Hooks feedback events recorded yet (`phm_edw.cds_alert_feedback`).
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>CDS Service</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Accepted</TableHead>
                <TableHead className="text-right">Overridden</TableHead>
                <TableHead className="text-right">Override Rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {burdenList.map((b) => (
                <TableRow key={b.service_id}>
                  <TableCell className="font-data text-xs font-semibold text-bright">{b.service_id}</TableCell>
                  <TableCell className="text-right font-data text-xs tabular-nums">{b.total_feedback}</TableCell>
                  <TableCell className="text-right font-data text-xs tabular-nums text-emerald">{b.accepted}</TableCell>
                  <TableCell className="text-right font-data text-xs tabular-nums text-amber">{b.overridden}</TableCell>
                  <TableCell className="text-right">
                    <span
                      className={`sig-chip font-data tabular-nums text-[9.5px] ${
                        b.override_rate >= 0.7 ? 'critical' : b.override_rate >= 0.4 ? 'caution' : 'optimal'
                      }`}
                    >
                      {Math.round(b.override_rate * 100)}%
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* HTI-1 Model Card Inspector Drawer */}
      <InspectorDrawer
        open={Boolean(selectedCard)}
        onClose={() => setSelectedCard(null)}
        eyebrow="HTI-1 FAVES Source Attributes"
        title={selectedCard?.name ?? ''}
        subtitle={selectedCard ? `${selectedCard.version} · ${selectedCard.fdaClassification}` : undefined}
      >
        {selectedCard && (
          <div className="space-y-3 text-xs">
            {[
              ['Intended Clinical Use', selectedCard.intendedUse],
              ['Cautioned Out-of-Scope Uses', selectedCard.cautionedOutOfScope],
              ['Development & Validation Basis', selectedCard.trainingAndValidationBasis],
              ['Fairness & Bias Mitigation', selectedCard.fairnessAndBiasNotes],
              ['Maintenance & Re-Validation Cadence', selectedCard.maintenanceCadence],
            ].map(([label, text]) => (
              <div key={label} className="neo-well p-3 space-y-1">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-info">{label}</div>
                <p className="text-bright leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        )}
      </InspectorDrawer>

      {/* Tier-2 Guard for Persisted AI Routing */}
      <AdminActionGuard
        open={saveGuardOpen}
        onOpenChange={setSaveGuardOpen}
        tier={2}
        title="Update Persisted Clinical AI & Abby Routing"
        description="Persists runtime AI routing policy to public.ai_provider_settings. Cloud PHI inference remains strictly blocked unless ANTHROPIC_BAA_SIGNED=true."
        confirmPhrase="UPDATE-AI-POLICY"
        confirmLabel="Save AI Policy"
        pending={saveMut.isPending}
        impactItems={[
          { label: 'Clinical Provider', value: activeProvider, tone: 'info' },
          { label: 'Abby Provider', value: abbyProvider },
          { label: 'AI Insights', value: aiInsightsEnabled ? 'Enabled' : 'Disabled' },
          { label: 'BAA Status', value: gov?.providerConfig.anthropicBaaSigned ? 'Signed' : 'Local Only' },
        ]}
        onConfirm={({ reason }) => saveMut.mutate(reason)}
      />
    </div>
  );
}
