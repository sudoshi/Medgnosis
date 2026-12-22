// =============================================================================
// Credential-Free Public SMART Health IT Launch Contract Regression (GC-36 / F5)
// Exercises SMART discovery normalization, capability parsing, and PKCE S256
// launch contract against a faithful public SMART Health IT R4 sandbox profile
// without requiring vendor secrets or live external internet egress.
// =============================================================================

import { describe, expect, it, vi } from 'vitest';

vi.mock('@medgnosis/db', () => ({ sql: vi.fn(async () => []) }));

import {
  discoverSmartConfiguration,
  discoveryUrlsForTenant,
  summarizeCapabilityStatement,
  summarizeSmartConfiguration,
} from './smartDiscovery.js';
import { normalizeSmartScope, smartPkceChallenge } from './smartLaunch.js';

const SMART_HEALTH_IT_FHIR_BASE = 'https://launch.smarthealthit.org/v/r4/fhir';

const SMART_HEALTH_IT_WELL_KNOWN = {
  issuer: SMART_HEALTH_IT_FHIR_BASE,
  authorization_endpoint: 'https://launch.smarthealthit.org/v/r4/auth/authorize',
  token_endpoint: 'https://launch.smarthealthit.org/v/r4/auth/token',
  jwks_uri: 'https://launch.smarthealthit.org/v/r4/auth/keys',
  grant_types_supported: ['authorization_code'],
  code_challenge_methods_supported: ['S256'],
  scopes_supported: [
    'openid',
    'fhirUser',
    'launch',
    'launch/patient',
    'offline_access',
    'online_access',
    'patient/Patient.rs',
    'patient/Condition.rs',
    'patient/Observation.rs',
    'patient/MedicationRequest.rs',
  ],
  capabilities: [
    'launch-ehr',
    'launch-standalone',
    'client-public',
    'client-confidential-symmetric',
    'client-confidential-asymmetric',
    'context-ehr-patient',
    'context-standalone-patient',
    'permission-offline',
    'permission-patient',
    'permission-v2',
    'sso-openid-connect',
  ],
};

const SMART_HEALTH_IT_CAPABILITY_STATEMENT = {
  resourceType: 'CapabilityStatement',
  status: 'active',
  fhirVersion: '4.0.1',
  format: ['json', 'application/fhir+json'],
  rest: [
    {
      mode: 'server',
      resource: [
        { type: 'Patient', interaction: [{ code: 'read' }, { code: 'search-type' }] },
        { type: 'Encounter', interaction: [{ code: 'read' }, { code: 'search-type' }] },
        { type: 'Condition', interaction: [{ code: 'read' }, { code: 'search-type' }] },
        { type: 'Observation', interaction: [{ code: 'read' }, { code: 'search-type' }] },
        { type: 'MedicationRequest', interaction: [{ code: 'read' }, { code: 'search-type' }] },
        { type: 'DocumentReference', interaction: [{ code: 'read' }, { code: 'create' }] },
      ],
    },
  ],
};

describe('Public SMART Health IT launch contract regression (GC-36 / F5)', () => {
  it('derives standard well-known and metadata URLs and summarizes SMART Health IT discovery', () => {
    const urls = discoveryUrlsForTenant({ fhirBaseUrl: SMART_HEALTH_IT_FHIR_BASE });
    expect(urls.smartConfigurationUrl).toBe(`${SMART_HEALTH_IT_FHIR_BASE}/.well-known/smart-configuration`);
    expect(urls.capabilityStatementUrl).toBe(`${SMART_HEALTH_IT_FHIR_BASE}/metadata`);

    const summary = summarizeSmartConfiguration(SMART_HEALTH_IT_WELL_KNOWN);
    expect(summary.authorizationEndpoint).toBe('https://launch.smarthealthit.org/v/r4/auth/authorize');
    expect(summary.tokenEndpoint).toBe('https://launch.smarthealthit.org/v/r4/auth/token');
    expect(summary.codeChallengeMethodsSupported).toContain('S256');
    expect(summary.capabilities).toContain('launch-ehr');
    expect(summary.capabilities).toContain('launch-standalone');
  });

  it('extracts FHIR R4 resource capability coverage from CapabilityStatement', () => {
    const cap = summarizeCapabilityStatement(SMART_HEALTH_IT_CAPABILITY_STATEMENT);
    expect(cap.fhirVersion).toBe('4.0.1');
    expect(cap.resourceTypes).toEqual(
      expect.arrayContaining(['Patient', 'Encounter', 'Condition', 'Observation', 'MedicationRequest', 'DocumentReference']),
    );
  });

  it('runs credential-free end-to-end SMART discovery and PKCE S256 scope normalization', async () => {
    const mockFetch = vi.fn(async (input: string | URL) => {
      const url = String(input);
      const body = url.endsWith('/metadata')
        ? SMART_HEALTH_IT_CAPABILITY_STATEMENT
        : SMART_HEALTH_IT_WELL_KNOWN;
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/fhir+json' },
      });
    });

    const discovered = await discoverSmartConfiguration(
      { fhirBaseUrl: SMART_HEALTH_IT_FHIR_BASE },
      { fetchImpl: mockFetch as never },
    );

    expect(discovered.smartConfiguration.summary?.authorizationEndpoint).toBe(
      SMART_HEALTH_IT_WELL_KNOWN.authorization_endpoint,
    );
    expect(discovered.capabilityStatement.summary?.fhirVersion).toBe('4.0.1');

    const normalizedScope = normalizeSmartScope(['openid', 'fhirUser', 'launch', 'patient/Patient.rs', 'openid']);
    expect(normalizedScope).toBe('openid fhirUser launch patient/Patient.rs');
    expect(smartPkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });
});
