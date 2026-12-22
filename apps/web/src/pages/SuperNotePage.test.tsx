import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SuperNotePage } from './SuperNotePage.js';

const { mockUseSuperNote, mockAugmentMutate, mockSubmitMutate, mockAmendMutate } = vi.hoisted(() => ({
  mockUseSuperNote: vi.fn(),
  mockAugmentMutate: vi.fn(),
  mockSubmitMutate: vi.fn(),
  mockAmendMutate: vi.fn(),
}));

vi.mock('../hooks/useSuperNote.js', () => ({
  useSuperNote: mockUseSuperNote,
  useAugmentSuperNote: () => ({ mutate: mockAugmentMutate, isPending: false }),
  useSubmitSuperNoteFhir: () => ({ mutate: mockSubmitMutate, isPending: false }),
  useAmendSuperNote: () => ({ mutate: mockAmendMutate, isPending: false }),
  downloadSuperNoteFhirArtifact: vi.fn(),
  labLabel: (code: string) => code,
}));

vi.mock('../stores/ui.js', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}));

function makeNoteResponse() {
  return {
    data: {
      data: {
        patient: {
          patient_id: 42,
          first_name: 'Marcus',
          last_name: 'Vance',
          age: 62,
          gender: 'male',
          mrn: 'SYN-AETH-001',
        },
        last_seen: '2026-11-15',
        brief_history: 'Marcus Vance is a 62yo male with CKM Stage 3.',
        whats_due: 'Due for: HbA1c Control.',
        problems_by_system: [],
        interval_events: [],
        care_gaps: [],
        lab_review: [],
        assessment_plan: [],
        cockpit_telemetry: {
          mrn: 'SYN-AETH-001',
          ckmStage: 'CKM Stage 3',
          leverageScore: 91,
          prevent10YrPct: 24.8,
          preventAscvd10YrPct: 14.2,
          preventHf10YrPct: 10.6,
          kdigoCode: 'G3aA2',
          kdigoRisk: 'High risk',
          ckdEpiEgfr: 52,
          egfrSlope: -4.1,
          fib4: 1.45,
          cha2ds2Vasc: null,
          bpDisplay: '148/88 mmHg',
          sbp: 148,
          dbp: 88,
          bmi: 31.2,
          safetyHazardCount: 1,
          unlistedConditionCount: 1,
          openCareGapCount: 1,
          layer4ChecksRun: 14,
          layer4Status: 'passed',
          fdaPosture: 'FDA §3060 Non-Device CDS',
        },
        ebm_actions: [
          {
            actionId: 'safety-nsaid',
            domain: 'safety_reconciliation',
            priority: 'critical',
            title: 'Discontinue OTC Ibuprofen',
            clinicalRationale: 'Active nephrotoxin exposure with declining eGFR.',
            recommendedOrder: 'Stop OTC ibuprofen; recheck BMP in 14d',
            defaultPlanText: 'Counsel patient to stop OTC ibuprofen immediately.',
            organSystem: 'Renal',
            ownerRole: 'PCP / PharmD',
            evidence: {
              authority: 'KDIGO 2024',
              year: 2024,
              grade: 'Grade 1A',
              strength: 'safety_mandate',
              quality: 'high',
              citation: 'KDIGO 2024 CKD Guideline',
            },
            patientBasis: ['eGFR 52 mL/min (-4.1/yr)', 'OTC ibuprofen extracted from chart note'],
            projectedImpact: 'Eliminates nephrotoxic injury risk',
            safetyCheck: { status: 'caution', detail: 'Active iatrogenic hazard' },
            fhirResourceTarget: 'DetectedIssue',
            defaultDisposition: 'accept',
          },
        ],
        executive_synthesis: '62M CKM Stage 3 requiring immediate OTC NSAID cessation.',
        patient_avs: 'Stop taking over-the-counter ibuprofen to protect your kidneys.',
        ai_augmentation: {
          available: true,
          provider: 'ollama',
          model: 'medgemma2:latest',
          usedLlm: false,
          status: 'idle',
          aiSecurityTag: null,
          executiveNarrative: '62M CKM Stage 3 requiring immediate OTC NSAID cessation.',
          clinicalTradeoffs: ['NSAID nephrotoxicity vs analgesia'],
          actionRationales: {},
          patientAvs: 'Stop taking over-the-counter ibuprofen to protect your kidneys.',
          generatedAt: null,
          latencyMs: null,
          layer4Verification: { status: 'passed', checksRun: 14, vetoReasons: [] },
        },
        fhir_readiness: {
          defaultLoincCode: '51847-2',
          supportedDocumentTypes: [
            { code: '51847-2', display: 'Evaluation + Plan note', description: 'APSO+EBM Synthesis' },
          ],
          profiles: {
            documentReference: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-documentreference',
            carePlan: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-careplan',
            condition: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns',
            provenance: 'http://hl7.org/fhir/us/core/StructureDefinition/us-core-provenance',
            aiProvenance: 'http://hl7.org/fhir/uv/aitransparency/StructureDefinition/AI-Provenance',
            aiSecuritySystem: 'http://terminology.hl7.org/CodeSystem/v3-ObservationValue',
            aiSecurityCode: 'AIAST',
          },
          targets: [
            {
              id: 'medgnosis-local-fhir',
              ehrTenantId: null,
              vendor: 'medgnosis_ehr',
              name: 'Medgnosis FHIR R4 Repository (Internal LHR)',
              environment: 'local',
              status: 'active',
              fhirBaseUrl: 'http://localhost:3002/api/v1/fhir',
              hasLiveToken: true,
              supportedModes: ['fhir_transaction_bundle', 'document_reference'],
              contentType: 'text/plain',
              allowedDocStatuses: ['final', 'preliminary'],
              vendorNotes: 'Commits validated US Core 7.0.0 DocumentReference + Transaction Bundle.',
            },
          ],
          hti1DsiPosture: {
            classification: 'evidence_based_and_ai_assisted_dsi',
            fdaPosture: 'FDA §3060 Non-Device CDS',
            requiresClinicianAttestation: true,
            autonomousOrderingPermitted: false,
          },
        },
        prior_submissions: [],
      },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  };
}

describe('SuperNotePage (AI-Augmented EBM SuperNote)', () => {
  beforeEach(() => {
    mockUseSuperNote.mockReset();
    mockAugmentMutate.mockReset();
    mockSubmitMutate.mockReset();
    mockUseSuperNote.mockReturnValue(makeNoteResponse());
  });

  it('renders APSO+EBM synthesis, enforces clinician attestation before FHIR submit, and shows zero raw FHIR JSON', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/patients/42/supernote']}>
        <Routes>
          <Route path="/patients/:patientId/supernote" element={<SuperNotePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /AI-Augmented SuperNote — Marcus Vance/i })).toBeInTheDocument();
    expect(screen.getByText('Discontinue OTC Ibuprofen')).toBeInTheDocument();
    // HFE Guardrail: zero raw FHIR JSON in clinician UI
    expect(container.textContent).not.toContain('"resourceType"');

    // Submit disabled until clinician explicitly attests
    const submitBtn = screen.getByRole('button', { name: /Attest & Submit to EHR via FHIR/i });
    expect(submitBtn).toBeDisabled();

    // Check attestation and verify submission fires with attested: true
    fireEvent.click(screen.getByRole('checkbox', { name: /independently reviewed/i }));
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);
    expect(mockSubmitMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        attested: true,
        loinc_code: '51847-2',
        doc_status: 'final',
      }),
      expect.any(Object),
    );
  });

  it('captures structured CDS override reason when clinician declines an EBM action', () => {
    render(
      <MemoryRouter initialEntries={['/patients/42/supernote']}>
        <Routes>
          <Route path="/patients/:patientId/supernote" element={<SuperNotePage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /^Decline$/i }));
    expect(screen.getByLabelText(/CDS Override Reason/i)).toBeInTheDocument();
  });
});
