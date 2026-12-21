import { describe, expect, it } from 'vitest';
import type { EhrTenantDetail } from '../types.js';
import {
  applyOnboardingProfile,
  buildTenantUpsertPayload,
  emptyTenantForm,
  onboardingProfileQuery,
  tenantFormFromDetail,
  type EhrOnboardingProfileFill,
} from './tenantForm.js';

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

const PROFILE: EhrOnboardingProfileFill = {
  tenant: { smartConfigUrl: 'https://fhir.example.test/R4/.well-known/smart-configuration' },
  clientRegistrations: {
    smartLaunch: {
      authMethod: 'public_pkce',
      launchUrl: 'https://medgnosis.example.test/api/v1/ehr/launch/42',
      redirectUris: ['https://medgnosis.example.test/api/v1/ehr/launch/callback'],
      scopesRequested: 'launch openid fhirUser patient/*.rs',
    },
    backendServices: {
      authMethod: 'private_key_jwt',
      jwksUrl: 'https://medgnosis.example.test/.well-known/jwks.json',
      privateKeyRef: 'env:EHR_BACKEND_PRIVATE_JWK_JSON?kid=backend-key-1&alg=RS384',
      scopesRequested: 'system/*.rs',
    },
  },
};

describe('onboardingProfileQuery', () => {
  it('needs a FHIR base URL before the profile can be requested', () => {
    expect(onboardingProfileQuery(emptyTenantForm())).toBeNull();
  });

  it('sends vendor, environment, FHIR base, public base and tenant id', () => {
    const form = {
      ...emptyTenantForm('https://medgnosis.example.test'),
      id: 42,
      vendor: 'oracle_cerner' as const,
      fhirBaseUrl: ' https://fhir.example.test/R4 ',
    };
    const params = new URLSearchParams(onboardingProfileQuery(form) ?? '');
    expect(Object.fromEntries(params)).toEqual({
      vendor: 'oracle_cerner',
      environment: 'sandbox',
      fhirBaseUrl: 'https://fhir.example.test/R4',
      apiBaseUrl: 'https://medgnosis.example.test',
      tenantId: '42',
    });
  });
});

describe('applyOnboardingProfile', () => {
  it('fills recommended endpoints, scopes and auth methods', () => {
    const form = applyOnboardingProfile(emptyTenantForm(), PROFILE);
    expect(form.smartConfigUrl).toBe(PROFILE.tenant.smartConfigUrl);
    expect(form.smart).toMatchObject({
      authMethod: 'public_pkce',
      scopes: 'launch openid fhirUser patient/*.rs',
      redirectUris: 'https://medgnosis.example.test/api/v1/ehr/launch/callback',
      launchUrl: 'https://medgnosis.example.test/api/v1/ehr/launch/42',
    });
    expect(form.backend).toMatchObject({
      authMethod: 'private_key_jwt',
      scopes: 'system/*.rs',
      jwksUrl: 'https://medgnosis.example.test/.well-known/jwks.json',
      privateKeyRef: PROFILE.clientRegistrations.backendServices.privateKeyRef,
    });
  });

  it('never overwrites operator-owned client ids or an existing key reference', () => {
    const base = emptyTenantForm();
    const typed = applyOnboardingProfile(
      { ...base, smart: { ...base.smart, clientId: 'smart-app' }, backend: { ...base.backend, clientId: 'bulk-app', privateKeyRef: 'vault:custom' } },
      PROFILE,
    );
    expect(typed.smart.clientId).toBe('smart-app');
    expect(typed.backend.clientId).toBe('bulk-app');
    expect(typed.backend.privateKeyRef).toBe('vault:custom');

    const stored = applyOnboardingProfile({ ...base, backend: { ...base.backend, hasPrivateKeyRef: true } }, PROFILE);
    // Blank on edit means "keep the stored reference", so the profile must not fill it.
    expect(stored.backend.privateKeyRef).toBe('');
  });
});
