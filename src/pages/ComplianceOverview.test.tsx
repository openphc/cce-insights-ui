import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ComplianceOverview from './ComplianceOverview';

// The Rwanda outpatient protocol: a visit group with a consultation group inside it, and lab results
// under lab order. Registration sits outside every group. Patient counts are UAT's. Each step in a group is counted per time it
// was expected (its step instances) as well as per patient. A step is mandatory unless the fixture
// says otherwise; an optional step ('could', or no requiredBehavior) has no rate, only how often it
// was recorded.
const metric = (
  actionId: string, patients: number, done: number, times?: number, timesDone?: number,
  behavior: 'must' | 'could' | 'none' = 'must',
) => ({
  actionId, totalInstances: patients, completedCount: done, completionRate: done / patients,
  timelinessDistribution: { completedOnTime: done, completedLate: 0 },
  overdueCount: 0, missedCount: 0, notStartedCount: patients - done, slaUnjudgedCount: 0,
  avgDaysToComplete: 0, medianDaysToComplete: 0,
  stepInstanceCount: times, completedStepInstanceCount: timesDone,
  requiredBehavior: behavior === 'none' ? undefined : behavior,
});

vi.mock('../hooks/useProtocols', () => ({
  useStepAnalytics: () => ({
    data: {
      protocolDefinitionId: 'p1', protocolCanonical: 'http://x/PD/op|2.0.0',
      steps: [
        metric('registration', 50, 50, 50, 50),
        metric('visit-encounter', 97, 97, 140, 140),
        metric('vitals-recording', 105, 21, 150, 30),
        metric('consultation', 83, 73, 120, 100),
        metric('chief-complaints', 43, 43, 60, 60, 'could'),
        metric('history-assessment', 9, 9, 12, 12),
        metric('lab-order', 31, 31, 40, 40),
        metric('lab-results', 20, 12, 25, 14),
        metric('diagnosis', 82, 27, 118, 38),
        metric('treatment', 23, 23, 30, 30, 'none'),
        metric('referral', 15, 15, 18, 18, 'could'),
        metric('follow-up-note', 1, 1, 1, 1, 'could'),
      ],
      groups: [
        { groupActionId: 'outpatient-visit', title: 'Outpatient Visit', patientCount: 105, instanceCount: 150, completedInstanceCount: 60, completionRate: 0.4 },
        { groupActionId: 'clinical-consultation', title: 'Clinical Consultation', patientCount: 83, instanceCount: 120, completedInstanceCount: 90, completionRate: 0.75 },
      ],
    },
    isLoading: false, error: null,
  }),
  useActionOrder: () => ({
    data: [
      { actionId: 'registration', parentActionId: null, type: null, title: 'Registration' },
      { actionId: 'outpatient-visit', parentActionId: null, type: null, title: 'Outpatient Visit', group: true },
      { actionId: 'visit-encounter', parentActionId: 'outpatient-visit', type: null, title: 'Patient Visit' },
      { actionId: 'vitals-recording', parentActionId: 'outpatient-visit', type: null, title: 'Vitals Recording' },
      { actionId: 'clinical-consultation', parentActionId: 'outpatient-visit', type: null, title: 'Clinical Consultation', group: true },
      { actionId: 'consultation', parentActionId: 'clinical-consultation', type: null, title: 'Clinical Consultation' },
      { actionId: 'chief-complaints', parentActionId: 'clinical-consultation', type: null, title: 'Chief Complaints' },
      { actionId: 'history-assessment', parentActionId: 'clinical-consultation', type: null, title: 'History of Present Illness' },
      { actionId: 'lab-order', parentActionId: 'clinical-consultation', type: null, title: 'Laboratory Order' },
      { actionId: 'lab-results', parentActionId: 'lab-order', type: null, title: 'Laboratory Results' },
      { actionId: 'diagnosis', parentActionId: 'clinical-consultation', type: null, title: 'Clinical Diagnosis' },
      { actionId: 'treatment', parentActionId: 'clinical-consultation', type: null, title: 'Treatment Prescription' },
      { actionId: 'referral', parentActionId: 'clinical-consultation', type: null, title: 'Referral' },
      { actionId: 'follow-up-note', parentActionId: null, type: null, title: 'Follow-up Note' },
    ],
    isLoading: false, error: null,
  }),
}));
vi.mock('../hooks/useComplianceSummary', () => ({
  useProtocolComplianceSummary: () => ({
    data: {
      protocolDefinitionId: 'p1', protocolCanonical: 'http://x/PD/op|2.0.0', totalEnrollments: 105,
      compliantPatients: 2, complianceRate: 0.019,
      statusBreakdown: { active: 105, completed: 0, withdrawn: 0, expired: 0 },
      stepMetrics: { totalSteps: 975, completed: 713, notStarted: 262, slaMet: 168, overdue: 11, missed: 281,
        slaUnjudged: 515, completedOnTime: 168, completedLate: 48, optionalRecorded: 68 },
      deviationCount: 0, deviationBreakdown: { overdue: 0, missed: 0, orderViolation: 0 },
    },
    isLoading: false, error: null,
  }),
}));
vi.mock('../hooks/useLookups', () => ({
  useProtocols: () => ({ data: [{ id: 'p1', title: 'Facility service journey', url: 'http://x/PD/op', version: '2.0.0' }] }),
}));

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/compliance?protocol=p1']}>
      <ComplianceOverview />
    </MemoryRouter>,
  );
}

describe('ComplianceOverview — Service Workflow Compliance with step groups', () => {
  it('nests the consultation group inside the visit group, and lab results under lab order', () => {
    renderPage();
    const visit = screen.getByTestId('workflow-outpatient-visit');
    const consultation = within(visit).getByTestId('workflow-clinical-consultation');
    const labOrder = within(consultation).getByTestId('workflow-lab-order');
    expect(within(labOrder).getByTestId('workflow-lab-results')).toBeInTheDocument();
    // Every step of the consultation group, in protocol order, inside it.
    expect(consultation).toHaveTextContent('Steps (7)');
    const steps = within(consultation).getAllByTestId(/^workflow-/)
      .filter((el) => el.parentElement?.closest('[data-testid^="workflow-"]') === consultation)
      .map((el) => el.dataset.testid?.replace('workflow-', ''));
    expect(steps).toEqual(['consultation', 'chief-complaints', 'history-assessment', 'lab-order', 'diagnosis',
      'treatment', 'referral']);
    expect(within(consultation).getByTestId('workflow-diagnosis')).toHaveTextContent('38/118 times · 27/82 patients');
    // Not a second top-level card beside the visit.
    expect(screen.getAllByTestId(/^workflow-/).filter((el) => el.parentElement?.closest('[data-testid^="workflow-"]') === null)
      .map((el) => el.dataset.testid)).toEqual(['workflow-registration', 'workflow-outpatient-visit', 'workflow-follow-up-note']);
  });

  it('counts a step in a group per time it was expected, with its patients alongside', () => {
    renderPage();
    const vitals = screen.getByTestId('workflow-vitals-recording');
    expect(vitals).toHaveTextContent('20%');
    expect(vitals).toHaveTextContent('30/150 times · 21/105 patients');
  });

  it('counts a step outside every group per patient', () => {
    renderPage();
    expect(screen.getByTestId('workflow-registration')).toHaveTextContent('50 of 50 patients completed');
  });

  it("shows a group's own figures: how often it opened, for how many patients, and how often it was completed", () => {
    renderPage();
    const visit = screen.getByTestId('workflow-outpatient-visit');
    expect(visit).toHaveTextContent('150 opened for 105 patients · 40% completed (60/150)');
    expect(visit).toHaveTextContent('Steps (3)');
  });

  it('shows an optional step without a rate or bar: how often it was recorded, and for how many patients', () => {
    renderPage();
    const complaints = screen.getByTestId('workflow-chief-complaints');
    expect(complaints).toHaveTextContent('Optional');
    expect(complaints).toHaveTextContent('Recorded 60 times · 43 patients');
    expect(complaints).not.toHaveTextContent('%');
    expect(complaints.querySelector('[style*="width"]')).toBeNull();
  });

  it('treats a step with no requiredBehavior as optional', () => {
    renderPage();
    const treatment = screen.getByTestId('workflow-treatment');
    expect(treatment).toHaveTextContent('Optional');
    expect(treatment).toHaveTextContent('Recorded 30 times · 23 patients');
  });

  it('shows a top-level optional step as recorded, in the singular for one', () => {
    renderPage();
    const note = screen.getByTestId('workflow-follow-up-note');
    expect(note).toHaveTextContent('Optional');
    expect(note).toHaveTextContent('Recorded 1 time · 1 patient');
    expect(note).not.toHaveTextContent('%');
    expect(note).not.toHaveTextContent('missing');
  });

  it('counts mandatory steps in Transactions, with the optional steps recorded under Total Steps', () => {
    renderPage();
    expect(screen.getByText('Transactions · mandatory steps')).toBeInTheDocument();
    const total = screen.getByText('Total Steps').closest('div.rounded-lg') as HTMLElement;
    expect(total).toHaveTextContent('+ 68 optional steps recorded');
    const completed = screen.getByText('Completed').closest('div.rounded-lg') as HTMLElement;
    expect(completed).not.toHaveTextContent('optional');
  });
});
