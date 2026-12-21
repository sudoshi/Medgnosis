import { describe, expect, it } from 'vitest';
import type { EhrTenantDetail } from '../types.js';
import { buildTenantUpsertPayload, emptyTenantForm, tenantFormFromDetail } from './tenantForm.js';

const detail = {
  tenant: {
    id: 7,
    orgId: 2738,
    vendor: 'epic',
    name: 'Epic Sandbox',
    environment: 'sandbox',
    fhirBaseUrl: 'https://fhir.epic.example/R4',
    smartConfigUrl: null,
    issuer: 'https://fhir.epic.example',
    audience: null,
    status: 'active',
    createdAt: '',
    updatedAt: '',
  },
  clientRegistrations: [
    {
      id: 1,
      ehrTenantId: 7,
      clientType: 'backend_services',
      clientSlot: 'backend_services',
      clientId: 'backend-123',
      jwksUrl: 'https://medgnosis.example/.well-known/jwks.json',
      redirectUris: [],
      launchUrl: null,
      scopesRequested: 'system/Patient.rs system/Observation.rs',
      scopesGranted: '',
      authMethod: 'private_key_jwt',
      profileId: null,
      profileVersion: null,
      portalAppId: null,
      approvalStatus: 'approved',
      approvalEvidence: {},
      enabled: true,
      hasClientSecretRef: false,
      hasPrivateKeyRef: true,
      createdAt: '',
      updatedAt: '',
    },
  ],
  latestCapabilitySnapshot: null,
  readiness: { clients: [] },
} as unknown as EhrTenantDetail;

describe('buildTenantUpsertPayload', () => {
  it('nests tenant fields under `tenant`, which the server requires', () => {
    const payload = buildTenantUpsertPayload({
      ...emptyTenantForm('https://medgnosis.example'),
      name: ' Oracle Sandbox ',
      vendor: 'oracle_cerner',
      fhirBaseUrl: 'https://fhir.oracle.example/r4',
    });

    expect(payload).toEqual({
      apiBaseUrl: 'https://medgnosis.example',
      tenant: {
        name: 'Oracle Sandbox',
        vendor: 'oracle_cerner',
        environment: 'sandbox',
        status: 'testing',
        fhirBaseUrl: 'https://fhir.oracle.example/r4',
        smartConfigUrl: null,
        issuer: null,
      },
    });
  });

  it('sends the tenant id on edit so the server updates instead of creating a duplicate', () => {
    const payload = buildTenantUpsertPayload(tenantFormFromDetail(detail));

    expect(payload.tenant.id).toBe(7);
    expect(payload.tenant.status).toBe('active');
  });

  it('omits a blank private key reference on edit so the stored one is kept', () => {
    const form = tenantFormFromDetail(detail);
    expect(form.backend.hasPrivateKeyRef).toBe(true);

    const payload = buildTenantUpsertPayload(form);

    expect(payload.backendServices).toMatchObject({
      clientId: 'backend-123',
      authMethod: 'private_key_jwt',
      scopesRequested: 'system/Patient.rs system/Observation.rs',
      enabled: true,
    });
    expect(payload.backendServices).not.toHaveProperty('privateKeyRef');
    expect(payload).not.toHaveProperty('smartLaunch');
  });

  it('parses redirect URIs one per line and normalizes scope whitespace', () => {
    const base = emptyTenantForm();
    const payload = buildTenantUpsertPayload({
      ...base,
      name: 'SMART',
      fhirBaseUrl: 'https://r4.smarthealthit.org',
      smart: {
        ...base.smart,
        clientId: 'smart-app',
        scopes: 'launch  openid\nfhirUser patient/*.rs',
        redirectUris: 'https://a.example/cb\n\nhttps://b.example/cb',
      },
    });

    expect(payload.smartLaunch).toMatchObject({
      clientId: 'smart-app',
      scopesRequested: 'launch openid fhirUser patient/*.rs',
      redirectUris: ['https://a.example/cb', 'https://b.example/cb'],
    });
  });
});
