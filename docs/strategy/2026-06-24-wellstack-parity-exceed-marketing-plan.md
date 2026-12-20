# Medgnosis vs Population Health and Clinical Decision Support Competitors

**Date:** 2026-06-25  
**Prepared for:** Medgnosis product, engineering, clinical, and go-to-market planning  
**Scope:** Generalized parity, exceed, and marketing plan for Medgnosis against the full population health management, quality, value-based-care, clinical decision support, clinical-reasoning, and predictive-CDS competitor landscape.

## Scope Correction

This document revises and generalizes the original WellStack-specific plan. WellStack is still included, but only as one competitor in a much broader market.

The correct competitive frame for Medgnosis is not "Medgnosis versus WellStack." It is:

> Medgnosis versus every platform that helps healthcare organizations identify populations, close care gaps, measure quality, guide clinical action, manage value-based-care performance, execute digital quality logic, or deliver clinical decision support inside regulated clinical workflows.

That market includes:

- EHR-native population health platforms.
- Standalone population health and value-based-care platforms.
- Quality reporting, eCQM, HEDIS, Stars, and risk-adjustment platforms.
- ACO and VBC enablement companies.
- Clinical decision support content vendors.
- Order-set, clinical pathway, and care-plan vendors.
- Predictive clinical surveillance and AI CDS vendors.
- FHIR, CDS Hooks, SMART, CQL, QDM, and digital-quality infrastructure vendors.
- Prior authorization, utilization management, and payer-provider workflow vendors.
- Care coordination, SDOH, and patient engagement platforms.
- Healthcare data clouds and analytics platforms that overlap with population-health data activation.

The goal is not to copy every feature of every vendor. The goal is to:

1. Match the buyer-visible capabilities that create procurement risk.
2. Exceed competitors where Medgnosis has a structural advantage.
3. Package Medgnosis as a differentiated standards-native clinical intelligence platform, not merely another dashboard tool.

## Executive Thesis

Medgnosis should be positioned as the transparent, standards-native clinical intelligence platform for value-based care.

Most population health platforms help organizations see gaps. Most CDSS platforms help clinicians see recommendations. Most quality platforms help organizations report measures. Medgnosis can become the platform that connects all three:

- It ingests and normalizes EHR and population data.
- It evaluates quality and care-gap logic.
- It embeds recommendations into clinical workflow through CDS Hooks and SMART.
- It supports digital quality measurement through FHIR, QDM, CQL, MeasureReport, QRDA, QPP, and DEQM foundations.
- It governs semantic drift between local SQL/star-schema logic and standards-native computable logic.
- It can publish measure and model transparency dossiers that closed incumbents are unlikely to expose.

The wedge:

> Population-health platforms show what is missing. CDSS platforms tell clinicians what to consider. Medgnosis should prove why a recommendation is valid, deliver it through standards rails, track what happened, and measure whether outcomes improved.

The strategic category:

> Standards-native clinical intelligence for population health, quality, and workflow-embedded decision support.

Medgnosis should not lead as a generic "population health dashboard." It should lead as a computable clinical knowledge platform that serves population health, quality reporting, risk stratification, care-gap closure, and point-of-care CDS from the same governed evidence layer.

## Research Basis

This plan uses local Medgnosis repository evidence and current public competitor materials.

### Local Medgnosis Evidence

- [README.md](../../../README.md)
- [Current-state index](../current-state.md)
- [Application completion plan](2026-06-18-medgnosis-application-completion-plan.md)
- [EHR integration current-state devlog](../devlogs/2026-06-17-ehr-integration-current-state-devlog.md)
- [FHIR/QDM dimensional bridge completion devlog](../devlogs/2026-06-18-fhir-qdm-dimensional-bridge-completion.md)
- [CDSS roadmap](../../CDSS-ROADMAP-2026.md)
- [CDSS research compendium](../../CDSS-RESEARCH-COMPENDIUM-2026.md)
- [External clinical integrations directive](../../EXTERNAL-CLINICAL-INTEGRATIONS-DIRECTIVE.md)
- API routes, workers, and services under `apps/api/src`.
- Web application pages and components under `apps/web/src`.

### External Market Sources

The source appendix links the public pages used to ground the market landscape. Key source groups include:

- Population health and value-based care: Epic Healthy Planet, Oracle Health, Arcadia, Innovaccer, Health Catalyst, WellStack, Azara, Lightbeam, Evolent, Lumeris, Aledade, Signify Health.
- Quality, risk adjustment, Stars, and reporting: Medisolv, Inovalon, Cotiviti, Cedar Gate, NCQA HEDIS, CMS Star Ratings.
- Clinical decision support content: UpToDate, ClinicalKey AI, DynaMed Decisions, BMJ Best Practice, OpenEvidence.
- Clinical pathways, order sets, and predictive CDS: Zynx Health, AgileMD, Rothman Index, Epic predictive models, Pieces/Smarter Technologies.
- Standards and digital quality: CDS Hooks, SMART App Launch, Da Vinci DEQM, CMS dQM, ONC HTI-1 DSI transparency, TRIPOD+AI, CMS-0057-F prior authorization.
- Healthcare data and interoperability platforms: AWS HealthLake, Google Cloud Healthcare Data Engine, Microsoft Cloud for Healthcare, Snowflake, Databricks, InterSystems IRIS for Health, Smile Digital Health, Redox, 1upHealth, Health Gorilla.

### Assumptions

- Competitor capability claims are based on public pages available on 2026-06-25. No private demos, customer contracts, internal architecture diagrams, SOC documents, or implementation artifacts were available.
- "Parity" means buyer-visible parity: the capability a buyer expects to see in a demo, pilot, RFP, procurement matrix, or technical diligence process.
- "Exceed" means a durable advantage grounded in standards, workflow, governance, transparency, or implementation architecture.
- Medgnosis current state is based on repository evidence as of 2026-06-25. Some capabilities are implemented foundations, pilot-ready flows, shadow-governance paths, or roadmapped production-hardening items rather than mature commercial modules.

## Medgnosis Current Capability Baseline

Medgnosis is already more than a dashboard shell. The repository shows a TypeScript population-health and clinical-workflow application with real standards-oriented foundations.

### Current Product Surface

Medgnosis includes:

- Dashboard.
- Patients and patient detail.
- Measures.
- Bundles.
- Care lists.
- Population finder.
- Close-the-loop workflows.
- Anticipatory care.
- Surveillance.
- Data quality.
- Cohorts.
- Coding and HCC analytics.
- Alerts.
- SuperNote.
- Settings.
- Admin.

The web app includes patient tabs for:

- Overview.
- Encounters.
- Conditions.
- Medications.
- Labs and vitals.
- Allergies.
- Care gaps.
- Documents and reports.
- Abby context.

### Current API Surface

Medgnosis exposes route families for:

- Auth, including local/OIDC flows, MFA, invite activation, password reset, refresh tokens, session management, and role enforcement.
- Patients.
- Dashboard.
- Measures.
- Bundles.
- Care gaps.
- CDS and CDS burden.
- Insights.
- Search.
- FHIR.
- Admin.
- Clinical notes.
- Orders.
- Rules.
- Value sets.
- Problem-list analytics.
- Population finder.
- Close the loop.
- Risk models.
- Auto-orders.
- Appointment-management prioritization.
- Medication therapy management.
- Surveillance.
- Glucometrics.
- SuperNote.
- Data quality.
- Cohorts.
- Coding.
- EHR tenant administration.
- SMART launch.
- Backend Services.
- Bulk Data.
- QDM bridge operations.

### Current Data And Workflow Foundation

The platform has:

- PostgreSQL EDW and star schemas.
- Redis and BullMQ workers.
- Optional Solr acceleration.
- QDM bridge tables.
- MeasureReport storage.
- Semantic drift dossiers.
- Governance tables.
- EHR tenant registry.
- SMART discovery.
- SMART launch/callback/handoff foundations.
- Backend Services JWKS.
- Bulk Data kickoff, polling, import, retry, replay, failed-file resume, cancellation, and recurring schedule foundations.
- EMPI schema and patient identity resolver work.
- FHIR R4 read APIs and validator-backed fixtures.
- CDS Hooks discovery and feedback route coverage.
- SMART Backend Services public signing keys.
- QDM/FHIR bridge.
- CQL shadow governance.
- QRDA Cat I/Cat III and QPP JSON serializer foundations.
- DEQM Gaps-in-Care fixture validation.
- Care-gap worklists and close-the-loop workflows.
- Risk models, published scores, MEWS/NEWS/glucometrics.
- Admin surfaces for users, auth providers, system health, FHIR endpoints, EHR integrations, ETL, audit, roadmap, identity review, and measure governance.

### Current Standards Differentiators

Medgnosis can credibly build around:

- FHIR R4.
- SMART launch.
- SMART Backend Services.
- CDS Hooks.
- QDM.
- CQL.
- QI-Core projection direction.
- FHIR Measure and MeasureReport.
- Da Vinci DEQM.
- QRDA Cat I/Cat III.
- QPP JSON.
- VSAC/value-set support.
- EMPI and EHR tenant readiness.
- Semantic-drift dossiers.
- Measure-promotion governance.

This is already a stronger standards substrate than most population-health dashboards expose publicly.

### Current Limits To Keep Explicit

Medgnosis should avoid overclaiming:

- SQL star-schema measure results remain authoritative by default.
- CQL/QDM output is available for shadow evaluation, reconciliation, and governance unless promoted per measure.
- CMS122 is intentionally held because the local SQL baseline is broader than the published CMS122 eCQM logic.
- QRDA/QPP/MeasureReport paths need broader external validation and CI coverage.
- DEQM is validated against current fixtures, not yet proven against broad payer/EHR production exchange.
- EHR production proof still needs vendor sandbox evidence, broader EDW normalization, deeper dead-letter runbooks, broader last-success rollups, and fuller FHIR-read/QDM-promotion audit coverage.
- AI lacks a full production-grade RAG, citation, refusal, fairness, model registry, TRIPOD+AI dossier, and ONC HTI-1 DSI source-attribute workflow.
- The real-time surveillance lane is still simulated unless a real HL7/FHIR event feed is added.
- Claims, remits, cost, contract, RCM, network leakage, and deep operations data are not yet mature.
- Patient engagement, outreach channels, and care-management services packaging are not yet as mature as specialized care-management vendors.

## Competitor Taxonomy

### Category A: EHR-Native Population Health Platforms

Representative competitors:

- Epic Healthy Planet.
- Oracle Health Population Health and Quality Management.
- MEDITECH population health and Expanse ecosystem capabilities.
- eClinicalWorks healow and population-health add-ons.
- athenahealth population-health/reporting ecosystem.
- Other EHR-native registries, dashboards, and embedded care-gap tools.

Buyer promise:

- Native integration with the system of record.
- Embedded care-team workflows.
- Patient registries.
- Care gaps.
- Quality measures.
- Risk and utilization views.
- Patient outreach and panel management.
- Lower integration burden for organizations standardized on that EHR.

Medgnosis risk:

- EHR-native tools are already inside clinician workflow.
- Health systems may prefer "one throat to choke."
- Data access, writeback, launch context, and permissions are easier for the EHR vendor.

Medgnosis advantage:

- Vendor-neutral.
- Standards-native.
- Able to operate across Epic, Oracle, HAPI/generic FHIR, and multi-EHR settings.
- Better opportunity to expose CQL/QDM/DEQM/QRDA provenance than closed EHR tools.
- Can become a transparent clinical intelligence layer rather than an EHR-locked feature set.

Parity requirement:

- SMART launch.
- FHIR read and Bulk Data ingestion.
- Patient 360.
- Patient-context care gaps.
- Quality measures.
- Risk scoring.
- Care-team tasking.
- EHR handoff/writeback roadmap.
- Sandbox proof for major EHRs.

### Category B: Standalone Population Health And VBC Platforms

Representative competitors:

- Arcadia.
- Innovaccer.
- Health Catalyst.
- WellStack.
- Lightbeam Health Solutions.
- Azara Healthcare.
- Cedar Gate Technologies.
- Persivia and similar care-quality analytics vendors.

Buyer promise:

- Multi-source clinical and claims data aggregation.
- Longitudinal patient/member record.
- Care-gap closure.
- Risk stratification.
- Quality reporting.
- VBC dashboards.
- Program ROI.
- Care management worklists.
- Executive analytics.
- Services-led implementation.

Medgnosis risk:

- These vendors are polished around executive packaging, implementation services, dashboards, and operational care-management workflows.
- Some have mature claims pipelines, HEDIS/Stars workflows, and customer proof.

Medgnosis advantage:

- Deeper clinical standards execution.
- CDS Hooks and SMART orientation.
- CQL/QDM/MeasureReport/DEQM/QRDA direction.
- Transparent measure governance.
- Potential to merge analytics, measure execution, and workflow-embedded CDS.

Parity requirement:

- Integration studio.
- Patient/member 360.
- Quality hub.
- Population health hub.
- VBC/ACO hub.
- Care-gap worklists.
- Risk and impactability scoring.
- Cohort/panel finder.
- SDOH and outreach workflows.
- Claims/cost/contract ingest.

### Category C: Quality Reporting, eCQM, HEDIS, Stars, And Risk Adjustment Platforms

Representative competitors:

- Medisolv.
- Inovalon.
- Cotiviti.
- Cedar Gate.
- Reveleer-like risk/quality retrieval and abstraction platforms.
- NCQA-aligned HEDIS vendors.
- CMS and eCQM reporting toolchains.
- Health plan quality operations platforms.

Buyer promise:

- CMS quality reporting.
- eCQM and digital quality measure support.
- QRDA and submission workflows.
- HEDIS and Stars operations.
- Risk adjustment and HCC coding support.
- Chart retrieval and abstraction.
- Audit defensibility.
- Measure year updates.

Medgnosis risk:

- Quality vendors have mature measure libraries, submission history, and payer/provider operational processes.
- Some have dedicated abstraction services and certified reporting workflows.

Medgnosis advantage:

- Standards-native architecture can unify measure calculation, care gaps, and CDS.
- Measure dossiers and semantic drift governance can create stronger transparency.
- QRDA, QPP, DEQM, CQL, QDM, MeasureReport, and CDS Hooks can become one computable-knowledge substrate.

Parity requirement:

- Formal measure library management.
- Measure-year versioning.
- Program mapping.
- QRDA Cat I/Cat III validation.
- QPP JSON validation.
- FHIR MeasureReport validation.
- HEDIS/ECDS and Stars mapping.
- Abstraction workflows.
- Audit exports.
- HCC/risk adjustment workflows.

### Category D: ACO And Value-Based Care Enablement Companies

Representative competitors:

- Aledade.
- Lumeris.
- Evolent.
- Signify Health.
- Privia-like primary-care VBC platforms.
- agilon-like primary-care risk enablement.
- Payer-owned enablement programs.

Buyer promise:

- Contracting support.
- Practice transformation.
- Clinical operations.
- ACO performance management.
- Preventive care and chronic disease workflows.
- Risk/cost/quality dashboards.
- Shared-savings playbooks.
- Field teams and services.

Medgnosis risk:

- These vendors sell an operating model, not only software.
- They may own physician relationships, contracts, incentive design, and services teams.

Medgnosis advantage:

- Can become the technical clinical-intelligence layer under VBC operations.
- Can integrate standards-native care gaps, risk scoring, CDS, and quality measurement.
- Can support health systems, ACOs, and provider groups that want software plus control rather than fully outsourced transformation.

Parity requirement:

- Attribution.
- Contract modeling.
- Performance scorecards.
- Practice/provider rosters.
- Patient priority lists.
- RAF/HCC workflows.
- Preventive-care campaigns.
- Cost and utilization analytics.
- Intervention tracking.

### Category E: CDSS Knowledge And Reference Content Platforms

Representative competitors:

- UpToDate.
- DynaMed.
- Elsevier ClinicalKey AI.
- BMJ Best Practice.
- OpenEvidence.
- Micromedex and drug-reference products.
- VisualDx and diagnostic-support products.

Buyer promise:

- Trusted clinical answers.
- Editorially reviewed evidence.
- Search and summarization.
- Drug references.
- Disease guidance.
- Point-of-care content.
- Continuing education and institutional knowledge access.

Medgnosis risk:

- Medgnosis does not have a full editorial content library.
- Clinicians trust established content brands.
- Content vendors increasingly add AI answer surfaces.

Medgnosis advantage:

- Medgnosis can answer a different question: "What is true for this patient or this population in our data?"
- It can generate local evidence, care-gap logic, quality measurement, and CDS from computable clinical data.
- It can integrate reference content rather than compete as a content publisher.

Parity requirement:

- Evidence summaries with citations where AI is used.
- Local evidence explanations.
- Guideline/care-bundle provenance.
- Clinical logic review workflow.
- Integration hooks to knowledge content where licensed.

### Category F: Clinical Pathways, Order Sets, And Care-Plan Vendors

Representative competitors:

- Zynx Health.
- AgileMD clinical pathways.
- MCG Health.
- InterQual.
- LogicStream-like clinical process intelligence.
- EHR-native order-set tools.
- Internal evidence-based practice/pathway programs.

Buyer promise:

- Evidence-based order sets.
- Care pathways.
- Standardized care.
- Clinician workflow integration.
- Utilization management criteria.
- Reduced variation.
- Reporting and benchmarking.

Medgnosis risk:

- These vendors are closer to order entry, clinical pathway adoption, and care-team behavior.
- Some have mature content and governance programs.

Medgnosis advantage:

- Medgnosis can connect pathway logic to measure logic, care-gap logic, CDS Hooks cards, feedback, and outcomes measurement.
- It can evaluate whether pathways improve quality outcomes and reduce avoidable utilization.

Parity requirement:

- Care bundles as computable pathways.
- Order and worklist workflows.
- Governance and approval.
- CDS Hooks delivery.
- Override and feedback capture.
- Outcome measurement.
- FHIR PlanDefinition/ActivityDefinition direction.

### Category G: Predictive CDS, Clinical Surveillance, And AI Workflow Vendors

Representative competitors:

- Epic predictive models.
- AgileMD eCART.
- Rothman Index.
- Pieces/Smarter Technologies.
- Bayesian Health-like sepsis and deterioration systems.
- Jvion-like preventable-harm/risk platforms.
- Inpatient surveillance tools.
- Sepsis, deterioration, readmission, no-show, and discharge-prediction products.

Buyer promise:

- Earlier detection of deterioration.
- Predictive risk.
- Fewer adverse events.
- Better discharge planning.
- Embedded alerts.
- AI summaries.
- Workload reduction.

Medgnosis risk:

- Predictive CDS vendors may have published validation, FDA clearance, and direct EHR integrations.
- AI workflow vendors can be more polished for specific inpatient workflows.

Medgnosis advantage:

- Medgnosis has no opaque model debt and can make transparency a product feature.
- It can require model cards, TRIPOD+AI dossiers, ONC HTI-1 DSI attributes, fairness reports, calibration, drift monitoring, silent-mode evaluation, and CDS feedback before activation.
- It can tie prediction to care gaps, quality measures, and outcome evaluation.

Parity requirement:

- Model registry.
- Silent-mode validation.
- Calibration and subgroup performance.
- Drift monitoring.
- CDS Hooks model output.
- Feedback loop.
- Alert-burden dashboard.
- Clinical governance.

### Category H: Clinical Reasoning And Standards Infrastructure

Representative competitors and adjacent tools:

- cqf-ruler.
- HAPI FHIR clinical reasoning.
- Firely.
- Smile Digital Health.
- InterSystems IRIS for Health.
- 1upHealth.
- Redox.
- Health Gorilla.
- Aidbox-like FHIR platforms.
- Mirth/NextGen Connect and interface engines.

Buyer promise:

- FHIR infrastructure.
- Terminology.
- CQL evaluation.
- SMART support.
- CDS Hooks support.
- Data exchange.
- Integration plumbing.

Medgnosis risk:

- These platforms may be preferred by technical teams for standards infrastructure.
- Some offer deeper FHIR server maturity.

Medgnosis advantage:

- Medgnosis is not only infrastructure. It is a clinical application layer with workflows, measures, gaps, cohorts, patient workspace, admin operations, and care-team UX.

Parity requirement:

- Standards conformance.
- FHIR validation.
- SMART/CDS Hooks compatibility.
- Terminology/value-set operations.
- Measure evaluation.
- Integration documentation.
- Operational observability.

### Category I: Prior Authorization, Utilization Management, And Payer-Provider Workflow

Representative competitors:

- Cohere Health.
- Evolent specialty care.
- MCG Health.
- InterQual.
- Availity-like payer workflow rails.
- Da Vinci CRD/DTR/PAS implementation vendors.
- RCM and prior-auth automation vendors.

Buyer promise:

- Automate prior authorization.
- Guide ordering.
- Reduce administrative burden.
- Improve medical-necessity documentation.
- Connect payer rules to provider workflows.
- Support CMS interoperability and prior-authorization requirements.

Medgnosis risk:

- Prior authorization requires payer connectivity, regulatory workflow maturity, and document exchange.
- UM vendors own criteria and payer relationships.

Medgnosis advantage:

- Medgnosis can derive documentation packages from structured quality evidence, FHIR context, and care-gap logic.
- It can use CDS Hooks and SMART rails to deliver prospective prior-auth guidance.

Parity requirement:

- CRD/DTR/PAS roadmap.
- DocumentReference and coverage data support.
- Medical necessity rules.
- Documentation packages.
- Audit trail.
- Payer integration partnerships.

### Category J: Care Coordination, SDOH, Outreach, And Patient Engagement

Representative competitors:

- Unite Us.
- findhelp.
- WellSky.
- Patient outreach and engagement platforms.
- CRM/care-management systems.
- Home health and community coordination platforms.

Buyer promise:

- Close non-clinical gaps.
- Manage referrals.
- Outreach campaigns.
- Community-resource matching.
- Patient engagement.
- Care-team coordination.

Medgnosis risk:

- Medgnosis is not yet a mature patient-engagement or SDOH referral network.

Medgnosis advantage:

- It can identify the right patients and the clinical rationale for outreach.
- It can integrate SDOH/referral platforms as action channels.

Parity requirement:

- SDOH data model.
- Referral tracking.
- Outreach attempt tracking.
- Partner integrations.
- Intervention/outcome attribution.

### Category K: Healthcare Data Cloud And Analytics Platforms

Representative competitors and adjacent platforms:

- AWS HealthLake.
- Google Cloud Healthcare Data Engine.
- Microsoft Cloud for Healthcare.
- Snowflake Healthcare and Life Sciences.
- Databricks Healthcare and Life Sciences.
- Enterprise data warehouses and internal BI teams.

Buyer promise:

- Data ingestion.
- FHIR stores.
- Lakehouse analytics.
- AI-ready data.
- Governance.
- Scale.
- Enterprise contracts.

Medgnosis risk:

- Buyers may believe their data cloud plus BI stack is sufficient.
- Data platforms can absorb analytics budget.

Medgnosis advantage:

- Medgnosis is the clinical application and standards execution layer above the data platform.
- Data clouds store data; Medgnosis turns data into care gaps, measures, CDS, model governance, and clinical workflow.

Parity requirement:

- Reference architectures.
- Connectors.
- Data export/import.
- Security documentation.
- Deployment patterns.
- Integration with cloud data stores where needed.

## Strategic Category Decision

Medgnosis should not primarily define itself as:

- A generic population health dashboard.
- A generic data lake.
- A care-management CRM.
- An editorial CDSS content library.
- An EHR replacement.
- A pure quality-reporting submission tool.
- A pure predictive AI company.

Medgnosis should define itself as:

> A standards-native clinical intelligence platform for population health, quality, value-based care, and workflow-embedded clinical decision support.

This category is specific enough to be defensible and broad enough to cover buyer demand.

It lets Medgnosis say:

- We do population health, but with computable clinical logic.
- We do quality reporting, but with transparent measure governance.
- We do CDSS, but with CDS Hooks, SMART, feedback, and local evidence.
- We do predictive analytics, but with model transparency and governance.
- We do EHR integration, but vendor-neutral and standards-first.
- We do VBC workflows, but connected to care gaps, quality, and risk.

## Competitor Category Parity Matrix

### A. EHR-Native Population Health

| Capability            | Buyer expects                | Medgnosis today                                            | Gap                                                 | Priority |
| --------------------- | ---------------------------- | ---------------------------------------------------------- | --------------------------------------------------- | -------- |
| EHR launch            | Launch from patient chart    | SMART launch foundation, callback, handoff, patient import | Epic/Oracle sandbox evidence and user binding       | P0       |
| Patient context       | Patient-specific workspace   | Patient detail, launch Patient import/crosswalk            | Broader resource hydration and last-success rollups | P0       |
| Care gaps             | EHR-visible gaps             | Care gaps, bundles, worklists                              | Writeback/acknowledgement integration               | P1       |
| Quality measures      | Native measure dashboards    | Measures, QDM/CQL governance, QRDA/QPP foundations         | Full measure-library/version validation             | P0       |
| Risk scoring          | Embedded risk and registries | Risk model outputs, HCC/coding, MEWS/NEWS                  | Model registry, calibration, impactability          | P1       |
| Alerts                | EHR workflow alerts          | CDS Hooks and feedback support                             | End-to-end CDS Hooks conformance proof              | P0       |
| Patient outreach      | Portal/tasks/campaigns       | Close-the-loop foundations                                 | Outreach channel integrations                       | P2       |
| EHR operational trust | Vendor-certified integration | Tenant readiness evidence                                  | Vendor app registration proof and runbooks          | P0       |

Parity moves:

- Complete Epic, Oracle, and SMART Health IT sandbox evidence packages.
- Add a patient-context readiness panel that shows resources imported, last refresh, failed resources, and QDM replay status.
- Add visible CDS Hooks conformance evidence.
- Add EHR workflow demo: launch from chart, show care gap, explain evidence, return action, persist feedback.
- Add EHR writeback strategy for tasks, orders, ServiceRequest, CommunicationRequest, or documentation handoff where allowed.

Exceed moves:

- Make every EHR-launched recommendation traceable to FHIR resource, QDM event, CQL logic, measure version, value set, and governance state.
- Show semantic drift when local EHR gap logic differs from published measure logic.
- Publish an alert-burden and override dashboard no EHR vendor will comfortably expose.

### B. Standalone Population Health And VBC Platforms

| Capability              | Buyer expects                             | Medgnosis today                          | Gap                                                   | Priority |
| ----------------------- | ----------------------------------------- | ---------------------------------------- | ----------------------------------------------------- | -------- |
| Unified data foundation | EHR, claims, labs, pharmacy, SDOH         | EDW/star, FHIR staging, Bulk, QDM bridge | Integration Studio and claims/cost maturity           | P0       |
| Patient/member 360      | Longitudinal patient/member record        | Patient detail and tabs                  | Claims, outreach, SDOH, identity confidence, timeline | P1       |
| Care management         | Worklists, tasks, interventions           | Care gaps, care lists, close-the-loop    | Program model, assignment, outreach SLAs              | P1       |
| Cohort discovery        | Panel finder and segmentation             | Population finder, cohorts               | SDOH, cost, utilization, multi-contract filters       | P1       |
| Quality hub             | HEDIS/CMS/Stars/ACO                       | Measures and standards foundations       | Program libraries and certified exports               | P0       |
| VBC performance         | Attribution, cost, utilization, contracts | HCC/coding/risk partial                  | Claims, contracts, PMPM, shared savings               | P2       |
| Executive dashboards    | Leadership reporting                      | Dashboard                                | Decision hubs and ROI reporting                       | P1       |
| Services motion         | Implementation packages                   | Docs and plans                           | Fixed-scope offerings and playbooks                   | P0       |

Parity moves:

- Add Integration Studio: source catalog, connector health, mapping coverage, last success, failed rows, value-set coverage, EMPI health, QDM replay health, and DQ scorecards.
- Add Patient 360: timeline, measures, gaps, risks, HCC, meds, labs, encounters, claims, SDOH, outreach, notes, documents, source provenance, and identity confidence.
- Add care-management program model: enrollment, owner, stage, priority, due date, interventions, outcomes, comments, escalation, and audit.
- Add decision hubs: Population, Quality, VBC/ACO, Clinical Workflow, Standards Gateway, AI Governance.
- Add service packages: data readiness, EHR launch, quality measure migration, care-gap modernization, CQL/QDM governance, first VBC dashboard.

Exceed moves:

- Connect every care-management action to a standards-native evidence trail.
- Evaluate interventions, not only track tasks.
- Use CQL/QDM/DEQM/QRDA evidence to make quality dashboards submission-aware rather than just metric displays.

### C. Quality Reporting, eCQM, HEDIS, Stars, And Risk Adjustment

| Capability        | Buyer expects                     | Medgnosis today                     | Gap                                            | Priority |
| ----------------- | --------------------------------- | ----------------------------------- | ---------------------------------------------- | -------- |
| Measure library   | CMS/HEDIS/Stars program inventory | Measures and VSAC foundations       | Curated program-version catalog                | P0       |
| Measure execution | Reliable population calculation   | SQL authoritative, CQL shadow       | CQL promotion per measure and test decks       | P0       |
| QRDA              | Cat I and Cat III exports         | Serializer foundations              | External validator CI and submission workflows | P0       |
| FHIR dQM          | Measure and MeasureReport         | Persistence and FHIR ops foundation | `$evaluate-measure` maturity and CI            | P0       |
| DEQM gaps         | Payer-exchangeable gaps           | Fixture validation                  | Real payer/EHR exchange pilots                 | P1       |
| HEDIS/ECDS        | Plan/provider quality             | Not mature                          | NCQA/HEDIS mapping and data-source rules       | P1       |
| Stars             | MA/Part D quality performance     | Not mature                          | Stars dashboard and source mapping             | P2       |
| HCC/RAF           | Risk adjustment coding            | HCC analytics                       | V28, chart review, suspecting workflow         | P1       |
| Abstraction       | Manual review                     | Admin/governance foundations        | Abstraction worklists and evidence capture     | P1       |
| Audit             | Defensible review trail           | Audit and dossiers                  | Submission package and audit exports           | P0       |

Parity moves:

- Build a quality program catalog:
  - MIPS.
  - APP/MSSP.
  - Hospital IQR.
  - Medicaid Adult and Child Core Sets.
  - Universal Foundation.
  - HEDIS.
  - Stars.
  - ACO REACH.
  - GUIDE/EOM/KCC where relevant.
- Add measure-year versioning with effective dates, measure steward, reporting format, value-set pin, CQL/ELM artifact, test deck, data-source requirements, and submission path.
- Add validator-backed CI for QRDA, QPP JSON, FHIR MeasureReport, DEQM Gaps-in-Care, and FHIR fixtures.
- Add abstraction worklists for missing numerator evidence, exclusions, exceptions, hospice, death, encounter, lab, medication, and documentation review.
- Add HCC/RAF workflow: suspect conditions, evidence, recapture, unsupported codes, provider attestation, and audit.

Exceed moves:

- Publish measure dossiers that include CQL, ELM, VSAC value-set pins, test-deck coverage, SQL/CQL reconciliation, semantic drift, MeasureReport sample, QRDA validation evidence, and governance decision.
- Make "semantic drift" a product advantage: Medgnosis can show exactly when a local operational quality definition is not equivalent to a published eCQM.
- Create a single author-once execution path that supports dashboard, care gap, DEQM, MeasureReport, QRDA, and CDS.

### D. ACO And Value-Based Care Enablement

| Capability              | Buyer expects                   | Medgnosis today       | Gap                                             | Priority |
| ----------------------- | ------------------------------- | --------------------- | ----------------------------------------------- | -------- |
| Attribution             | Assigned population by contract | Not mature            | Attribution engine and roster management        | P1       |
| Contract performance    | Shared savings, quality, cost   | Not mature            | Contract model and scorecards                   | P2       |
| Care opportunities      | Preventive and chronic gaps     | Care gaps, bundles    | Priority/impactability and campaign workflow    | P1       |
| Practice transformation | Provider-level action           | Dashboards, worklists | Provider/practice scorecards and coaching views | P1       |
| Risk adjustment         | RAF/HCC                         | HCC analytics         | Suspecting, recapture, evidence and attestation | P1       |
| Cost/utilization        | ED, IP, SNF, pharmacy, PMPM     | Limited               | Claims ingestion and utilization marts          | P2       |
| Field services          | Operational support             | Not productized       | Services package                                | P0       |
| Outcome evaluation      | Prove intervention value        | Partial               | Intervention evaluation templates               | P1       |

Parity moves:

- Add attribution model: payer, contract, population, provider, practice, eligibility period, and assignment rules.
- Add VBC scorecards: quality, utilization, cost, RAF, leakage, access, care gaps, outreach, and contract performance.
- Add practice/provider worklists: top patients by gap value, risk, upcoming appointment, recapture opportunity, overdue follow-up, and predicted avoidable utilization.
- Add VBC services package around implementation, data readiness, monthly operating cadence, and governance.

Exceed moves:

- Tie every VBC action to computable clinical logic and measure evidence.
- Evaluate whether campaigns change outcomes, not just whether tasks close.
- Use CDS Hooks to bring VBC intelligence into the clinical encounter.

### E. CDSS Knowledge And Reference Content

| Capability        | Buyer expects                           | Medgnosis today                | Gap                                         | Priority |
| ----------------- | --------------------------------------- | ------------------------------ | ------------------------------------------- | -------- |
| Clinical answers  | Trusted knowledge retrieval             | AI insights foundation         | Grounded RAG, citations, refusal            | P1       |
| Editorial content | Curated disease/drug library            | Not core                       | Partner/integrate, do not clone             | P3       |
| Local evidence    | Patient/population-specific explanation | Data and measures exist        | Evidence summary generator                  | P1       |
| Guideline logic   | Operationalized care guidance           | Care bundles, rules, CDS Hooks | Governance and PlanDefinition/CQL direction | P1       |
| User trust        | Provenance and source visibility        | Dossiers direction             | Visible citations and logic source          | P0       |
| Governance        | Clinical review and approval            | Admin/governance foundation    | Guideline committee workflow                | P1       |

Parity moves:

- Do not build an UpToDate clone.
- Add "local evidence answer" workflow:
  - Ask a question.
  - Identify relevant patient/cohort/gap/measure context.
  - Cite local evidence.
  - Cite guideline/source content only when licensed or provided.
  - Show confidence and limitations.
  - Refuse when evidence is insufficient.
- Add care-bundle provenance: guideline source, measure source, value set, approval body, last reviewed, logic version, and owner.
- Add clinical review workflow: draft, review, approve, publish, retire.

Exceed moves:

- Make Medgnosis the local computable evidence layer beneath reference content.
- Show the difference between "published guideline says" and "our patients show."
- Convert approved local evidence into CDS Hooks cards, care gaps, measures, and worklists.

### F. Clinical Pathways, Order Sets, And Care Plans

| Capability         | Buyer expects                   | Medgnosis today               | Gap                                 | Priority |
| ------------------ | ------------------------------- | ----------------------------- | ----------------------------------- | -------- |
| Order sets         | Evidence-based ordering         | Orders and auto-order support | Governed order-set authoring/export | P2       |
| Pathways           | Clinical pathway workflow       | Care bundles, rules           | Pathway model and stage tracking    | P1       |
| Care plans         | Goals, tasks, interventions     | Close-the-loop, SuperNote     | CarePlan/FHIR and team workflow     | P1       |
| EHR embedding      | Active guidance in workflow     | CDS Hooks foundation          | Conformance and writeback           | P0       |
| Feedback           | Accept/override tracking        | CDS feedback route            | Governance dashboards               | P0       |
| Variation analysis | Provider/service-line variation | Not mature                    | Pathway adherence analytics         | P2       |

Parity moves:

- Add pathway model: condition, inclusion criteria, stage, recommended actions, contraindications, exclusion logic, evidence source, owner, version, status.
- Add clinical pathway cards through CDS Hooks.
- Add order recommendation support with explainability and non-interruptive defaults.
- Add pathway adherence dashboard and provider variation.
- Add care-plan tasking and FHIR CarePlan/ServiceRequest/CommunicationRequest export strategy.

Exceed moves:

- Every pathway recommendation should show:
  - Patient evidence.
  - Rule or CQL logic.
  - Value sets.
  - Guideline source.
  - Prior overrides.
  - Outcome history.
  - Feedback/override reason.
- Link pathway adoption to quality and outcome measures.

### G. Predictive CDS And AI Clinical Surveillance

| Capability       | Buyer expects                               | Medgnosis today                          | Gap                              | Priority |
| ---------------- | ------------------------------------------- | ---------------------------------------- | -------------------------------- | -------- |
| Risk models      | Readmission, deterioration, no-show, sepsis | Heuristic/published scores and MEWS/NEWS | Trained validated models         | P1       |
| Model governance | Model cards and validation                  | Not complete                             | Registry and dossiers            | P0       |
| Silent mode      | Validate before alerting                    | Not complete                             | Silent evaluation harness        | P0       |
| CDS delivery     | EHR alerts                                  | CDS Hooks foundation                     | Predictive cards and feedback    | P1       |
| Alert burden     | Override/acceptance monitoring              | Feedback route and burden support        | Dashboard and suppression policy | P0       |
| Fairness         | Subgroup performance                        | Not complete                             | Fairness/calibration reports     | P0       |
| Drift            | Post-deployment monitoring                  | Not complete                             | Drift and recalibration workflow | P1       |
| FDA/ONC posture  | Regulatory boundaries                       | Roadmap                                  | HTI-1/TRIPOD+AI/FDA scope docs   | P0       |

Parity moves:

- Build model governance before building model marketing claims.
- Add model registry with:
  - Intended use.
  - Target outcome.
  - Cohort.
  - Predictors.
  - Training source.
  - Validation source.
  - AUROC/AUPRC.
  - Calibration.
  - Brier score.
  - decision-curve net benefit.
  - Subgroup/fairness performance.
  - Missingness.
  - Drift monitoring.
  - Owner.
  - Approval status.
  - CDS activation status.
  - HTI-1 DSI source attributes.
  - TRIPOD+AI dossier.
- Add silent-mode validation harness.
- Add first validated models:
  - 30-day readmission.
  - ED return.
  - No-show.
  - Medication nonadherence.
  - Deterioration using MEWS/NEWS baseline.
  - Potentially sepsis only after high governance bar.
- Add alert-burden dashboard.

Exceed moves:

- Make transparency the default product surface. Every model should ship with a dossier before it can alert clinicians.
- Compare local model performance against published scores and show calibration drift.
- Use CDS Hooks feedback to measure whether predictive recommendations change action and outcomes.

### H. Clinical Reasoning And Standards Infrastructure

| Capability      | Buyer expects               | Medgnosis today           | Gap                                        | Priority |
| --------------- | --------------------------- | ------------------------- | ------------------------------------------ | -------- |
| FHIR server/API | Standards-based resources   | FHIR R4 read APIs         | Broader profiles and writes/operations     | P1       |
| SMART           | Launch and backend services | Foundations and JWKS      | Production conformance evidence            | P0       |
| CDS Hooks       | Services and feedback       | Discovery/feedback        | 2.0.1 full conformance proof               | P0       |
| CQL             | Executable logic            | Sidecar/shadow governance | Production promotion by measure            | P0       |
| DEQM            | Gaps-in-Care                | Fixture validation        | Real exchange pilot                        | P1       |
| QRDA/QPP        | Submission artifacts        | Serializer foundations    | Validator CI and workflow                  | P0       |
| Terminology     | VSAC/value sets             | VSAC service foundations  | Full annual operations and expansion cache | P1       |
| Observability   | Ops readiness               | System Health             | Runbooks and alerting                      | P1       |

Parity moves:

- Publish a standards conformance dashboard:
  - FHIR fixture validation.
  - SMART metadata.
  - CDS Hooks service list and feedback status.
  - DEQM validation.
  - QRDA validation.
  - QPP validation.
  - CQL shadow/promotion status.
  - VSAC drift.
  - Bulk Data readiness.
- Add developer docs with sample SMART launch, CDS Hook request/response, FHIR read, DEQM bundle, QRDA export, and MeasureReport.
- Keep HAPI/clinical-reasoning sidecar operationally visible.

Exceed moves:

- Productize clinical reasoning as a buyer-visible trust layer, not just backend plumbing.
- Create a "measure authority" screen that shows whether SQL, CQL, manual, import, or external source is authoritative for each measure.

### I. Prior Authorization And Utilization Management

| Capability            | Buyer expects                   | Medgnosis today                 | Gap                                       | Priority |
| --------------------- | ------------------------------- | ------------------------------- | ----------------------------------------- | -------- |
| CRD                   | Coverage requirements discovery | CDS Hooks/order-sign foundation | CRD service design and payer connectivity | P2       |
| DTR                   | Documentation templates/rules   | SuperNote and FHIR foundations  | Questionnaire/package workflow            | P2       |
| PAS                   | Authorization submission        | Not mature                      | X12/FHIR/payer integration                | P3       |
| Medical necessity     | Criteria logic                  | Rules, measures, bundles        | UM criteria library/integration           | P2       |
| Documentation package | Evidence packet                 | SuperNote and patient evidence  | Prior-auth packet builder                 | P2       |
| Audit                 | Traceable decision support      | Audit foundation                | Payer/provider exchange audit             | P2       |

Parity moves:

- Build prior-auth as a targeted standards lane, not a generic RCM module.
- Start with CRD/DTR around one high-value workflow: imaging, specialty drug, cardiology procedure, or diabetes supplies.
- Use Medgnosis evidence to prefill documentation.
- Package medical-necessity evidence from FHIR, QDM, care gaps, orders, labs, and notes.

Exceed moves:

- Use the same CQL/QDM/FHIR evidence spine for quality, care gaps, CDS, and prior-auth support.
- Show why the recommendation was made and what evidence satisfies payer criteria.

### J. Care Coordination, SDOH, Outreach, And Engagement

| Capability             | Buyer expects              | Medgnosis today            | Gap                          | Priority |
| ---------------------- | -------------------------- | -------------------------- | ---------------------------- | -------- |
| Outreach               | Phone/SMS/portal/campaigns | Close-the-loop foundations | Channel integrations         | P2       |
| SDOH                   | Needs and referrals        | Limited                    | SDOH data and referral model | P2       |
| Community resources    | Closed-loop referrals      | Not mature                 | Partner integration          | P3       |
| Care teams             | Assignments and tasks      | Care lists                 | Team task engine             | P1       |
| Intervention tracking  | Outcomes and status        | Close-the-loop             | Intervention registry        | P1       |
| Patient engagement ROI | Impact measurement         | Not mature                 | Evaluation templates         | P2       |

Parity moves:

- Add outreach attempts and outcomes:
  - Phone.
  - Portal.
  - SMS/email placeholder.
  - Letter.
  - Unable to reach.
  - Patient declined.
  - Scheduled.
  - Completed.
- Add SDOH observations and referral tracking.
- Integrate with SDOH referral networks rather than building the whole network.
- Add upcoming appointment/huddle logic.

Exceed moves:

- Measure whether outreach changed quality performance, utilization, risk, or outcomes.
- Tie outreach to computable care-gap logic and evidence.

### K. Healthcare Data Cloud And Analytics

| Capability       | Buyer expects            | Medgnosis today                 | Gap                               | Priority |
| ---------------- | ------------------------ | ------------------------------- | --------------------------------- | -------- |
| Cloud deployment | Scalable architecture    | Node/Postgres/Redis/Solr/docker | Reference architectures           | P1       |
| Data ingestion   | Pipelines and connectors | FHIR/Bulk foundations           | Claims, labs, pharmacy, SDOH, ADT | P1       |
| Analytics        | BI and dashboards        | App dashboards                  | Export and semantic layer         | P2       |
| Governance       | Catalog and lineage      | Audit/dossiers partial          | Source catalog and lineage UI     | P1       |
| AI-ready data    | Feature generation       | Risk/models partial             | Feature store/model registry      | P1       |
| Integration      | APIs/connectors          | Open routes                     | SDK/examples                      | P2       |

Parity moves:

- Publish deployment patterns:
  - Local demo.
  - On-prem.
  - VPS.
  - Customer cloud.
  - AWS.
  - Azure.
  - GCP.
  - Existing warehouse integration.
- Add data source catalog and lineage.
- Add export APIs for downstream BI.

Exceed moves:

- Do not compete with cloud platforms as storage. Be the standards-native clinical intelligence app that runs on top of them.
- Show clinical logic lineage that generic data clouds do not provide.

## Competitor-By-Competitor Notes

### Epic Healthy Planet

What Epic wins on:

- Native Epic workflow.
- Embedded patient chart context.
- Population registries.
- Care gaps and quality workflows.
- Epic ecosystem trust.
- Cosmos adjacent research/data narrative.

Medgnosis parity:

- SMART launch into patient workspace.
- FHIR and Bulk Data import.
- Patient 360.
- Care gaps and worklists.
- Quality measures.
- Risk scores.
- CDS Hooks with feedback.
- Epic sandbox registration and proof.

Medgnosis exceed:

- Vendor-neutral multi-EHR support.
- Transparent measure dossiers and semantic-drift governance.
- CDS Hooks override analytics and alert-burden transparency.
- Standards-native CQL/QDM/DEQM/QRDA execution layer.

### Oracle Health Population Health And Quality Management

What Oracle wins on:

- Enterprise footprint.
- EHR integration.
- Population intelligence and quality management packaging.
- Oracle data/cloud ecosystem.

Medgnosis parity:

- Oracle/Cerner sandbox readiness.
- Population and quality dashboards.
- EHR tenant readiness.
- Measure and care-gap workflow.

Medgnosis exceed:

- Open standards focus, transparent dossiers, and vendor-neutral deployment.
- Faster iteration for standards-native CDS and dQM workflows.

### Arcadia

What Arcadia wins on:

- Population health packaging.
- Data aggregation.
- Value-based care analytics.
- Care management and quality workflows.
- Customer implementation maturity.

Medgnosis parity:

- Integration Studio.
- Patient/member 360.
- Quality dashboards.
- Risk stratification.
- Care-gap closure.
- VBC scorecards.

Medgnosis exceed:

- Computable clinical logic from CQL/QDM/FHIR.
- CDS Hooks delivery.
- Transparent measure/model governance.

### Innovaccer

What Innovaccer wins on:

- Healthcare data activation platform messaging.
- Population health and VBC apps.
- CRM/care-management direction.
- Enterprise integration story.

Medgnosis parity:

- Unified data foundation.
- Data quality.
- Longitudinal patient view.
- Care management workflows.
- Quality and risk dashboards.
- Services packaging.

Medgnosis exceed:

- Standards-native executable clinical knowledge.
- DQM, DEQM, QRDA, CDS Hooks, SMART, QDM, and CQL as core substrate.

### Health Catalyst

What Health Catalyst wins on:

- Enterprise analytics.
- Data operating system heritage.
- Quality improvement services.
- Broad healthcare analytics portfolio.

Medgnosis parity:

- Data foundation.
- Population analytics.
- Quality dashboards.
- Improvement worklists.
- Implementation playbooks.

Medgnosis exceed:

- More productized workflow-embedded CDS.
- Stronger standards execution and transparent measure governance.

### WellStack

What WellStack wins on:

- Clear data foundation, Patient/Member 360, Navigate, Decision Hubs, AI/ML enablement, services, and AI Lab packaging.
- Executive-friendly positioning.

Medgnosis parity:

- Platform packaging:
  - Data Foundation.
  - Patient 360.
  - Population Hub.
  - Quality Hub.
  - VBC/ACO Hub.
  - Clinical Workflow Hub.
  - Standards Gateway.
  - AI Governance.
- Integration Studio.
- Care management programs.
- Services-led pilot offers.

Medgnosis exceed:

- Clinical standards execution: CQL/QI-Core/QDM/DEQM/MeasureReport/QRDA/QPP/CDS Hooks/SMART.
- Transparent measure and model dossiers.
- Workflow-embedded recommendations with feedback.

### Lightbeam Health Solutions

What Lightbeam wins on:

- Population health management for value-based care.
- Patient engagement and care-gap workflows.
- Analytics and provider enablement.

Medgnosis parity:

- Care gaps.
- Cohorts.
- Risk.
- Outreach/worklists.
- Quality views.

Medgnosis exceed:

- Evidence-backed and standards-native care-gap logic.
- CDS Hooks and MeasureReport/DEQM outputs.

### Azara Healthcare

What Azara wins on:

- Community health, FQHC, quality reporting, registries, and care-gap workflows.
- Operational fit for safety-net/community populations.

Medgnosis parity:

- Registries.
- Care gaps.
- Quality dashboards.
- Outreach.
- SDOH.

Medgnosis exceed:

- Standards-native clinical reasoning and EHR integration depth.
- Stronger CQL/QDM/DEQM path.

### Medisolv

What Medisolv wins on:

- Quality reporting specialization.
- eCQM and regulatory reporting credibility.
- Submission-oriented workflows.

Medgnosis parity:

- eCQM library.
- QRDA Cat I/Cat III.
- QPP JSON.
- FHIR MeasureReport.
- Validation CI.
- Submission packages.

Medgnosis exceed:

- Quality logic also drives care gaps and CDS in the same platform.
- Semantic drift dossiers make local-vs-standards gaps visible.

### Inovalon

What Inovalon wins on:

- Large healthcare data platform.
- Quality, risk adjustment, provider, payer, and life-sciences analytics.
- Data connectivity and scale.

Medgnosis parity:

- Quality and risk analytics.
- HCC/coding workflows.
- Data ingestion.
- Patient/member view.

Medgnosis exceed:

- Local self-hostable standards-native clinical workflow.
- Transparent model/measure governance rather than black-box analytics.

### Cotiviti

What Cotiviti wins on:

- Quality improvement, risk adjustment, payment accuracy, and payer analytics.
- HEDIS/Stars operations.

Medgnosis parity:

- HEDIS/Stars roadmap.
- Risk adjustment.
- Quality worklists.
- Audit trails.

Medgnosis exceed:

- Provider-side CDS delivery and evidence transparency.

### Cedar Gate Technologies

What Cedar Gate wins on:

- Value-based-care analytics.
- Contracting, cost, quality, and risk performance.

Medgnosis parity:

- VBC scorecards.
- Attribution.
- Cost/utilization.
- Quality metrics.
- Risk/HCC.

Medgnosis exceed:

- Standards-native clinical workflows that directly intervene at patient/provider level.

### Aledade

What Aledade wins on:

- Physician-led ACO enablement.
- Primary-care practice relationships.
- Actionable insights plus expert support.
- Shared savings operating model.

Medgnosis parity:

- Practice/provider panels.
- Preventive gaps.
- Chronic disease workflows.
- Risk and quality scorecards.

Medgnosis exceed:

- Sell as software infrastructure for organizations that want internal VBC capability and standards-native CDS rather than outsourced ACO operations.

### Lumeris

What Lumeris wins on:

- Primary-care transformation services.
- AI-powered care orchestration messaging.
- VBC operating model.

Medgnosis parity:

- Care orchestration workflows.
- AI governance.
- Primary-care population dashboard.
- Risk and care-gap prioritization.

Medgnosis exceed:

- Transparent clinical logic and model dossiers.
- Standards-native CDS rails.

### Evolent

What Evolent wins on:

- Specialty VBC services.
- Health-plan/provider partnerships.
- Utilization and specialty care management.

Medgnosis parity:

- Specialty program templates.
- Prior-auth/UM roadmap.
- Risk/quality/cost workflows.

Medgnosis exceed:

- FHIR/CRD/DTR/PAS-ready evidence generation and provider workflow embedding.

### Signify Health

What Signify wins on:

- In-home evaluations.
- Nationwide clinician network.
- Gap closure and risk assessment services.

Medgnosis parity:

- In-home visit import/outreach workflow.
- Risk/HCC/care-gap documentation.
- Home/community care context.

Medgnosis exceed:

- Evidence spine that converts in-home findings into FHIR/QDM/measure/CDS artifacts.

### UpToDate

What UpToDate wins on:

- Clinical content brand trust.
- Broad clinician adoption.
- Editorial process.

Medgnosis parity:

- Do not attempt full content parity.
- Provide cited, local evidence explanations and guideline provenance.

Medgnosis exceed:

- Answer local patient/population questions with Medgnosis data and computable logic.

### DynaMed

What DynaMed wins on:

- Evidence-based clinical summaries and clinical decision support content.

Medgnosis parity:

- Cite sources and provide local evidence summaries.

Medgnosis exceed:

- Convert evidence into operational measures, gaps, CDS cards, and outcome tracking.

### Elsevier ClinicalKey AI

What ClinicalKey AI wins on:

- AI interface over trusted Elsevier clinical content.

Medgnosis parity:

- Ground AI answers and provide citations.

Medgnosis exceed:

- Combine reference answers with local patient evidence, measure logic, and workflow actions.

### OpenEvidence

What OpenEvidence wins on:

- Fast AI medical answer workflow.
- Literature-oriented query experience.

Medgnosis parity:

- Clinician-friendly question answering for local evidence and approved content.

Medgnosis exceed:

- Trace recommendations to patient data, quality measures, care gaps, and EHR actions.

### Zynx Health

What Zynx wins on:

- Evidence-based order sets and care plans.

Medgnosis parity:

- Care bundles, pathway governance, order recommendations, and CDS Hooks delivery.

Medgnosis exceed:

- Measure whether order sets and care plans improve outcomes and quality metrics.

### AgileMD

What AgileMD wins on:

- EHR-integrated clinical pathways.
- FDA-cleared eCART clinical deterioration suite.
- Rapid deployment and workflow focus.

Medgnosis parity:

- Clinical pathway model.
- Deterioration/MEWS/NEWS lane.
- EHR workflow embedding.
- Predictive model governance.

Medgnosis exceed:

- Transparent validation, CDS feedback, model dossiers, and integration with care gaps and quality measures.

### Rothman Index

What Rothman wins on:

- Recognizable patient acuity/deterioration index.
- Inpatient monitoring niche.

Medgnosis parity:

- Early warning scores and surveillance feed.
- Deterioration model governance path.

Medgnosis exceed:

- Open model performance, local calibration, fairness, and alert-burden measurement.

### Epic Predictive Models

What Epic wins on:

- Embedded EHR-native predictions.
- Large install base.
- Deep workflow context.

Medgnosis parity:

- Predictive model registry and CDS delivery.
- EHR launch and FHIR context.

Medgnosis exceed:

- External validation posture, transparent dossiers, and willingness to show local performance, subgroup performance, and override rates.

### Pieces / Smarter Technologies

What Pieces-style AI wins on:

- AI clinical summaries.
- Workflow augmentation.
- Inpatient/outpatient productivity claims.

Medgnosis parity:

- SuperNote, patient summaries, AI insights, RAG/citation roadmap.

Medgnosis exceed:

- Stronger guardrails: citations, refusal, audit, patient evidence, and governance before clinical activation.

### Smile Digital Health / InterSystems / Redox / 1upHealth / Health Gorilla

What they win on:

- Interoperability plumbing.
- FHIR and integration maturity.
- Network connectivity.

Medgnosis parity:

- FHIR/Bulk/SMART/CDS Hooks.
- Connector documentation.
- Integration Studio.

Medgnosis exceed:

- Clinical application layer with measures, gaps, CDS, and governance, not just data exchange.

### AWS / Google / Microsoft / Snowflake / Databricks

What they win on:

- Enterprise data platforms.
- Scale.
- Cloud contracts.
- AI infrastructure.

Medgnosis parity:

- Reference architectures and deployment patterns.
- Data import/export.

Medgnosis exceed:

- Domain-specific clinical standards execution and workflow layer.

## Master Capability Backlog

### P0: Must-Have To Avoid Direct Competitive Loss

These are the highest-priority gaps for credible Medgnosis competition in population health and CDSS.

- Product packaging:
  - Medgnosis Data Foundation.
  - Medgnosis Patient 360.
  - Medgnosis Population Hub.
  - Medgnosis Quality Hub.
  - Medgnosis VBC/ACO Hub.
  - Medgnosis Clinical Workflow Hub.
  - Medgnosis Standards Gateway.
  - Medgnosis AI Governance.
- Truth-based capability matrix:
  - Available now.
  - Pilot-ready.
  - Foundation implemented.
  - Roadmapped.
  - Partner/integration only.
- Integration Studio:
  - Source catalog.
  - EHR tenants.
  - FHIR/Bulk readiness.
  - Claims/pharmacy/lab/SDOH placeholders.
  - Last success.
  - Failed rows.
  - Resource coverage.
  - QDM replay status.
  - EMPI health.
  - Value-set coverage.
  - Data-quality scorecard.
- EHR proof:
  - Epic sandbox evidence.
  - Oracle sandbox evidence.
  - SMART Health IT regression.
  - Launch-to-patient-workspace demo.
  - CDS Hooks request/response demo.
  - Bulk Data import demo.
- Standards validation:
  - FHIR validation.
  - DEQM validation.
  - QRDA Cat I validation.
  - QRDA Cat III validation.
  - QPP JSON validation.
  - MeasureReport validation.
  - CDS Hooks conformance evidence.
  - SMART launch conformance evidence.
- Quality measure maturity:
  - Program-version catalog.
  - Measure authority model.
  - CQL/QDM promotion workflow.
  - Test decks.
  - Measure dossiers.
  - Semantic drift UI.
  - QRDA/QPP export package.
- Clinical workflow:
  - Patient 360.
  - Care-gap worklists.
  - Team assignments.
  - Outreach attempts.
  - Intervention status.
  - CDS feedback dashboard.
  - Alert-burden dashboard.
- AI/model governance:
  - Model registry.
  - HTI-1 DSI attribute support.
  - TRIPOD+AI dossier.
  - Silent-mode validation.
  - Fairness and calibration reports.
  - AI citation/refusal/audit path.
- Sales packaging:
  - First EHR integration pilot.
  - Quality reporting readiness assessment.
  - Care-gap modernization sprint.
  - CQL/QDM governance accelerator.
  - VBC readiness assessment.

### P1: Required For Strong Market Competitiveness

- Patient 360 expansion:
  - Timeline.
  - Source provenance.
  - Identity confidence.
  - Claims.
  - Outreach.
  - SDOH.
  - Documents.
  - Risk/HCC.
- Care management program model:
  - Program.
  - Enrollment.
  - Stage.
  - Owner.
  - Priority.
  - SLA.
  - Intervention.
  - Outcome.
  - Escalation.
- Chronic disease templates:
  - Diabetes.
  - Hypertension.
  - CKD.
  - COPD.
  - Heart failure.
  - ASCVD.
  - Behavioral health.
  - Maternal health.
- Quality program templates:
  - MIPS.
  - APP/MSSP.
  - Hospital IQR.
  - Medicaid Adult/Child Core.
  - Universal Foundation.
  - HEDIS.
  - Stars.
- HCC/risk adjustment:
  - V28.
  - Suspect conditions.
  - Recapture.
  - Evidence panel.
  - Provider attestation.
  - Audit.
- Predictive model first wave:
  - Readmission.
  - No-show.
  - ED return.
  - Medication nonadherence.
  - Deterioration baseline.
- CDS governance:
  - Clinical review board workflow.
  - Override reason analysis.
  - Suppression rules.
  - Pathway versioning.
- Services:
  - Fixed-scope implementation packages.
  - Validation reports.
  - ROI calculators.
  - Buyer battlecards.

### P2: Important For Category Expansion

- Claims/cost/contract:
  - Eligibility.
  - Medical claims.
  - Pharmacy claims.
  - Remits.
  - Allowed/paid amounts.
  - Contract terms.
  - PMPM.
  - Utilization.
  - Shared savings.
- VBC/ACO hub:
  - Attribution.
  - Practice rosters.
  - Provider scorecards.
  - Leakage/referrals.
  - Cost/utilization.
  - Contract simulation.
- Prior authorization:
  - CRD proof of concept.
  - DTR documentation package.
  - Medical necessity evidence.
  - Payer partner pilot.
- SDOH and outreach:
  - SDOH observations.
  - Resource referrals.
  - Community partner integration.
  - Patient engagement channels.
- Operations:
  - ADT/bed/ED flow integration.
  - Discharge planning.
  - TCM.
  - Capacity-aware intervention planning.

### P3: Partner Or Optional

- Full editorial clinical content library.
- Full patient engagement CRM.
- Full RCM/denials platform.
- Full payer UM criteria library.
- Full community resource network.
- Native actuarial contract modeling suite.
- Deep specialty-care services workforce.

### P4: Avoid Unless Strategy Changes

- Trying to replace Epic or Oracle as the EHR.
- Trying to replace UpToDate as a content publisher.
- Trying to replace cloud data platforms as storage.
- Trying to build every payer connectivity rail internally.
- Trying to sell unvalidated AI before model governance exists.
- Trying to claim certified quality submission before external validation is in CI.

## Phased Parity Plan

### Phase 0: Reposition And Truth Baseline, 0-30 Days

Goal:

- Stop framing the market as WellStack-only.
- Make Medgnosis understandable as a unified population health and CDSS platform with a standards-native wedge.

Deliverables:

- Update product narrative:
  - Transparent.
  - Standards-native.
  - Clinical intelligence.
  - Population health plus workflow-embedded CDS.
- Publish truth-based capability matrix.
- Create competitor battlecards:
  - Epic Healthy Planet.
  - Oracle Health.
  - Arcadia.
  - Innovaccer.
  - Health Catalyst.
  - WellStack.
  - Medisolv.
  - Inovalon/Cotiviti.
  - UpToDate/DynaMed/ClinicalKey AI.
  - Zynx/AgileMD.
  - AWS/Google/Microsoft/Snowflake/Databricks.
- Create demo scripts:
  - Patient 360 and care gaps.
  - Quality measure governance and semantic drift.
  - EHR launch and CDS Hooks.
  - Bulk Data import and QDM replay.
  - Close-the-loop care coordination.
  - AI/model governance preview.
- Create website category pages:
  - Population Health.
  - Quality and Digital Measures.
  - Clinical Decision Support.
  - Value-Based Care.
  - Standards Gateway.
  - AI Governance.

Acceptance criteria:

- No sales claim depends on unimplemented behavior.
- WellStack is represented as one competitor, not the primary market definition.
- Buyers can see how Medgnosis compares to EHR-native, PHM, quality, CDSS, and standards platforms.

### Phase 1: Standards And EHR Proof, 30-90 Days

Goal:

- Build the proof required to win against EHR-native tools and standards-infrastructure skeptics.

Deliverables:

- Epic sandbox evidence package.
- Oracle/Cerner sandbox evidence package.
- SMART Health IT regression package.
- CDS Hooks conformance package.
- FHIR validation package.
- DEQM validation package.
- QRDA/QPP validation plan.
- EHR readiness UI expansion:
  - Last successful launch.
  - Last successful FHIR read.
  - Last Bulk job.
  - Last QDM replay.
  - Resource-level last success.
  - Failures and retry status.
- Launch-to-patient-workspace demo.

Acceptance criteria:

- A buyer can see Medgnosis embedded in an EHR context.
- Technical diligence can review concrete standards evidence.

### Phase 2: Patient 360 And Integration Studio, 60-150 Days

Goal:

- Match the core PHM data-foundation and longitudinal-record expectation.

Deliverables:

- Integration Studio:
  - Source systems.
  - Connector status.
  - Ingest runs.
  - Bulk Data jobs.
  - FHIR resource coverage.
  - EDW hydration coverage.
  - QDM replay coverage.
  - Mapping/value-set coverage.
  - Data quality.
  - EMPI/crosswalk status.
- Patient 360:
  - Timeline.
  - Conditions.
  - Medications.
  - Labs/vitals.
  - Encounters.
  - Procedures.
  - Allergies.
  - Documents.
  - Care gaps.
  - Measures.
  - Orders.
  - Risk/HCC.
  - Outreach.
  - Identity confidence.
  - Source provenance.
- Claims/pharmacy landing design.

Acceptance criteria:

- Medgnosis can demo the same "single longitudinal record" buyers expect from WellStack, Arcadia, Innovaccer, Epic, and Oracle.
- Medgnosis adds evidence lineage competitors rarely expose.

### Phase 3: Quality Hub And Digital Measure Maturity, 90-210 Days

Goal:

- Compete seriously with Medisolv, Inovalon, Cotiviti, EHR quality modules, and PHM quality dashboards.

Deliverables:

- Measure program catalog.
- Measure-year/version model.
- Measure dossier v1.
- CQL/QDM promotion workflow v1.
- Test deck surfacing.
- QRDA Cat I/Cat III validation CI.
- QPP JSON validation CI.
- FHIR MeasureReport validation CI.
- DEQM Gaps-in-Care validation CI.
- Abstraction worklists.
- HEDIS/ECDS and Stars mapping plan.
- CMS122 drift demo turned into a product story.

Acceptance criteria:

- A quality buyer can see exactly which measures are SQL-authoritative, CQL-shadow, CQL-authoritative, imported, or manual.
- A measure export package can pass external validation for selected measures.
- Semantic drift is presented as a governance advantage, not a defect.

### Phase 4: Care Management And Close-The-Loop Parity, 120-240 Days

Goal:

- Match operational PHM vendors in care coordination while preserving standards depth.

Deliverables:

- Care program model.
- Chronic disease templates.
- Work queues.
- Assignments.
- Due dates and SLAs.
- Outreach attempts.
- Intervention status.
- Huddle views.
- Upcoming appointment gap view.
- Patients with gaps and no appointment.
- Medication reconciliation/MTM workflow.
- Discharge/TCM workflow.
- Care-plan summaries.

Acceptance criteria:

- A care coordinator can run a daily panel from Medgnosis.
- Care-gap closure actions are auditable and measurable.

### Phase 5: CDS Hooks, Pathways, And Alert-Burden Governance, 150-270 Days

Goal:

- Compete with CDSS execution vendors and EHR-native alerting by delivering standards-based workflow CDS with transparency.

Deliverables:

- CDS Hooks 2.0.1 conformance evidence.
- Feedback dashboard.
- Override reason analytics.
- Alert burden by service, provider, clinic, and condition.
- Suppression and severity policy.
- Pathway model.
- Care-bundle-to-CDS workflow.
- Order recommendation governance.
- PlanDefinition/ActivityDefinition roadmap.
- Patient-specific CDS evidence panel.

Acceptance criteria:

- Medgnosis can show accepted, overridden, ignored, and acted-upon recommendations.
- Medgnosis can prove alert burden and outcome impact, not only generate alerts.

### Phase 6: AI And Predictive CDS Governance, 180-330 Days

Goal:

- Enter the predictive CDS market without opaque-model debt.

Deliverables:

- Model registry.
- TRIPOD+AI dossier template.
- ONC HTI-1 DSI attribute model.
- Silent-mode validation harness.
- Calibration/fairness/drift reports.
- First validated model:
  - 30-day readmission or no-show is safer than sepsis as the initial flagship.
- AI answer governance:
  - RAG.
  - Citations.
  - Refusal.
  - Confidence.
  - Audit.
  - Human review.
- Predictive CDS Hooks cards after governance approval.

Acceptance criteria:

- No model can become active clinical CDS without validation and governance state.
- AI claims are evidence-backed and auditable.

### Phase 7: VBC/ACO And Risk Adjustment Expansion, 210-420 Days

Goal:

- Compete with VBC platforms and ACO enablement tools.

Deliverables:

- Attribution.
- Contract model.
- Provider/practice rosters.
- Quality/cost/risk scorecards.
- PMPM and utilization measures.
- HCC V28.
- Suspecting and recapture workflow.
- Provider attestation.
- Leakage/referral analytics.
- Intervention ROI.

Acceptance criteria:

- A VBC buyer can run monthly operating review from Medgnosis.
- VBC actions connect to standards-native clinical evidence.

### Phase 8: Prior Auth, SDOH, And Ecosystem Integrations, 270-540 Days

Goal:

- Expand into payer-provider workflows and broader care coordination.

Deliverables:

- CRD proof of concept.
- DTR documentation package.
- PAS integration plan.
- Medical necessity evidence packet.
- SDOH observation/referral model.
- Community-resource partner integration.
- Patient engagement/outreach integrations.
- Cloud reference architectures.

Acceptance criteria:

- Medgnosis can support one prior-auth workflow with evidence package generation.
- Medgnosis can integrate with engagement and SDOH networks instead of cloning them.

## Plan To Exceed All Competitor Classes

### Pillar 1: One Computable Clinical Knowledge Substrate

Competitors often separate:

- Quality measure logic.
- Care-gap logic.
- Alert logic.
- Pathway logic.
- Prior-auth logic.
- Risk model logic.

Medgnosis should unify these under one governed substrate:

- CQL/QDM/QI-Core where measures require it.
- FHIR Measure/Library/MeasureReport where digital quality requires it.
- DEQM for care gaps.
- CDS Hooks for workflow delivery.
- QRDA/QPP for reporting.
- PlanDefinition/ActivityDefinition for care pathways where appropriate.
- Model registry for predictive logic.
- Dossiers for transparency.

Exceed requirement:

- A buyer can inspect one clinical logic object and see all downstream uses:
  - Dashboard.
  - Care gap.
  - Worklist.
  - CDS card.
  - MeasureReport.
  - QRDA.
  - DEQM.
  - Prior-auth package.
  - Outcome evaluation.

### Pillar 2: Radical Transparency

Most incumbents hide logic, data provenance, and model behavior. Medgnosis should expose them safely.

Every measure should have:

- Measure steward.
- Program mapping.
- Reporting year.
- CQL.
- ELM.
- Value sets.
- VSAC version.
- Test deck.
- SQL baseline, if used.
- CQL reconciliation.
- Semantic drift dossier.
- MeasureReport sample.
- QRDA validation evidence.
- Promotion status.
- Owner and approval history.

Every predictive model should have:

- Intended use.
- Training data.
- Validation data.
- Outcome.
- Predictors.
- Performance.
- Calibration.
- Fairness.
- Drift.
- Missingness.
- Intervention policy.
- Silent-mode evidence.
- CDS activation status.
- Feedback outcomes.
- HTI-1 source attributes.
- TRIPOD+AI dossier.

Every AI answer should have:

- Source citations.
- Local evidence references.
- Confidence.
- Refusal logic.
- Prompt/model metadata.
- Human review state where needed.

### Pillar 3: Evidence-To-Action-To-Outcome Loop

The market usually stops at one point:

- PHM: identify gaps.
- CDSS: show recommendation.
- Quality: report measure.
- VBC: track performance.
- AI: summarize.

Medgnosis should close the loop:

1. Identify cohort or patient risk.
2. Explain clinical evidence.
3. Recommend action.
4. Deliver action in workflow.
5. Capture accept/override/outcome.
6. Update quality/risk/care-gap state.
7. Evaluate intervention impact.
8. Revise logic and governance.

### Pillar 4: Standards-Native Interoperability

Medgnosis should make "standards-native" tangible:

- SMART launch demo.
- CDS Hooks demo.
- DEQM bundle.
- FHIR MeasureReport.
- QRDA export.
- QPP JSON.
- Bulk Data import.
- QDM evidence.
- CQL shadow-to-authoritative promotion.
- VSAC drift.

This should be buyer-visible, not hidden in engineering docs.

### Pillar 5: Local Control With Enterprise Interoperability

Medgnosis can run as:

- Provider-owned system.
- Health-system controlled application.
- EHR-adjacent app.
- VBC operating layer.
- Quality reporting workbench.
- Clinical reasoning gateway.

It should not require the buyer to send all clinical data to a vendor network.

### Pillar 6: AI With Governance Before Scale

AI should be framed carefully:

- Do not lead with "AI can do everything."
- Lead with "AI is governed, cited, audited, and clinically bounded."
- Use AI to support:
  - Data mapping.
  - Summary drafting.
  - Care-gap explanation.
  - Measure dossier review.
  - Model monitoring explanation.
  - Worklist prioritization.
  - Clinical note assembly.

### Pillar 7: Quality Reporting As Workflow, Not Afterthought

Quality vendors often live downstream from care. Medgnosis can integrate quality into care:

- Care gap visible before encounter.
- CDS card during encounter.
- Order or documentation action.
- Measure evidence update.
- QRDA/DEQM readiness after action.

### Pillar 8: Alert Burden As A Differentiator

Competitors sell more alerts. Medgnosis should sell measured alert governance:

- Override rates.
- Acceptance rates.
- Action rates.
- Suppression rules.
- Provider burden.
- Outcome impact.
- Site-level variation.

This directly addresses one of the most painful CDSS adoption problems.

## Marketing Strategy

### Primary Positioning

> Medgnosis is the transparent, standards-native clinical intelligence platform for population health, quality, value-based care, and workflow-embedded decision support.

### Short Version

> Care gaps, quality measures, and clinical decision support from one governed standards layer.

### Category Narrative

Healthcare organizations do not need another dashboard that says patients are overdue. They need a system that can:

- Know which patients need action.
- Explain why.
- Deliver the recommendation in clinical workflow.
- Capture what the care team did.
- Update quality and risk status.
- Produce defensible reporting artifacts.
- Measure whether outcomes improved.

Medgnosis is built for that loop.

### Buyer Segment Messaging

#### Health Systems

Message:

> Turn population health, quality, and clinical decision support into one learning-health-system workflow.

Pain:

- EHR gaps are too closed.
- Quality reporting is disconnected from care.
- CDS creates alert fatigue.
- VBC dashboards do not change behavior.

Proof:

- SMART launch.
- CDS Hooks feedback.
- Patient 360.
- Care gaps.
- Measure governance.
- QRDA/DEQM/MeasureReport.

#### ACOs And Provider Groups

Message:

> A standards-native operating layer for quality, risk, and care-gap performance.

Pain:

- VBC contracts require actionable data.
- Gaps are scattered across payers and EHRs.
- Practices need prioritized worklists.
- Risk adjustment and quality documentation need audit trails.

Proof:

- Care lists.
- Population finder.
- HCC/coding.
- Close the loop.
- Attribution roadmap.
- Intervention tracking.

#### Quality Leaders

Message:

> Make measure logic visible, testable, and governable.

Pain:

- eCQM logic differs from local operational logic.
- Reporting is a scramble.
- Measure updates are hard to trace.
- Manual abstraction lacks audit clarity.

Proof:

- Measure dossiers.
- CQL/QDM shadow governance.
- Semantic drift.
- QRDA/QPP.
- DEQM.
- VSAC.

#### Clinical Informatics And CMIOs

Message:

> Deliver CDS with standards rails, feedback loops, and alert-burden governance.

Pain:

- Alerts are noisy.
- Guidelines are hard-coded or opaque.
- EHR logic is hard to inspect.
- Predictive models are hard to trust.

Proof:

- CDS Hooks.
- SMART launch.
- Feedback.
- Override analytics.
- Model registry.
- DSI labels.

#### Payers

Message:

> Exchange prospective gaps and close evidence loops with provider workflow.

Pain:

- Gaps do not reach the clinician at the right time.
- Documentation is incomplete.
- Prior authorization is burdensome.
- Quality and risk evidence is fragmented.

Proof:

- DEQM.
- FHIR.
- Bulk Data.
- Care-gap worklists.
- CRD/DTR roadmap.

#### Digital Health And Data Platform Partners

Message:

> Add a standards-native clinical intelligence app layer to your healthcare data platform.

Pain:

- Data clouds lack clinical measure execution.
- FHIR platforms lack operational PHM/CDSS UX.
- Analytics teams need clinical workflow delivery.

Proof:

- APIs.
- FHIR.
- SMART.
- CDS Hooks.
- CQL/QDM.
- MeasureReport.

## Website And Collateral Plan

### Navigation

- Platform
  - Data Foundation
  - Patient 360
  - Population Health
  - Quality And dQM
  - Clinical Decision Support
  - AI Governance
  - Standards Gateway
- Solutions
  - Health Systems
  - ACOs And Provider Groups
  - Quality Leaders
  - Clinical Informatics
  - Payers
  - Digital Health Partners
- Compare
  - Medgnosis vs Epic Healthy Planet
  - Medgnosis vs Arcadia / Innovaccer / Health Catalyst
  - Medgnosis vs WellStack
  - Medgnosis vs Medisolv / Quality Vendors
  - Medgnosis vs UpToDate / CDSS Content Vendors
  - Medgnosis vs Zynx / AgileMD
  - Medgnosis vs Healthcare Data Clouds
- Resources
  - Documentation
  - Standards Conformance
  - Validation Reports
  - White Papers
  - Case Studies
  - API Reference

### Pages To Build First

1. Standards-Native Clinical Intelligence.
2. Population Health With Computable Clinical Logic.
3. Quality And Digital Measures.
4. CDS Hooks And SMART Workflow.
5. Measure Dossiers And Semantic Drift.
6. AI Governance And Model Dossiers.
7. Medgnosis vs Epic Healthy Planet.
8. Medgnosis vs Arcadia, Innovaccer, Health Catalyst, and WellStack.
9. Medgnosis vs Quality Reporting Vendors.
10. Medgnosis vs CDSS Content Vendors.

### White Papers

1. "Why Care Gap Dashboards Are Not Enough."
2. "Author Once: CQL, DEQM, QRDA, MeasureReport, And CDS From One Clinical Logic Layer."
3. "Semantic Drift In Quality Measurement: Why Local Gap Logic Often Fails eCQM Equivalence."
4. "Clinical Decision Support After Alert Fatigue: Feedback, Override Analytics, And Governance."
5. "Transparent Predictive CDS: HTI-1, TRIPOD+AI, And Silent-Mode Validation."
6. "From EHR Launch To Outcome Measurement: A Standards-Native Learning Health System."
7. "Population Health Versus Clinical Intelligence: What Health Systems Actually Need."
8. "FHIR Bulk Data To Care Gap Action: A Practical Implementation Guide."

### Validation Assets

- SMART launch validation package.
- CDS Hooks conformance package.
- DEQM fixture validation report.
- QRDA validation report.
- QPP JSON validation report.
- FHIR fixture validation report.
- CMS122 semantic drift report.
- Measure dossier sample.
- Model dossier sample.
- Alert-burden dashboard sample.
- EHR integration readiness report.

### Demo Scripts

#### Demo 1: EHR-Launched Care Gap

Flow:

1. Launch from EHR patient context.
2. Land in Medgnosis patient workspace.
3. Show care gap.
4. Open evidence panel.
5. Show source FHIR/QDM/measure logic.
6. Trigger CDS Hooks card.
7. Accept or override.
8. Show feedback in burden dashboard.
9. Show updated measure evidence.

Punchline:

> Medgnosis does not just show gaps. It delivers standards-based recommendations and measures what happened.

#### Demo 2: Quality Measure Governance

Flow:

1. Open Quality Hub.
2. Select CMS122.
3. Show SQL baseline.
4. Show CQL/QDM shadow result.
5. Show semantic drift.
6. Open dossier.
7. Show value sets, CQL, ELM, MeasureReport, QRDA status.
8. Explain why promotion is held.

Punchline:

> Medgnosis makes measure truth visible before reporting risk becomes operational risk.

#### Demo 3: Population Health Workday

Flow:

1. Open Population Hub.
2. Filter diabetes registry.
3. Prioritize by care gap, risk, upcoming appointment, and outreach status.
4. Assign care coordinator tasks.
5. Document intervention.
6. Track closure.
7. Show outcome/effect dashboard.

Punchline:

> Medgnosis turns population analytics into accountable clinical action.

#### Demo 4: Predictive CDS Governance

Flow:

1. Open AI Governance.
2. Review readmission model in silent mode.
3. Show calibration and subgroup performance.
4. Show HTI-1 source attributes.
5. Approve for pilot.
6. Deliver CDS Hooks card.
7. Capture feedback.
8. Monitor drift and alert burden.

Punchline:

> Medgnosis deploys predictive CDS only after governance, validation, and feedback are in place.

## Sales Plays

### Play 1: EHR-Adjacent Population Health Modernization

Trigger:

- Health system has EHR population tools but needs cross-EHR, standards-native, or transparent quality/CDS governance.

Offer:

- EHR integration readiness assessment.
- SMART launch pilot.
- Care-gap workflow pilot.
- CDS Hooks feedback pilot.

Proof:

- Sandbox evidence.
- Patient 360 demo.
- CDS feedback dashboard.

### Play 2: Quality Governance And dQM Readiness

Trigger:

- Organization is preparing for digital quality measurement, QRDA, DEQM, or FHIR MeasureReport.

Offer:

- Measure dossier package.
- CQL/QDM shadow evaluation.
- Semantic drift assessment.
- QRDA/QPP validation package.

Proof:

- CMS122 drift dossier.
- Validation CI report.
- Measure authority dashboard.

### Play 3: Care Gap Closure With Outcome Measurement

Trigger:

- Organization has care-gap dashboards but cannot show intervention impact.

Offer:

- Care-gap close-the-loop sprint.
- Worklists and assignment.
- Outcome evaluation.

Proof:

- Intervention status.
- Measure movement.
- Outcome analysis.

### Play 4: Predictive CDS With Transparency

Trigger:

- Organization is skeptical of black-box AI but wants predictive risk.

Offer:

- Model registry and silent-mode validation.
- First model pilot.
- CDS Hooks feedback loop.

Proof:

- TRIPOD+AI dossier.
- HTI-1 attributes.
- Calibration and fairness.
- Alert-burden dashboard.

### Play 5: Standards Gateway For Digital Health Partners

Trigger:

- Vendor or health system has data but not clinical reasoning or workflow CDS.

Offer:

- FHIR/SMART/CDS Hooks/DEQM integration layer.
- Measure evaluation.
- Patient 360/care-gap app surface.

Proof:

- API docs.
- Standards fixtures.
- Validation reports.

## Packaging Plan

### Medgnosis Community / Core

Position:

- Standards-native population health and CDSS foundation.

Includes:

- Patient workspace.
- Dashboard.
- Measures.
- Bundles.
- Care gaps.
- Cohorts.
- Basic FHIR.
- Basic CDS Hooks.
- Core admin.

### Medgnosis Enterprise

Position:

- Production-grade clinical intelligence platform for health systems and VBC organizations.

Includes:

- Enterprise auth.
- EHR tenant management.
- Bulk Data.
- QDM/CQL governance.
- QRDA/QPP/DEQM validation.
- AI/model governance.
- Audit hardening.
- Advanced admin and operations.
- Support.

### Medgnosis Quality Gateway

Position:

- Digital quality and measure governance package.

Includes:

- Measure library.
- Measure dossiers.
- CQL/QDM shadow/promotion.
- QRDA/QPP.
- DEQM.
- MeasureReport.
- Semantic drift.
- Validation reports.

### Medgnosis Clinical Workflow Gateway

Position:

- SMART/CDS Hooks workflow-embedded recommendations.

Includes:

- SMART launch.
- CDS Hooks.
- Feedback.
- Alert-burden analytics.
- Pathways.
- Care gap at point of care.

### Medgnosis VBC Accelerator

Position:

- Care-gap, risk, and quality operating layer for ACOs/provider groups.

Includes:

- Attribution.
- Quality/care gaps.
- HCC/risk.
- Provider scorecards.
- Intervention tracking.
- Claims/cost roadmap.

### Medgnosis AI Governance

Position:

- Transparent predictive CDS and governed AI workflow.

Includes:

- Model registry.
- Silent-mode validation.
- TRIPOD+AI dossiers.
- HTI-1 DSI source attributes.
- AI citations/refusal/audit.
- CDS delivery.

## Partnership Strategy

### EHR Partners

Targets:

- Epic app ecosystem.
- Oracle/Cerner app ecosystem.
- SMART Health IT.
- HAPI/generic FHIR deployments.

Deliverables:

- App registration.
- Launch demo.
- Bulk Data demo.
- CDS Hooks demo.
- Vendor-specific runbooks.

### Quality And Standards Partners

Targets:

- eCQI community.
- HL7 Da Vinci community.
- NCQA/HEDIS ecosystem.
- Digital quality validators.
- Clinical reasoning tool maintainers.

Deliverables:

- Validation reports.
- Public implementation notes.
- Standards conformance pages.

### PHM/VBC Services Partners

Targets:

- ACO consultants.
- Health-system improvement groups.
- Risk-adjustment consultants.
- Quality abstraction partners.

Deliverables:

- Implementation playbooks.
- Data readiness assessments.
- First-pilot packages.

### Data And Interoperability Partners

Targets:

- Redox.
- Health Gorilla.
- 1upHealth.
- Smile.
- InterSystems.
- Cloud data platforms.

Deliverables:

- Connectors.
- Reference architectures.
- Integration examples.

### Patient Engagement And SDOH Partners

Targets:

- SDOH referral networks.
- SMS/portal/outreach vendors.
- Care management services.

Deliverables:

- Referral and outreach integrations.
- Intervention outcome tracking.

## Risks And Mitigations

| Risk                                              | Competitor pressure                              | Impact | Mitigation                                                                        |
| ------------------------------------------------- | ------------------------------------------------ | ------ | --------------------------------------------------------------------------------- |
| EHR-native vendors block workflow adoption        | Epic, Oracle                                     | High   | SMART/CDS Hooks proof, app registration, vendor-neutral value, standards evidence |
| Medgnosis overclaims quality reporting maturity   | Medisolv, Inovalon, Cotiviti                     | High   | Truth matrix, validation CI, measure authority labels                             |
| AI claims outrun governance                       | Predictive CDS vendors, OpenEvidence-style tools | High   | Model registry, HTI-1, TRIPOD+AI, silent mode before activation                   |
| PHM vendors look more polished                    | Arcadia, Innovaccer, WellStack                   | Medium | Packaging, decision hubs, Patient 360, services playbooks                         |
| Lack of claims/cost data weakens VBC story        | VBC platforms                                    | Medium | Claims roadmap, partner ingest, start with quality/care-gap wedge                 |
| CDSS content vendors dominate clinician mindshare | UpToDate, DynaMed, ClinicalKey AI                | Medium | Position as local evidence and computable logic, not content library              |
| Standards work becomes invisible to buyers        | All dashboard vendors                            | Medium | Surface Standards Gateway, validation reports, demos                              |
| Alert fatigue undermines CDS adoption             | EHR/CDSS vendors                                 | High   | Feedback, suppression, alert burden dashboard, governance                         |
| Prior-auth scope creeps                           | UM vendors                                       | Medium | Start with one CRD/DTR workflow and partner for payer rails                       |
| Services gap slows enterprise adoption            | PHM/VBC vendors                                  | High   | Fixed-scope accelerators, implementation templates, partner network               |

## Success Metrics

### Product Metrics

- Number of EHR sandbox integrations with evidence packages.
- Percent of FHIR fixtures passing validation.
- Number of CDS Hooks services with feedback coverage.
- Override/acceptance/action rates by CDS service.
- Number of measures with complete dossiers.
- Number of measures with validated QRDA/QPP/MeasureReport outputs.
- Number of measures in SQL-only, CQL-shadow, and CQL-authoritative states.
- Number of semantic drift dossiers reviewed.
- Number of DEQM Gaps-in-Care bundles validated.
- Number of care gaps assigned, acted upon, and closed.
- Median time from EHR ingest to patient workspace availability.
- Median time from Bulk import completion to QDM replay.
- Number of models in silent mode, approved pilot, active, retired.
- Calibration/fairness/drift checks current by model.

### Commercial Metrics

- Qualified opportunities by segment:
  - Health systems.
  - ACO/provider groups.
  - Quality leaders.
  - Clinical informatics.
  - Payers.
  - Digital health partners.
- Pilot conversion rate.
- EHR integration pilot starts.
- Quality Gateway deals.
- CDS Workflow Gateway deals.
- VBC Accelerator engagements.
- AI Governance pilots.
- Services attach rate.
- Partner-led opportunities.

### Credibility Metrics

- Public validation reports.
- Standards community references.
- Sandbox proof artifacts.
- Customer case studies.
- Peer-reviewed or conference abstracts.
- Security/audit documentation completion.
- Dossier examples.
- Benchmark demos.

## Recommended 12-Month Roadmap

### 0-3 Months

- Finalize generalized market positioning.
- Publish competitor battlecards.
- Build truth-based capability matrix.
- Create demo route for EHR-launched care gap.
- Package standards validation reports.
- Expand Patient 360 design.
- Build Integration Studio v1.
- Formalize Quality Gateway package.
- Add measure dossier sample.
- Add CDS feedback dashboard.

### 3-6 Months

- Complete Epic/Oracle sandbox evidence.
- Add QRDA/QPP validator CI.
- Add program-version measure catalog.
- Add care-management program model.
- Add worklists/assignments/outreach attempts.
- Add alert-burden dashboard.
- Add model registry v1.
- Add AI citation/refusal path.
- Publish first white papers.

### 6-9 Months

- Add HEDIS/Stars mapping plan and first implementation slice.
- Add HCC V28 and risk-adjustment workflow.
- Add first silent-mode predictive model.
- Add CDS Hooks predictive pilot.
- Add chronic disease templates.
- Add VBC scorecards v1.
- Add intervention outcome evaluation.

### 9-12 Months

- Add claims/cost ingestion v1.
- Add attribution model.
- Add prior-auth CRD/DTR proof of concept.
- Add SDOH/referral integration path.
- Add cloud deployment reference architectures.
- Publish case study or validation paper.
- Expand services packages and partner network.

## Final Strategic Narrative

Medgnosis should lead with:

> Medgnosis is the transparent, standards-native clinical intelligence platform that connects population health, quality measurement, and clinical decision support in one governed workflow.

The competitive story:

- Against EHR-native population health, Medgnosis is vendor-neutral and more transparent.
- Against standalone PHM platforms, Medgnosis has deeper standards-native clinical execution.
- Against quality vendors, Medgnosis connects measure reporting to care-gap action and workflow CDS.
- Against CDSS content vendors, Medgnosis generates local, patient-specific and population-specific evidence.
- Against pathway/order-set vendors, Medgnosis measures recommendation adoption and outcomes.
- Against predictive CDS vendors, Medgnosis leads with model governance, not black-box alerts.
- Against standards infrastructure vendors, Medgnosis is a complete clinical application, not just plumbing.
- Against data clouds, Medgnosis is the clinical intelligence layer that turns data into action.

The north star:

> Make Medgnosis the platform healthcare organizations trust when care gaps, quality measures, and clinical recommendations must be explainable, executable, interoperable, and measurable.

## Source Appendix

### Local Medgnosis Sources

- [README.md](../../../README.md)
- [Current-state index](../current-state.md)
- [Application completion plan](2026-06-18-medgnosis-application-completion-plan.md)
- [EHR integration current-state devlog](../devlogs/2026-06-17-ehr-integration-current-state-devlog.md)
- [FHIR/QDM bridge completion devlog](../devlogs/2026-06-18-fhir-qdm-dimensional-bridge-completion.md)
- [CDSS roadmap](../../CDSS-ROADMAP-2026.md)
- [CDSS research compendium](../../CDSS-RESEARCH-COMPENDIUM-2026.md)
- [External clinical integrations directive](../../EXTERNAL-CLINICAL-INTEGRATIONS-DIRECTIVE.md)

### Population Health And VBC Platforms

- [Epic Healthy Planet](https://www.epic.com/software/population-health/)
- [Epic Cosmos](https://www.epic.com/software/cosmos/)
- [Oracle Health Population Health](https://www.oracle.com/health/population-health/)
- [Oracle Health Quality Management](https://docs.oracle.com/en/industries/health/health-quality-management/hqmrg/oracle-health-population-intelligence-introduction.html)
- [Arcadia Population Health](https://arcadia.io/population-health)
- [Innovaccer Population Health](https://innovaccer.com/solutions/population-health)
- [Health Catalyst](https://www.healthcatalyst.com/)
- [WellStack Platform](https://www.wellstack.ai/platform/)
- [WellStack Navigate](https://wellstack.ai/navigate/)
- [WellStack Decision Hubs](https://www.wellstack.ai/decision-hubs/)
- [Azara Healthcare](https://azarahealthcare.com/)
- [Lightbeam Health Solutions](https://www.lightbeamhealth.com/)
- [Evolent](https://www.evolent.com/)
- [Lumeris](https://www.lumeris.com/)
- [Aledade](https://aledade.com/)
- [Signify Health](https://www.signifyhealth.com/)

### Quality, HEDIS, Stars, Risk Adjustment, And Reporting

- [Medisolv](https://www.medisolv.com/)
- [Inovalon](https://www.inovalon.com/)
- [Cotiviti](https://www.cotiviti.com/)
- [Cedar Gate Technologies](https://www.cedargate.com/)
- [NCQA HEDIS](https://www.ncqa.org/hedis/)
- [NCQA HEDIS Measures](https://www.ncqa.org/hedis/measures/)
- [CMS Part C and D Performance Data](https://www.cms.gov/medicare/health-drug-plans/part-c-d-performance-data)

### Clinical Decision Support Content

- [UpToDate](https://www.wolterskluwer.com/en/solutions/uptodate)
- [Elsevier ClinicalKey AI](https://www.elsevier.com/products/clinicalkey/clinicalkey-ai)
- [DynaMed Decisions](https://about.ebsco.com/clinical-decisions/dynamed-solutions/dynamed-decisions)
- [BMJ Best Practice](https://bestpractice.bmj.com/)
- [OpenEvidence](https://www.openevidence.com/)

### Clinical Pathways, Order Sets, Predictive CDS, And AI Workflow

- [Zynx Health](https://www.zynxhealth.com/)
- [AgileMD](https://www.agilemd.com/)
- [AgileMD eCART FDA clearance announcement](https://www.businesswire.com/news/home/20240625599976/en/AgileMD-receives-FDA-clearance-for-eCART-to-predict-in-hospital-clinical-deterioration-across-medical-conditions)
- [Spacelabs Rothman Index predictive analytics](https://spacelabshealthcare.com/products/saas/predictive-analytics/)
- [Pieces/Smarter Technologies](https://www.smartertech.com/)
- [Epic predictive model discussion via EpicShare](https://www.epicshare.org/share-and-learn/effectively-incorporating-predictive-models)

### Standards, Digital Quality, And Regulatory Context

- [CDS Hooks](https://cds-hooks.hl7.org/)
- [SMART App Launch](https://hl7.org/fhir/smart-app-launch/)
- [Da Vinci DEQM](https://ecqi.healthit.gov/tool/deqm-ig)
- [CMS Digital Quality Measures](https://ecqi.healthit.gov/dqm/about-dqms)
- [CMS Interoperability and Prior Authorization Final Rule CMS-0057-F](https://www.cms.gov/initiatives/burden-reduction/overview/interoperability/policies-regulations/cms-interoperability-prior-authorization-final-rule-cms-0057-f)
- [ONC clinical decision support overview](https://healthit.gov/clinical-quality-and-safety/clinical-decision-support/)
- [ONC HTI-1 DSI fact sheet](https://healthit.gov/wp-content/uploads/2023/12/HTI-1_DSI_fact-sheet_508.pdf)
- [TRIPOD+AI statement](https://www.tripod-statement.org/)

### Interoperability And Healthcare Data Platforms

- [Smile Digital Health](https://www.smiledigitalhealth.com/)
- [InterSystems IRIS for Health](https://www.intersystems.com/products/intersystems-iris-for-health/)
- [Redox](https://www.redoxengine.com/)
- [1upHealth](https://1up.health/)
- [Health Gorilla](https://www.healthgorilla.com/)
- [AWS HealthLake](https://aws.amazon.com/healthlake/)
- [Google Cloud Healthcare Data Engine](https://cloud.google.com/solutions/healthcare-data-engine)
- [Microsoft Cloud for Healthcare](https://www.microsoft.com/en-us/industry/health/microsoft-cloud-for-healthcare)
- [Snowflake Healthcare And Life Sciences](https://www.snowflake.com/en/solutions/industries/healthcare-and-life-sciences/)
- [Databricks Healthcare And Life Sciences](https://www.databricks.com/solutions/industries/healthcare-and-life-sciences)
