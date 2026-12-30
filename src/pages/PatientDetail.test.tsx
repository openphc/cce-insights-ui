import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { JourneyStep, PatientDeviation } from '../api/types';
import PatientDetail from './PatientDetail';

// A visit is a step group: a set of steps that belong together. This patient had two visits. The
// first is done, and the second has one of its two steps done.
const journey: JourneyStep[] = [
  { actionId: 'registration', stepName: 'Registration', status: 'COMPLETED', stepStatus: 'COMPLETED', completionCount: 1, depth: 0 },
  {
    actionId: 'visit', stepName: 'Visit', status: 'COMPLETED', stepStatus: 'COMPLETED', completionCount: 1, depth: 0,
    group: true,
    groupInstances: [
      { groupInstanceId: 'g0', cycleIndex: 0, status: 'COMPLETED', openedAt: '2026-11-02T09:00:00Z', completedSteps: 2, totalSteps: 2 },
      { groupInstanceId: 'g1', cycleIndex: 1, status: 'NOT_STARTED', openedAt: '2026-11-03T09:00:00Z', completedSteps: 1, totalSteps: 2 },
    ],
  },
  {
    actionId: 'history', parentActionId: 'visit', stepName: 'History', status: 'COMPLETED', stepStatus: 'COMPLETED',
    completionCount: 2, depth: 1,
    instances: [
      { stepInstanceId: 'h0', groupInstanceId: 'g0', status: 'COMPLETED', stepStatus: 'COMPLETED', practitioner: 'Dr. First' },
      { stepInstanceId: 'h1', groupInstanceId: 'g1', status: 'COMPLETED', stepStatus: 'COMPLETED', practitioner: 'Dr. Second' },
    ],
  },
  {
    actionId: 'bp', parentActionId: 'visit', stepName: 'Blood Pressure', status: 'COMPLETED', stepStatus: 'COMPLETED',
    completionCount: 1, depth: 1,
    instances: [
      { stepInstanceId: 'b0', groupInstanceId: 'g0', status: 'COMPLETED', stepStatus: 'COMPLETED', slaStatus: 'MET' },
      { stepInstanceId: 'b1', groupInstanceId: 'g1', status: 'NOT_STARTED', stepStatus: 'NOT_STARTED' },
    ],
  },
  // Two lab orders, in no visit. The row shows the first, as the API picks it.
  {
    actionId: 'lab-order', stepName: 'Lab Order', status: 'COMPLETED', stepStatus: 'COMPLETED', completionCount: 2, depth: 0,
    effectiveDateTime: '2026-11-02T10:00:00Z', practitioner: 'Dr. Early',
    instances: [
      { stepInstanceId: 'o1', groupInstanceId: null, status: 'COMPLETED', stepStatus: 'COMPLETED', slaStatus: 'MET',
        effectiveDateTime: '2026-11-02T10:00:00Z', practitioner: 'Dr. Early' },
      { stepInstanceId: 'o2', groupInstanceId: null, status: 'COMPLETED', stepStatus: 'COMPLETED', slaStatus: 'OVERDUE',
        effectiveDateTime: '2026-11-04T10:00:00Z', practitioner: 'Dr. Late', description: 'Completed out of expected protocol order' },
    ],
  },
  // Seven vitals checks, one a day: more than the panel shows at first.
  {
    actionId: 'vitals', stepName: 'Vitals', status: 'COMPLETED', stepStatus: 'COMPLETED', completionCount: 7, depth: 0,
    instances: Array.from({ length: 7 }, (_, d) => ({
      stepInstanceId: `v${d}`, groupInstanceId: null, status: 'COMPLETED' as const, stepStatus: 'COMPLETED' as const,
      effectiveDateTime: `2026-11-0${d + 1}T08:00:00Z`, practitioner: 'Nurse Daily',
    })),
  },
];

const none = { data: undefined, isLoading: false, error: null };
const deviations: PatientDeviation[] = [];

vi.mock('../hooks/usePatients', () => ({
  usePatientTimeline: () => ({
    data: {
      patientId: 'P-1',
      protocols: [{
        protocolInstanceId: 'pi-1',
        protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
        status: 'ACTIVE',
        complianceRate: 80,
        journey,
        timeline: [],
      }],
    },
    isLoading: false,
    error: null,
  }),
  // Step records, as the patient list counts them: registration, history twice and bp once are
  // done out of 5 (bp in the second visit is still awaited).
  usePatientProtocolTracking: () => ({
    data: [{ protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0', enrolledAt: '2026-11-02T09:00:00Z',
      status: 'ACTIVE', complianceRate: 80, stepsCompleted: 4, totalSteps: 5 }],
    isLoading: false, error: null,
  }),
  usePatientProtocolTrackingDetail: () => none,
  usePatientDeviations: () => ({ data: deviations, isLoading: false, error: null }),
  usePatientIntelligenceDeliveries: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('../hooks/useProtocols', () => ({ useActionOrder: () => none }));
vi.mock('../hooks/useLookups', () => ({ useFacilityLookup: () => none }));

function renderPage() {
  // jsdom has no matchMedia. The page reads it to pick its desktop layout.
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  // Nor ResizeObserver. The page measures its sticky header with it.
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  render(
    <MemoryRouter initialEntries={['/patients/P-1']}>
      <Routes>
        <Route path="/patients/:id" element={<PatientDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PatientDetail — step groups in the Protocol Journey', () => {
  it('shows a group as a step group, with each of its visits and how many steps are done', () => {
    renderPage();
    const visitRow = screen.getByText('Visit').parentElement!.parentElement!;
    // Each is named by its number and the day it opened.
    expect(within(visitRow).getByText('#1 · Nov 2, 2026')).toBeInTheDocument();
    expect(within(visitRow).getByText('#2 · Nov 3, 2026')).toBeInTheDocument();
    expect(within(visitRow).getByText('· 2/2 steps')).toBeInTheDocument();
    expect(within(visitRow).getByText('· 1/2 steps')).toBeInTheDocument();
    // Its status is in the chip of the latest visit, which is open: the row has no status badge of its own.
    expect(within(visitRow).getByText('· In progress')).toBeInTheDocument();
    expect(within(visitRow).queryByText('In progress')).not.toBeInTheDocument();
  });

  it('starts with every group expanded, and a group has an arrow rather than a status dot', () => {
    renderPage();
    const arrow = screen.getByTitle('Hide its steps');
    expect(arrow).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('History')).toBeInTheDocument();
    expect(screen.getByText('Blood Pressure')).toBeInTheDocument();
    expect(screen.queryByLabelText('Its steps')).not.toBeInTheDocument();
  });

  it('hides a collapsed group\'s steps and shows a dot per step, and shows them again when expanded', () => {
    renderPage();
    fireEvent.click(screen.getByTitle('Hide its steps'));

    expect(screen.getByTitle('Show its steps')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('History')).not.toBeInTheDocument();
    expect(screen.queryByText('Blood Pressure')).not.toBeInTheDocument();
    const dots = screen.getByLabelText('Its steps');
    // Visit #2 is shown: history done, blood pressure still awaited.
    expect(within(dots).getByTitle('History: Completed')).toBeInTheDocument();
    expect(within(dots).getByTitle(/^Blood Pressure: /)).toBeInTheDocument();
    expect(screen.getByText('Show 2 steps')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Show 2 steps'));
    expect(screen.getByText('History')).toBeInTheDocument();
    expect(screen.queryByLabelText('Its steps')).not.toBeInTheDocument();
  });

  it('collapses and expands every group at once', () => {
    renderPage();
    fireEvent.click(screen.getByText('Collapse all'));
    expect(screen.queryByText('History')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Expand all'));
    expect(screen.getByText('History')).toBeInTheDocument();
  });

  it('shows the latest visit\'s steps first, and another visit\'s steps when its chip is picked', () => {
    renderPage();
    const chip = (label: string) => screen.getByText(new RegExp(`^${label} ·`)).closest('button')!;
    const bpRow = () => screen.getByText('Blood Pressure').parentElement!.parentElement!;

    // Visit #2: history done by Dr. Second, blood pressure still awaited.
    expect(chip('#2')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Practitioner: Dr. Second')).toBeInTheDocument();
    expect(within(bpRow()).getByText('Pending')).toBeInTheDocument();

    fireEvent.click(chip('#1'));

    expect(chip('#1')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('#2')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Practitioner: Dr. First')).toBeInTheDocument();
    expect(screen.queryByText('Practitioner: Dr. Second')).not.toBeInTheDocument();
    expect(within(bpRow()).getByText('Completed')).toBeInTheDocument();
    expect(within(bpRow()).getByText('ON TIME')).toBeInTheDocument();
  });

  it('shows the step records as the patient list does, and says the count covers all visits', () => {
    renderPage();
    // Step records (history done twice counts twice), as on the patient list, not the 3 distinct steps.
    expect(screen.getAllByText('4/5 steps').length).toBeGreaterThan(0);
    expect(screen.queryByText('3/3 steps')).not.toBeInTheDocument();
    expect(screen.getByText(/4\/5 steps\s*· all visits/)).toBeInTheDocument();
  });

  it('says which visit a deviation is in, and shows that visit when asked', () => {
    deviations.push({
      deviationId: 'd1', protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
      stepInstanceId: 'b0', actionId: 'bp', stepName: 'Blood Pressure', deviationType: 'OVERDUE',
      detectedAt: '2026-11-05T09:00:00Z', occurredAt: '2026-11-03T09:00:00Z', description: 'Blood Pressure was late',
      groupPath: [{ groupActionId: 'visit', groupName: 'Visit', groupInstanceId: 'g0', number: 1, openedAt: '2026-11-02T09:00:00Z' }],
    });
    renderPage();
    // The Deviations panel's card.
    const card = screen.getAllByText('Blood Pressure was late')[0].parentElement!;
    expect(within(card).getByText(/In Visit #1 \(Nov 2, 2026\)/)).toBeInTheDocument();
    // When it happened, not when CCE flagged it.
    expect(within(card).getByText('Occurred: Nov 3, 2026')).toBeInTheDocument();
    expect(within(card).queryByText(/Detected/)).not.toBeInTheDocument();

    // Visit #2 is shown; the deviation is in visit #1.
    fireEvent.click(within(card).getByText('· Show this visit'));

    expect(screen.getByText(/^#1 ·/).closest('button')).toHaveAttribute('aria-pressed', 'true');
    expect(within(card).getByText('· shown above')).toBeInTheDocument();
    deviations.length = 0;
  });
});

describe('PatientDetail — a step that received more than one event', () => {
  const labOrderRow = () => screen.getByText('Lab Order').parentElement!.parentElement!;

  it('says how many events it received, with its events hidden until asked', () => {
    renderPage();
    const toggle = within(labOrderRow()).getByRole('button', { name: /2 events/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText('Its events')).not.toBeInTheDocument();
    expect(screen.queryByText('Practitioner: Dr. Late')).not.toBeInTheDocument();
  });

  it('shows its events oldest first in a panel, in place of the row\'s own details, and hides them again', () => {
    renderPage();
    const toggle = within(labOrderRow()).getByRole('button', { name: /2 events/ });
    // Closed: the row's own details
    expect(screen.getByText('Practitioner: Dr. Early')).toBeInTheDocument();
    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const table = screen.getByRole('table', { name: 'Its events' });
    expect(toggle).toHaveAttribute('aria-controls', table.closest('[id^="events-"]')!.id);
    // The row's details give way to the panel
    expect(screen.queryByText('Practitioner: Dr. Early')).not.toBeInTheDocument();
    const [, older, newer] = within(table).getAllByRole('row');
    expect(within(newer).getByText('Dr. Late')).toBeInTheDocument();
    // A repeat's SLA isn't judged: CCE gives it no deadline of its own
    expect(within(newer).queryByText('LATE')).not.toBeInTheDocument();
    expect(within(newer).getAllByTitle(/^Not judged/)).toHaveLength(1);
    expect(within(older).getByText('Dr. Early')).toBeInTheDocument();
    expect(within(older).getByText('ON TIME')).toBeInTheDocument();
    // Each event has its own practitioner and facility, recorded or not
    expect(within(older).getAllByText('Not recorded')).toHaveLength(1);

    fireEvent.click(toggle);
    expect(screen.queryByRole('table', { name: 'Its events' })).not.toBeInTheDocument();
    expect(screen.getByText('Practitioner: Dr. Early')).toBeInTheDocument();
  });

  it('counts only the events of the visit shown for a step in a visit', () => {
    renderPage();
    // History is done in both visits, once in each: the shown visit has one event.
    const historyRow = screen.getByText('History').parentElement!.parentElement!;
    expect(within(historyRow).queryByText(/events/)).not.toBeInTheDocument();
  });

  it('lists every one of many events, oldest first, in a box that scrolls past five rather than growing', () => {
    renderPage();
    const vitalsRow = screen.getByText('Vitals').parentElement!.parentElement!;
    fireEvent.click(within(vitalsRow).getByRole('button', { name: /7 events/ }));

    const table = screen.getByRole('table', { name: 'Its events' });
    // A header row and all seven, the first to come first
    const rows = within(table).getAllByRole('row');
    expect(rows).toHaveLength(8);
    expect(within(rows[1]).getByText('Nov 1, 2026, 08:00')).toBeInTheDocument();
    expect(within(rows[7]).getByText('Nov 7, 2026, 08:00')).toBeInTheDocument();
    expect(table.parentElement).toHaveClass('max-h-[10.5rem]', 'overflow-auto');
    expect(screen.getByText('7 events', { selector: 'p > span' })).toBeInTheDocument();
    expect(screen.getByText('· Nov 1, 2026 – Nov 7, 2026')).toBeInTheDocument();
  });

  it('does not scroll five events or fewer down, only sideways when wider than the panel', () => {
    renderPage();
    fireEvent.click(within(screen.getByText('Lab Order').parentElement!.parentElement!).getByRole('button', { name: /2 events/ }));
    const box = screen.getByRole('table', { name: 'Its events' }).parentElement;
    expect(box).not.toHaveClass('max-h-[10.5rem]');
    expect(box).toHaveClass('overflow-x-auto');
    expect(screen.queryByText('· scroll for more')).not.toBeInTheDocument();
  });

  it('shows an event\'s deviation as a badge of its type, with its words on hover, and not as a line', () => {
    deviations.push(
      { deviationId: 'd-ov', protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
        stepInstanceId: 'o2', actionId: 'lab-order', deviationType: 'ORDER_VIOLATION', detectedAt: '2026-11-04T10:00:00Z' },
      { deviationId: 'd-late', protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
        stepInstanceId: 'o2', actionId: 'lab-order', deviationType: 'OVERDUE', detectedAt: '2026-11-04T10:00:00Z' },
    );
    renderPage();
    fireEvent.click(within(labOrderRow()).getByRole('button', { name: /2 events/ }));

    const table = screen.getByRole('table', { name: 'Its events' });
    const [, older, newer] = within(table).getAllByRole('row');
    const badge = within(newer).getByText('Order Violation');
    expect(badge).toHaveAttribute('title', 'Completed out of expected protocol order');
    // A repeat keeps its order violation, though its SLA isn't judged
    expect(within(newer).queryByText('LATE')).not.toBeInTheDocument();
    expect(within(older).queryByText('Order Violation')).not.toBeInTheDocument();
    // The first event without a deviation says so, under the column's own header
    expect(within(older).getByText('None')).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Deviation' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'SLA' })).toBeInTheDocument();
    // One row an event: its deviation is no line of its own
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    deviations.length = 0;
  });

  it('shows a deviation the patient\'s list does not give as a plain Deviation badge', () => {
    renderPage();
    fireEvent.click(within(labOrderRow()).getByRole('button', { name: /2 events/ }));
    const [, , newer] = within(screen.getByRole('table', { name: 'Its events' })).getAllByRole('row');
    expect(within(newer).getByText('Deviation')).toHaveAttribute('title', 'Completed out of expected protocol order');
  });

  it('hides the SLA, and the None, of every event after the first, which CCE does not judge', () => {
    renderPage();
    fireEvent.click(within(screen.getByText('Vitals').parentElement!.parentElement!).getByRole('button', { name: /7 events/ }));
    const [, first, ...repeats] = within(screen.getByRole('table', { name: 'Its events' })).getAllByRole('row');
    // The first had no deadline either: no verdict, so no "None"
    expect(within(first).queryByText('None')).not.toBeInTheDocument();
    expect(within(first).getAllByTitle('Not judged: CCE gave this event no deadline')).toHaveLength(2);
    for (const row of repeats) {
      expect(within(row).queryByText('None')).not.toBeInTheDocument();
      // Its SLA and its deviation cells
      expect(within(row).getAllByTitle(/^Not judged/)).toHaveLength(2);
    }
  });

  it('shows the LATE of a first event that came after its deadline', () => {
    const labOrder = journey.find((r) => r.actionId === 'lab-order')!;
    const original = labOrder.instances!;
    labOrder.instances = [{ ...original[0], slaStatus: 'MISSED' }, original[1]];
    renderPage();
    fireEvent.click(within(labOrderRow()).getByRole('button', { name: /2 events/ }));
    const [, first] = within(screen.getByRole('table', { name: 'Its events' })).getAllByRole('row');
    expect(within(first).getByText('LATE')).toBeInTheDocument();
    labOrder.instances = original;
  });
});
