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
        complianceRate: 75,
        journey,
        timeline: [],
      }],
    },
    isLoading: false,
    error: null,
  }),
  usePatientProtocolTracking: () => ({ data: [], isLoading: false, error: null }),
  usePatientProtocolTrackingDetail: () => none,
  usePatientDeviations: () => ({ data: deviations, isLoading: false, error: null }),
  usePatientIntelligenceDeliveries: () => ({ data: [], isLoading: false, error: null }),
}));
vi.mock('../hooks/useProtocols', () => ({ useActionOrder: () => none }));

function renderPage() {
  // jsdom has no matchMedia. The page reads it to pick its desktop layout.
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  render(
    <MemoryRouter initialEntries={['/patients/P-1']}>
      <Routes>
        <Route path="/patients/:id" element={<PatientDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PatientDetail — step groups in the Protocol Journey', () => {
  it('shows a group as a step group, with a chip per visit, newest first, and how far the shown one is', () => {
    renderPage();
    const visitRow = screen.getByText('Visit').parentElement!.parentElement!;
    // Each chip is named by its number and the day it opened, newest first.
    const chips = within(visitRow).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));
    expect(chips.map((chip) => chip.textContent)).toEqual(['#2 · Nov 3', '#1 · Nov 2']);
    expect(chips[1]).toHaveAccessibleName('#1 · Nov 2, 2026 · Completed · 2/2 steps');
    // The latest visit is open: the line under the chips says so, and the row has no status badge of its own.
    expect(within(visitRow).queryByText('In progress')).not.toBeInTheDocument();
    expect(within(visitRow).getByText('Shown: #2 · Nov 3, 2026 · In progress · 1/2 steps')).toBeInTheDocument();
    expect(screen.getByTestId('visit-chip-legend')).toHaveTextContent('Visit chips:CompletedIn progressHas deviation');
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
    const chip = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label} ·`) });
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

  it('counts steps only, not the group, in the protocol header, and says the count covers all visits', () => {
    renderPage();
    // registration, history, bp, lab order and vitals are steps. The visit is not.
    expect(screen.getAllByText('5/5 steps').length).toBeGreaterThan(0);
    expect(screen.queryByText('6/6 steps')).not.toBeInTheDocument();
    expect(screen.getByText(/5\/5 steps\s*· all visits/)).toBeInTheDocument();
  });

  it('says which visit a deviation is in, and shows that visit when asked', () => {
    deviations.push({
      deviationId: 'd1', protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
      stepInstanceId: 'b0', actionId: 'bp', stepName: 'Blood Pressure', deviationType: 'OVERDUE',
      detectedAt: '2026-11-05T09:00:00Z', occurredAt: '2026-11-03T09:00:00Z', description: 'Blood Pressure was late',
      groupPath: [{ groupActionId: 'visit', groupName: 'Visit', groupInstanceId: 'g0', number: 1, openedAt: '2026-11-02T09:00:00Z' }],
    });
    renderPage();
    // Visit #1's chip says it has a deviation.
    expect(screen.getByRole('button', { name: /^#1 ·/ })).toHaveAccessibleName(
      '#1 · Nov 2, 2026 · Completed · 2/2 steps · has a deviation');
    const card = screen.getByText('Blood Pressure was late').parentElement!;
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

  it('keeps the latest four visits as chips, and the earlier ones in a menu', () => {
    const twoVisits = journey[1].groupInstances!;
    journey[1].groupInstances = Array.from({ length: 7 }, (_, i) => ({
      groupInstanceId: `g${i}`, cycleIndex: i, status: i < 6 ? 'COMPLETED' as const : 'NOT_STARTED' as const,
      openedAt: `2026-10-${String(10 + i).padStart(2, '0')}T09:00:00Z`, completedSteps: 2, totalSteps: 2,
    }));
    try {
      renderPage();
      const chipNames = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent);
      expect(chipNames()).toEqual(['#7 · Oct 16', '#6 · Oct 15', '#5 · Oct 14', '#4 · Oct 13']);

      fireEvent.click(screen.getByRole('button', { name: '3 earlier visits' }));
      const menu = screen.getByRole('menu');
      expect(within(menu).getAllByRole('menuitem').map((item) => item.getAttribute('aria-label'))).toEqual([
        '#3 · Oct 12, 2026 · Completed · 2/2 steps',
        '#2 · Oct 11, 2026 · Completed · 2/2 steps',
        '#1 · Oct 10, 2026 · Completed · 2/2 steps',
      ]);

      // Picking one shows it, closes the menu, and gives it a chip of its own.
      fireEvent.click(within(menu).getByRole('menuitem', { name: /^#2 ·/ }));
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^#2 ·/ })).toHaveAttribute('aria-pressed', 'true');
      expect(chipNames()).toEqual(['#7 · Oct 16', '#6 · Oct 15', '#5 · Oct 14', '#4 · Oct 13', '#2 · Oct 11']);
      expect(screen.getByRole('button', { name: '2 earlier visits' })).toBeInTheDocument();
      expect(screen.getByText('Shown: #2 · Oct 11, 2026 · Completed · 2/2 steps')).toBeInTheDocument();

      // Escape closes the menu.
      fireEvent.click(screen.getByRole('button', { name: '2 earlier visits' }));
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    } finally {
      journey[1].groupInstances = twoVisits;
    }
  });

  it('shows deviations five at a time', () => {
    for (let i = 1; i <= 7; i++) {
      deviations.push({
        deviationId: `d${i}`, protocolInstanceId: 'pi-1', protocolCanonical: 'http://x/PlanDefinition/visits|1.0',
        stepInstanceId: 'b1', actionId: 'bp', stepName: 'Blood Pressure', deviationType: 'OVERDUE',
        detectedAt: '2026-11-03T09:00:00Z', description: `Deviation ${i}`,
      });
    }
    try {
      renderPage();
      expect(screen.getAllByText(/^Deviation \d$/).map((el) => el.textContent))
        .toEqual(['Deviation 1', 'Deviation 2', 'Deviation 3', 'Deviation 4', 'Deviation 5']);
      expect(screen.getByText('1–5 of 7')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Next deviations' }));

      expect(screen.getAllByText(/^Deviation \d$/).map((el) => el.textContent)).toEqual(['Deviation 6', 'Deviation 7']);
    } finally {
      deviations.length = 0;
    }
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
