// =============================================================================
// EHR tenant registration form model.
// Builds the POST /ehr/admin/tenants body the server parses:
// { apiBaseUrl, tenant: {...}, smartLaunch?, backendServices? }.
// Fields left blank on an edit are omitted so the server keeps the stored value
// (secret/key references are never returned to the browser).
// =============================================================================

import type {
  EhrClientAuthMethod,
  EhrClientRegistration,
  EhrEnvironment,
  EhrTenantDetail,
  EhrVendor,
} from '../types.js';

export type TenantStatus = 'draft' | 'testing' | 'active' | 'paused';

export interface TenantClientForm {
  clientId: string;
  authMethod: EhrClientAuthMethod;
  scopes: string;
  enabled: boolean;
}

export interface TenantForm {
  id: number | null;
  name: string;
  vendor: EhrVendor;
  environment: EhrEnvironment;
  status: TenantStatus;
  fhirBaseUrl: string;
  smartConfigUrl: string;
  issuer: string;
  apiBaseUrl: string;
  smart: TenantClientForm & { redirectUris: string; launchUrl: string };
  backend: TenantClientForm & {
    jwksUrl: string;
    privateKeyRef: string;
    clientSecretRef: string;
    hasPrivateKeyRef: boolean;
    hasClientSecretRef: boolean;
  };
}

export const AUTH_METHOD_LABELS: Record<EhrClientAuthMethod, string> = {
  public_pkce: 'Public client (PKCE)',
  client_secret_post: 'Client secret (POST)',
  client_secret_basic: 'Client secret (Basic)',
  private_key_jwt: 'Private key JWT',
  fhir_authorization_jwt: 'FHIR authorization JWT',
  shared_secret: 'Shared secret',
};

export const TENANT_STATUSES: readonly TenantStatus[] = ['draft', 'testing', 'active', 'paused'];

export const VENDOR_PRESETS: ReadonlyArray<{
  label: string;
  vendor: EhrVendor;
  environment: EhrEnvironment;
  displayName: string;
  fhirBaseUrl: string;
  smartConfigUrl: string;
}> = [
  {
    label: 'Epic Sandbox',
    vendor: 'epic',
    environment: 'sandbox',
    displayName: 'Epic Interconnect Sandbox',
    fhirBaseUrl: 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4',
    smartConfigUrl: 'https://fhir.epic.com/interconnect-fhir-oauth/api/FHIR/R4/.well-known/smart-configuration',
  },
  {
    label: 'Oracle Health (Cerner)',
    vendor: 'oracle_cerner',
    environment: 'sandbox',
    displayName: 'Oracle Health Sandbox R4',
    fhirBaseUrl: 'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d',
    smartConfigUrl:
      'https://fhir-open.cerner.com/r4/ec2458f2-1e24-41c8-b71b-0e701af7583d/.well-known/smart-configuration',
  },
  {
    label: 'SMART Health IT',
    vendor: 'smart_generic',
    environment: 'sandbox',
    displayName: 'SMART Health IT R4',
    fhirBaseUrl: 'https://r4.smarthealthit.org',
    smartConfigUrl: 'https://r4.smarthealthit.org/.well-known/smart-configuration',
  },
];

export function emptyTenantForm(apiBaseUrl = ''): TenantForm {
  return {
    id: null,
    name: '',
    vendor: 'epic',
    environment: 'sandbox',
    status: 'testing',
    fhirBaseUrl: '',
    smartConfigUrl: '',
    issuer: '',
    apiBaseUrl,
    smart: { clientId: '', authMethod: 'public_pkce', scopes: '', enabled: true, redirectUris: '', launchUrl: '' },
    backend: {
      clientId: '',
      authMethod: 'private_key_jwt',
      scopes: '',
      enabled: true,
      jwksUrl: '',
      privateKeyRef: '',
      clientSecretRef: '',
      hasPrivateKeyRef: false,
      hasClientSecretRef: false,
    },
  };
}

function clientOfType(detail: EhrTenantDetail, type: EhrClientRegistration['clientType']) {
  return detail.clientRegistrations.find((c) => c.clientType === type) ?? null;
}

function asStatus(value: string): TenantStatus {
  return (TENANT_STATUSES as readonly string[]).includes(value) ? (value as TenantStatus) : 'draft';
}

export function tenantFormFromDetail(detail: EhrTenantDetail, apiBaseUrl = ''): TenantForm {
  const base = emptyTenantForm(apiBaseUrl);
  const smart = clientOfType(detail, 'smart_launch');
  const backend = clientOfType(detail, 'backend_services');
  const t = detail.tenant;
  return {
    ...base,
    id: t.id,
    name: t.name,
    vendor: t.vendor,
    environment: t.environment,
    status: asStatus(t.status),
    fhirBaseUrl: t.fhirBaseUrl,
    smartConfigUrl: t.smartConfigUrl ?? '',
    issuer: t.issuer ?? '',
    smart: smart
      ? {
          clientId: smart.clientId,
          authMethod: smart.authMethod,
          scopes: smart.scopesRequested,
          enabled: smart.enabled,
          redirectUris: smart.redirectUris.join('\n'),
          launchUrl: smart.launchUrl ?? '',
        }
      : base.smart,
    backend: backend
      ? {
          ...base.backend,
          clientId: backend.clientId,
          authMethod: backend.authMethod,
          scopes: backend.scopesRequested,
          enabled: backend.enabled,
          jwksUrl: backend.jwksUrl ?? '',
          hasPrivateKeyRef: backend.hasPrivateKeyRef,
          hasClientSecretRef: backend.hasClientSecretRef,
        }
      : base.backend,
  };
}

const blankToUndefined = (v: string): string | undefined => (v.trim() ? v.trim() : undefined);
const normalizeScopes = (v: string): string => v.split(/\s+/).filter(Boolean).join(' ');
const lines = (v: string): string[] =>
  v
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

export interface TenantUpsertPayload {
  apiBaseUrl?: string;
  tenant: {
    id?: number;
    name: string;
    vendor: EhrVendor;
    environment: EhrEnvironment;
    status: TenantStatus;
    fhirBaseUrl: string;
    smartConfigUrl: string | null;
    issuer: string | null;
  };
  smartLaunch?: Record<string, unknown>;
  backendServices?: Record<string, unknown>;
}

export function buildTenantUpsertPayload(form: TenantForm): TenantUpsertPayload {
  const payload: TenantUpsertPayload = {
    tenant: {
      ...(form.id !== null ? { id: form.id } : {}),
      name: form.name.trim(),
      vendor: form.vendor,
      environment: form.environment,
      status: form.status,
      fhirBaseUrl: form.fhirBaseUrl.trim(),
      smartConfigUrl: blankToUndefined(form.smartConfigUrl) ?? null,
      issuer: blankToUndefined(form.issuer) ?? null,
    },
  };
  const apiBaseUrl = blankToUndefined(form.apiBaseUrl);
  if (apiBaseUrl) payload.apiBaseUrl = apiBaseUrl;

  if (form.smart.clientId.trim()) {
    const redirectUris = lines(form.smart.redirectUris);
    payload.smartLaunch = {
      clientId: form.smart.clientId.trim(),
      authMethod: form.smart.authMethod,
      scopesRequested: normalizeScopes(form.smart.scopes),
      // Empty lets the server derive the callback/launch URLs from apiBaseUrl.
      ...(redirectUris.length ? { redirectUris } : {}),
      ...(blankToUndefined(form.smart.launchUrl) ? { launchUrl: form.smart.launchUrl.trim() } : {}),
      enabled: form.smart.enabled,
    };
  }

  if (form.backend.clientId.trim()) {
    const privateKeyRef = blankToUndefined(form.backend.privateKeyRef);
    const clientSecretRef = blankToUndefined(form.backend.clientSecretRef);
    const jwksUrl = blankToUndefined(form.backend.jwksUrl);
    payload.backendServices = {
      clientId: form.backend.clientId.trim(),
      authMethod: form.backend.authMethod,
      scopesRequested: normalizeScopes(form.backend.scopes),
      // Blank references are omitted so a stored reference is kept.
      ...(privateKeyRef ? { privateKeyRef } : {}),
      ...(clientSecretRef ? { clientSecretRef } : {}),
      ...(jwksUrl ? { jwksUrl } : {}),
      enabled: form.backend.enabled,
    };
  }

  return payload;
}
