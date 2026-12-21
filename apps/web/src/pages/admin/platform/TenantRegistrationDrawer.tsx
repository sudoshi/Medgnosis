// =============================================================================
// Register / edit an EHR tenant with its SMART launch and backend-services clients.
// =============================================================================

import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Wand2, Zap } from 'lucide-react';
import { api, apiErrorMessage } from '../../../services/api.js';
import { useToast } from '../../../stores/ui.js';
import { InspectorDrawer } from '../components/InspectorDrawer.js';
import type { EhrClientAuthMethod, EhrEnvironment, EhrTenantDetail, EhrVendor } from '../types.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AUTH_METHOD_LABELS,
  buildTenantUpsertPayload,
  emptyTenantForm,
  TENANT_STATUSES,
  tenantFormFromDetail,
  VENDOR_PRESETS,
  applyOnboardingProfile,
  onboardingProfileQuery,
  type EhrOnboardingProfileFill,
  type TenantForm,
  type TenantStatus,
} from './tenantForm.js';

export interface TenantRegistrationDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Full tenant detail when editing; null registers a new tenant. */
  editing: EhrTenantDetail | null;
}

const AUTH_METHODS = Object.keys(AUTH_METHOD_LABELS) as EhrClientAuthMethod[];

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-dim">{label}</span>
      {children}
      {hint && <span className="block text-[10px] text-ghost">{hint}</span>}
    </label>
  );
}

function AuthSelect({ value, onChange }: { value: EhrClientAuthMethod; onChange: (v: EhrClientAuthMethod) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as EhrClientAuthMethod)}>
      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
      <SelectContent>
        {AUTH_METHODS.map((m) => (
          <SelectItem key={m} value={m}>{AUTH_METHOD_LABELS[m]}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const sectionTitle = 'text-[10px] font-extrabold uppercase tracking-[0.08em] text-dim pt-2';

export function TenantRegistrationDrawer({ open, onClose, editing }: TenantRegistrationDrawerProps) {
  const toast = useToast();
  const qc = useQueryClient();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const [form, setForm] = useState<TenantForm>(() => emptyTenantForm(origin));

  useEffect(() => {
    if (open) setForm(editing ? tenantFormFromDetail(editing, origin) : emptyTenantForm(origin));
  }, [open, editing, origin]);

  const set = <K extends keyof TenantForm>(key: K, value: TenantForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const setSmart = (patch: Partial<TenantForm['smart']>) => setForm((f) => ({ ...f, smart: { ...f.smart, ...patch } }));
  const setBackend = (patch: Partial<TenantForm['backend']>) =>
    setForm((f) => ({ ...f, backend: { ...f.backend, ...patch } }));

  const profileQuery = onboardingProfileQuery(form);
  const fillRecommended = useMutation({
    mutationFn: (query: string) =>
      api.get<{ profile: EhrOnboardingProfileFill }>(`/ehr/admin/onboarding-profile?${query}`),
    onSuccess: (res) => {
      const profile = res.data?.profile;
      if (!profile) return;
      setForm((f) => applyOnboardingProfile(f, profile));
      toast.success('Recommended endpoints, scopes and auth methods filled in. Review before saving.');
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Could not load the vendor onboarding profile')),
  });

  const save = useMutation({
    mutationFn: () => api.post('/ehr/admin/tenants', buildTenantUpsertPayload(form)),
    onSuccess: () => {
      toast.success(editing ? 'Tenant updated' : 'EHR tenant registered');
      void qc.invalidateQueries({ queryKey: ['ehr', 'admin'] });
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err, 'Failed to save tenant')),
  });

  return (
    <InspectorDrawer
      open={open}
      onClose={onClose}
      eyebrow="Vendor-Neutral EHR Registry"
      title={editing ? `Edit Tenant: ${editing.tenant.name}` : 'Register EHR Tenant'}
      subtitle="FHIR R4 endpoint, SMART launch and backend-services clients. Secrets are references to the environment or vault, never values."
    >
      {!editing && (
        <div className="space-y-1.5 pb-2">
          <div className={sectionTitle}>Vendor Presets</div>
          <div className="flex flex-wrap gap-1.5">
            {VENDOR_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    vendor: p.vendor,
                    environment: p.environment,
                    name: p.displayName,
                    fhirBaseUrl: p.fhirBaseUrl,
                    smartConfigUrl: p.smartConfigUrl,
                  }))
                }
                className="neo-btn py-0.5 px-2 text-[10.5px]"
              >
                <Zap size={10} className="text-info" />
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className={sectionTitle}>Tenant</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Display name *">
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} required className="text-xs" />
          </Field>
          <Field label="Status">
            <Select value={form.status} onValueChange={(v) => set('status', v as TenantStatus)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TENANT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Vendor">
            <Select value={form.vendor} onValueChange={(v) => set('vendor', v as EhrVendor)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="epic">Epic</SelectItem>
                <SelectItem value="oracle_cerner">Oracle Health (Cerner)</SelectItem>
                <SelectItem value="smart_generic">SMART Generic</SelectItem>
                <SelectItem value="hapi">HAPI FHIR</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Environment">
            <Select value={form.environment} onValueChange={(v) => set('environment', v as EhrEnvironment)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sandbox">Sandbox</SelectItem>
                <SelectItem value="staging">Staging</SelectItem>
                <SelectItem value="production">Production</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field label="FHIR base URL *">
          <Input type="url" value={form.fhirBaseUrl} onChange={(e) => set('fhirBaseUrl', e.target.value)} required className="font-data text-xs" />
        </Field>
        <Field label="SMART configuration URL">
          <Input type="url" value={form.smartConfigUrl} onChange={(e) => set('smartConfigUrl', e.target.value)} className="font-data text-xs" />
        </Field>
        <Field label="Issuer URI">
          <Input value={form.issuer} onChange={(e) => set('issuer', e.target.value)} className="font-data text-xs" />
        </Field>
        <Field label="Medgnosis public base URL" hint="Used to derive the SMART callback, launch URL and JWKS URL when left blank below.">
          <Input type="url" value={form.apiBaseUrl} onChange={(e) => set('apiBaseUrl', e.target.value)} className="font-data text-xs" />
        </Field>
        <div className="flex items-center justify-between gap-2 neo-well px-2.5 py-2">
          <p className="text-[10.5px] text-dim">
            Fill the SMART configuration URL, redirect and launch URLs, JWKS URL, scopes and auth methods from the
            vendor&apos;s onboarding profile. Client ids and credential references are left as entered.
          </p>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 px-2 text-[11px] gap-1 shrink-0"
            disabled={profileQuery === null || fillRecommended.isPending}
            title={profileQuery === null ? 'Enter the FHIR base URL first' : undefined}
            onClick={() => {
              if (profileQuery) fillRecommended.mutate(profileQuery);
            }}
          >
            <Wand2 size={11} />
            <span>Fill recommended settings</span>
          </Button>
        </div>

        <div className={sectionTitle}>SMART App Launch client</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Client ID" hint="Leave blank to skip this client.">
            <Input value={form.smart.clientId} onChange={(e) => setSmart({ clientId: e.target.value })} className="font-data text-xs" />
          </Field>
          <Field label="Auth method">
            <AuthSelect value={form.smart.authMethod} onChange={(authMethod) => setSmart({ authMethod })} />
          </Field>
        </div>
        <Field label="Scopes requested">
          <Textarea rows={2} value={form.smart.scopes} onChange={(e) => setSmart({ scopes: e.target.value })} className="font-data text-xs" />
        </Field>
        <Field label="Redirect URIs" hint="One per line. Blank uses <base URL>/api/v1/ehr/launch/callback.">
          <Textarea rows={2} value={form.smart.redirectUris} onChange={(e) => setSmart({ redirectUris: e.target.value })} className="font-data text-xs" />
        </Field>
        <Field label="Launch URL">
          <Input type="url" value={form.smart.launchUrl} onChange={(e) => setSmart({ launchUrl: e.target.value })} className="font-data text-xs" />
        </Field>
        <label className="flex items-center gap-2 text-xs text-dim">
          <input type="checkbox" checked={form.smart.enabled} onChange={(e) => setSmart({ enabled: e.target.checked })} />
          SMART client enabled
        </label>

        <div className={sectionTitle}>Backend Services client (Bulk Data / system scopes)</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Client ID" hint="Leave blank to skip this client.">
            <Input value={form.backend.clientId} onChange={(e) => setBackend({ clientId: e.target.value })} className="font-data text-xs" />
          </Field>
          <Field label="Auth method">
            <AuthSelect value={form.backend.authMethod} onChange={(authMethod) => setBackend({ authMethod })} />
          </Field>
        </div>
        <Field label="Scopes requested">
          <Textarea rows={2} value={form.backend.scopes} onChange={(e) => setBackend({ scopes: e.target.value })} className="font-data text-xs" />
        </Field>
        <Field label="JWKS URL" hint="Blank uses <base URL>/.well-known/jwks.json.">
          <Input type="url" value={form.backend.jwksUrl} onChange={(e) => setBackend({ jwksUrl: e.target.value })} className="font-data text-xs" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Private key reference" hint={form.backend.hasPrivateKeyRef ? 'A reference is stored; leave blank to keep it.' : 'e.g. env:EHR_EPIC_PRIVATE_KEY'}>
            <Input value={form.backend.privateKeyRef} onChange={(e) => setBackend({ privateKeyRef: e.target.value })} placeholder={form.backend.hasPrivateKeyRef ? 'stored' : ''} className="font-data text-xs" />
          </Field>
          <Field label="Client secret reference" hint={form.backend.hasClientSecretRef ? 'A reference is stored; leave blank to keep it.' : 'Only for secret-based auth.'}>
            <Input value={form.backend.clientSecretRef} onChange={(e) => setBackend({ clientSecretRef: e.target.value })} placeholder={form.backend.hasClientSecretRef ? 'stored' : ''} className="font-data text-xs" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-xs text-dim">
          <input type="checkbox" checked={form.backend.enabled} onChange={(e) => setBackend({ enabled: e.target.checked })} />
          Backend client enabled
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={save.isPending} className="gap-1.5">
            <Save size={12} />
            <span>{save.isPending ? 'Saving...' : 'Save Tenant'}</span>
          </Button>
        </div>
      </form>
    </InspectorDrawer>
  );
}
