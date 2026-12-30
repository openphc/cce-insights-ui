import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { PageHeader } from '../components/shared/PageHeader';
import { Card } from '../components/shared/Card';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { ErrorAlert } from '../components/shared/ErrorAlert';
import { StatusBadge } from '../components/shared/StatusBadge';
import { usePatientTimeline, usePatientProtocolTracking, usePatientProtocolTrackingDetail, usePatientDeviations } from '../hooks/usePatients';
import { formatDate, formatDateTime } from '../utils/dates';
import { formatPercentage } from '../utils/formatters';
import { useIsDuplicateFacilityName, facilityLabel } from '../hooks/useFacilityNames';
import { FacilityName } from '../components/shared/FacilityName';
import { STATUS_COLORS, STATE_COLORS } from '../utils/colors';
import type { ProtocolInstanceStatus, JourneyStep, GroupInstance, StepDisplayStatus, ProtocolTracking, DeviationType } from '../api/types';
import { groupInstanceLabel, isUntriggered, stepDisplayStatus } from '../utils/stepStatus';
import {
  groupInstanceName, groupPathLabel, selectionFor, selectionFromParam, showCycles, type CycleSelection,
} from '../utils/groupCycles';
import { eventSpan, stepEvents, type StepEvents } from '../utils/stepEvents';
import { HeaderWithInfo } from '../components/shared/InfoTip';
import { COLUMN_INFO } from '../utils/metricDefinitions';
import { areaFilter } from '../utils/areaFilter';

// PENDING is a UI-only state: the step exists but its event has not arrived and no deadline has
// been breached. The API reports it as NOT_STARTED, the same as an action with no step yet, and only
// stepStatus (null for the latter) tells the two apart.
type JourneyDisplayStatus = JourneyStep['status'] | 'PENDING' | 'DEVIATION';

/** Convert Google Drive URLs to embeddable thumbnail URLs */
function toDirectImageUrl(url: string): string {
  // Match /file/d/ID or uc?...id=ID formats
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (fileMatch) return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=w200`;
  const ucMatch = url.match(/drive\.google\.com\/uc\?.*id=([^&]+)/);
  if (ucMatch) return `https://drive.google.com/thumbnail?id=${ucMatch[1]}&sz=w200`;
  return url;
}

const JOURNEY_STATUS: Record<JourneyDisplayStatus, { bg: string; text: string; dot: string; label: string }> = {
  COMPLETED:   { bg: 'bg-green-50',  text: 'text-green-700',  dot: 'bg-green-500',  label: 'Completed' },
  PENDING:     { bg: 'bg-blue-50',   text: 'text-blue-700',   dot: 'bg-blue-400',   label: 'Pending' },
  OVERDUE:     { bg: 'bg-amber-50',  text: 'text-amber-700',  dot: 'bg-amber-500',  label: 'Overdue' },
  MISSED:      { bg: 'bg-red-50',    text: 'text-red-700',    dot: 'bg-red-500',    label: 'Missed' },
  NOT_STARTED: { bg: 'bg-gray-50',   text: 'text-gray-400',   dot: 'bg-gray-300',   label: 'Not Started' },
  DEVIATION:   { bg: 'bg-orange-50', text: 'text-orange-700', dot: 'bg-orange-500', label: 'Deviation' },
};

/** A group instance's status. NOT_STARTED means the instance is open, so it reads "In progress". */
const GROUP_INSTANCE_STATUS: Record<StepDisplayStatus, { label: string; style: JourneyDisplayStatus }> = {
  COMPLETED:   { label: 'Completed',   style: 'COMPLETED' },
  NOT_STARTED: { label: 'In progress', style: 'PENDING' },
  OVERDUE:     { label: 'Overdue',     style: 'OVERDUE' },
  MISSED:      { label: 'Missed',      style: 'MISSED' },
};

/**
 * A step group's instances, such as its visits, each with how many of its steps are done. With more
 * than one, each is a button: picking one shows that instance's steps below.
 */
function GroupInstanceList({ instances, shownInstanceId, onShow }: {
  instances: GroupInstance[];
  shownInstanceId: string | null;
  onShow: (groupInstanceId: string) => void;
}) {
  const selectable = instances.length > 1;
  return (
    <div className="mt-1 flex flex-wrap gap-2">
      {instances.map((instance, position) => {
        const status = GROUP_INSTANCE_STATUS[instance.status] ?? GROUP_INSTANCE_STATUS.NOT_STARTED;
        const colors = JOURNEY_STATUS[status.style];
        // Named by number and the day it opened, such as "#2 · Sep 6, 2026".
        const number = groupInstanceLabel(position, instances.length) ? position + 1 : null;
        const content = (
          <>
            <span className="font-semibold">{groupInstanceName(number, instance.openedAt)}</span>
            <span>· {status.label}</span>
            <span className="text-gray-500">· {instance.completedSteps}/{instance.totalSteps} steps</span>
          </>
        );
        const chip = `inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs ${colors.bg} ${colors.text}`;
        if (!selectable) {
          return <span key={instance.groupInstanceId} className={`${chip} border-gray-200`}>{content}</span>;
        }
        const shown = instance.groupInstanceId === shownInstanceId;
        return (
          <button
            key={instance.groupInstanceId}
            type="button"
            aria-pressed={shown}
            title={shown ? 'Its steps are shown below' : 'Show its steps below'}
            onClick={() => onShow(instance.groupInstanceId)}
            className={`${chip} ${shown ? 'border-indigo-500 ring-2 ring-indigo-300' : 'border-gray-200 opacity-70 hover:opacity-100'}`}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

const SOURCE_COLORS: Record<string, string> = {
  spice: 'bg-purple-100 text-purple-700',
  openmrs: 'bg-sky-100 text-sky-700',
  dhis2: 'bg-teal-100 text-teal-700',
  fhir: 'bg-indigo-100 text-indigo-700',
  hl7: 'bg-pink-100 text-pink-700',
};

function getSourceColor(source: string): string {
  return SOURCE_COLORS[source.toLowerCase()] ?? 'bg-gray-100 text-gray-700';
}

const SOURCE_LABELS: Record<string, string> = {
  spice: 'CHW App',
};

function getSourceLabel(source: string): string {
  return SOURCE_LABELS[source.toLowerCase()] ?? source;
}

/** A deviation's badge on an event: the label and colour the Deviations pages use for its type. */
const DEVIATION_BADGE: Record<DeviationType, { label: string; style: string }> = {
  ORDER_VIOLATION: { label: 'Order Violation', style: 'bg-purple-100 text-purple-700' },
  OVERDUE:         { label: 'Overdue',         style: 'bg-amber-100 text-amber-700' },
  MISSED:          { label: 'Missed',          style: 'bg-red-100 text-red-700' },
};

/**
 * Why a repeat's SLA isn't shown. CCE gives a step's later events no deadline of their own yet (it
 * sets their due date to the moment it records them), so they always come out on time and can never
 * be overdue or missed. Only the first event's SLA, and an order violation on any event, can be trusted.
 */
const REPEAT_NOT_JUDGED = 'Not judged: CCE does not give a repeat of a step a deadline of its own yet';

/** Why an event's SLA isn't shown when CCE gave it no verdict, such as a step with no time window. */
const NOT_JUDGED = 'Not judged: CCE gave this event no deadline';

/** How many of a step's events its panel shows before it scrolls. */
const STEP_EVENTS_SHOWN = 5;

/**
 * Each event a step received, in the order they came, in a tinted panel under the step's name, in
 * place of the row's own details: when, from where, by whom, and at which facility. Past five events the table
 * scrolls inside the panel, so a step with a hundred events doesn't push the rest of the timeline
 * off the page. Only the first event's SLA is shown, and a later one's deviation only when it is an
 * order violation (see REPEAT_NOT_JUDGED). An event says it has no deviation ("None") only when its
 * SLA was judged: otherwise lateness wasn't checked, and it reads "—".
 */
function StepEventList({ id, stepEvents: { events }, deviationTypes, isDuplicateName }: {
  id: string;
  stepEvents: StepEvents;
  /** The types of each step instance's deviations, by its stepInstanceId. */
  deviationTypes: Map<string, DeviationType[]>;
  isDuplicateName: (facilityName: string) => boolean;
}) {
  const many = events.length > STEP_EVENTS_SHOWN;
  const span = eventSpan(events);
  const spanText = span && (formatDate(span.first) === formatDate(span.latest)
    ? formatDate(span.latest)
    : `${formatDate(span.first)} – ${formatDate(span.latest)}`);
  const facilityText = (facilityId?: string, facilityName?: string) => facilityName
    ? facilityLabel(facilityId ?? '', facilityName, !!facilityId && isDuplicateName(facilityName))
    : facilityId ?? '';
  const sourceChip = (source: string) => (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getSourceColor(source)}`}>
      {getSourceLabel(source)}
    </span>
  );
  // The header stays put while the rows scroll under it
  const th = 'sticky top-0 z-10 bg-slate-50 px-2 pb-1 text-left text-[10px] font-semibold uppercase tracking-wide text-slate-400';
  // Each column hugs its content and the last takes what is left, so a row's line runs the panel's width
  const fit = 'w-px whitespace-nowrap pr-6';
  const td = 'px-2 py-1 align-middle';

  return (
    <div id={id} className="mt-1.5 w-fit max-w-full rounded-lg bg-slate-50 p-2 ring-1 ring-inset ring-slate-200">
      <div
        // A table wider than the timeline scrolls sideways inside the panel, whatever its row count,
        // rather than spilling past it; past five rows it also scrolls down (about five rows and the
        // header, with a sliver of the sixth to show there is more)
        className={many ? 'max-h-[10.5rem] overflow-auto' : 'overflow-x-auto'}
        // A scrolling box takes the keyboard's focus, so it can be scrolled without a mouse
        tabIndex={0}
      >
      <table className="w-full text-xs text-slate-600" aria-label="Its events">
        <thead>
          <tr>
            <th scope="col" className={`${th} ${fit}`}><HeaderWithInfo label="When" info={COLUMN_INFO.stepEvents.when} /></th>
            <th scope="col" className={`${th} ${fit}`}><HeaderWithInfo label="Source" info={COLUMN_INFO.stepEvents.source} /></th>
            <th scope="col" className={`${th} ${fit}`}><HeaderWithInfo label="Practitioner" info={COLUMN_INFO.stepEvents.practitioner} /></th>
            <th scope="col" className={`${th} ${fit}`}><HeaderWithInfo label="Facility" info={COLUMN_INFO.stepEvents.facility} /></th>
            <th scope="col" className={`${th} ${fit}`}><HeaderWithInfo label="SLA" info={COLUMN_INFO.stepEvents.sla} /></th>
            <th scope="col" className={th}><HeaderWithInfo label="Deviation" info={COLUMN_INFO.stepEvents.deviation} /></th>
          </tr>
        </thead>
        <tbody>
          {events.map((event, position) => {
            // The list is oldest first: the first event had the step's deadline, the rest are repeats
            const repeat = position > 0;
            // Whether CCE judged the event's timing: a first event with a verdict
            const judged = !repeat && !!event.slaStatus;
            const notJudgedWhy = repeat ? REPEAT_NOT_JUDGED : NOT_JUDGED;
            const late = judged && (event.slaStatus === 'OVERDUE' || event.slaStatus === 'MISSED');
            // An event's deviations, each a badge: LATE already says a completed event was overdue
            const known = deviationTypes.get(event.stepInstanceId) ?? [];
            const types = known.filter((t) => !(late && t === 'OVERDUE'));
            return (
                <tr key={event.stepInstanceId} className="border-t border-slate-200/70 first:border-t-0">
                  <td className={`${td} ${fit} font-medium text-slate-800`}>
                    {event.effectiveDateTime ? formatDateTime(event.effectiveDateTime) : 'Time unknown'}
                  </td>
                  <td className={`${td} ${fit}`}>{event.source ? sourceChip(event.source) : <span className="text-slate-400">—</span>}</td>
                  <td className={`${td} ${fit}`}>{event.practitioner || <span className="text-slate-400">Not recorded</span>}</td>
                  <td className={`${td} ${fit}`}>{(event.facilityName || event.facilityId)
                    ? facilityText(event.facilityId, event.facilityName)
                    : <span className="text-slate-400">Not recorded</span>}</td>
                  <td className={`${td} ${fit}`}>
                    {repeat ? (
                      <span className="text-slate-400" title={REPEAT_NOT_JUDGED}>—</span>
                    ) : event.slaStatus === 'MET' ? (
                      <span className="rounded px-1 py-px text-[10px] font-bold text-green-700 bg-green-100">ON TIME</span>
                    ) : late ? (
                      <span className="rounded px-1 py-px text-[10px] font-bold text-amber-700 bg-amber-100">LATE</span>
                    ) : (
                      <span className="text-slate-400" title={NOT_JUDGED}>—</span>
                    )}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    <span className="inline-flex items-center gap-1">
                      {types.map((type) => (
                        <span key={type} title={event.description} className={`rounded px-1 py-px text-[10px] font-bold ${DEVIATION_BADGE[type].style}`}>
                          {DEVIATION_BADGE[type].label}
                          {event.description && <span className="sr-only">: {event.description}</span>}
                        </span>
                      ))}
                      {/* A deviation the patient's list doesn't (yet) give, such as while it loads */}
                      {known.length === 0 && event.description && (
                        <span title={event.description} className="rounded px-1 py-px text-[10px] font-bold text-red-700 bg-red-100">
                          Deviation<span className="sr-only">: {event.description}</span>
                        </span>
                      )}
                      {types.length === 0 && !(known.length === 0 && event.description) && (judged
                        ? <span className="text-slate-400">None</span>
                        // Not "None": its lateness wasn't checked, only its order
                        : <span className="text-slate-400" title={notJudgedWhy}>—</span>)}
                    </span>
                  </td>
                </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {many && (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 border-t border-slate-200 px-2 pt-1.5 text-xs text-slate-500">
          <span>{events.length} events</span>
          {spanText && <span>· {spanText}</span>}
          <span className="text-slate-400">· scroll for more</span>
        </p>
      )}
    </div>
  );
}

/** Pins the protocol the user came here for to the top of the list, leaving the rest in place. */
function reorderByRequestedProtocol<T extends { protocolInstanceId: string }>(items: T[], requestedProtocolInstanceId: string | null): T[] {
  if (!requestedProtocolInstanceId) return items;
  const idx = items.findIndex((item) => item.protocolInstanceId === requestedProtocolInstanceId);
  if (idx <= 0) return items;
  const reordered = [...items];
  const [requested] = reordered.splice(idx, 1);
  reordered.unshift(requested);
  return reordered;
}

/**
 * The protocol's step count, as the patient list shows it: step records done out of all recorded
 * (a step done 8 times counts 8), the count its compliance rate is worked out from. None until the
 * protocol tracking loads, rather than a different count that then changes.
 */
function stepRecordCount(tracking: ProtocolTracking | undefined): { completed: number; total: number } | null {
  return tracking ? { completed: tracking.stepsCompleted, total: tracking.totalSteps } : null;
}

function isReferralInitiated(step: JourneyStep): boolean {
  const actionId = step.actionId?.toLowerCase() ?? '';
  return actionId.includes('referral') && !actionId.includes('consultation') && !actionId.includes('ack') && step.status === 'COMPLETED';
}

function isReferralClosed(step: JourneyStep): boolean {
  const actionId = step.actionId?.toLowerCase() ?? '';
  return actionId.includes('referral') && actionId.includes('ack') && step.status === 'COMPLETED';
}

function ReferralTable({ title, steps, emptyLabel }: { title: string; steps: JourneyStep[]; emptyLabel: string }) {
  const isDuplicateName = useIsDuplicateFacilityName(steps);
  return (
    <div>
      <p className="mb-1 text-[11px] font-medium uppercase text-gray-400">{title}</p>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
              <th className="pb-2 pr-4"><HeaderWithInfo label="Step" info={COLUMN_INFO.referrals.step} /></th>
              <th className="pb-2 pr-4"><HeaderWithInfo label="Source" info={COLUMN_INFO.referrals.source} /></th>
              <th className="pb-2 pr-4"><HeaderWithInfo label="Facility" info={COLUMN_INFO.referrals.facility} /></th>
              <th className="pb-2"><HeaderWithInfo label="Date" info={COLUMN_INFO.referrals.date} /></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {steps.length > 0 ? (
              steps.map((step, idx) => (
                <tr key={`${title}-${idx}`} className="hover:bg-gray-50">
                  <td className="py-2 pr-4 font-medium text-gray-900">{step.stepName}</td>
                  <td className="py-2 pr-4">
                    {step.source ? (
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getSourceColor(step.source)}`}>
                        {getSourceLabel(step.source)}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="py-2 pr-4 text-gray-600">
                    <FacilityName facilityId={step.facilityId} facilityName={step.facilityName} showId={isDuplicateName(step.facilityName)} />
                  </td>
                  <td className="py-2 text-gray-600">{step.effectiveDateTime ? formatDateTime(step.effectiveDateTime) : '—'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="py-3 text-center text-xs text-gray-400">{emptyLabel}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  // The step groups the user collapsed in the Protocol Journey (every group starts expanded)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  // The steps whose events the user opened, by protocolInstanceId:actionId (every list starts closed)
  const [openEventLists, setOpenEventLists] = useState<Set<string>>(new Set());
  const toggleEventList = (key: string) => setOpenEventLists((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  });
  const requestedProtocolInstanceId = searchParams.get('protocolInstanceId');
  const patientId = id ?? '';
  const [selectedProtocolInstanceId, setSelectedProtocolInstanceId] = useState<string | null>(null);
  const [hasSetDefaultSelection, setHasSetDefaultSelection] = useState(false);
  const [protocolSearch, setProtocolSearch] = useState('');
  // The cycle of each step group whose steps are shown. A group with none picked shows its latest.
  // A link can open the page at a visit, with ?visit=groupActionId:groupInstanceId,…
  const [cycleSelection, setCycleSelection] = useState<CycleSelection>(() => selectionFromParam(searchParams.get('visit')));

  // The Protocols panel sticks just below the patient title block, whose
  // height isn't fixed (it wraps, resizes with the viewport, etc.) — measure
  // it directly instead of guessing a Tailwind spacing scale value, which
  // drifted out of sync and let the title block's opaque background cover
  // the panel's own header while scrolling.
  const titleBlockRef = useRef<HTMLDivElement>(null);
  const [protocolsTopPx, setProtocolsTopPx] = useState(176);
  useLayoutEffect(() => {
    const el = titleBlockRef.current;
    if (!el) return;
    // Only a sub-pixel safety margin — the Card's sticky top must match the
    // title block's stuck bottom edge almost exactly. Too little and the
    // panel's header gets covered once both are stuck; too much and the
    // panel sits detectably lower than its sibling column even at rest,
    // because `position: sticky` enforces its `top` value immediately
    // whenever the element's natural position would otherwise be higher.
    const GAP_PX = 4;
    const measure = () => {
      // Read the element's own resolved `top` (from lg:top-14) rather than
      // assuming its pixel value — it depends on the root font size, which
      // browser zoom/accessibility text-size settings can change.
      const resolvedTop = parseFloat(getComputedStyle(el).top);
      const titleBlockScreenOffsetPx = Number.isFinite(resolvedTop) ? resolvedTop : 56;
      setProtocolsTopPx(titleBlockScreenOffsetPx + el.offsetHeight + GAP_PX);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Applied via inline style (not a Tailwind class) so the sticky `top`
  // is gated to desktop widths without depending on a CSS custom property —
  // matches the `lg:` breakpoint used everywhere else on this page.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Step Details stays collapsed under the selected protocol until its own
  // toggle is clicked — picking a protocol shouldn't also dump the raw step
  // table.
  const [showStepDetails, setShowStepDetails] = useState(false);

  const tracking = usePatientProtocolTracking(patientId);
  const timeline = usePatientTimeline(patientId);
  const deviations = usePatientDeviations(patientId, { skipDateFilter: true });
  const isDuplicateName = useIsDuplicateFacilityName();
  const detail = usePatientProtocolTrackingDetail(patientId, showStepDetails ? selectedProtocolInstanceId ?? '' : '');

  // Whichever protocol the user came here for (clicked from the Patient
  // List's or Deviations page's protocol-filtered table, carried via
  // ?protocolInstanceId=) is pinned to the top of the list on the left.
  const orderedProtocols = useMemo(
    () => reorderByRequestedProtocol(timeline.data?.protocols ?? [], requestedProtocolInstanceId),
    [timeline.data, requestedProtocolInstanceId]
  );

  // Filters the (already-pinned) list by title, canonical URL or status — the
  // Protocols panel can otherwise hold dozens of entries with nothing but a
  // scrollbar to find one.
  const visibleProtocols = useMemo(() => {
    const query = protocolSearch.trim().toLowerCase();
    if (!query) return orderedProtocols;
    return orderedProtocols.filter((proto) => {
      const trackingMatch = tracking.data?.find((t) => t.protocolInstanceId === proto.protocolInstanceId);
      const title = trackingMatch?.protocolTitle || proto.protocolCanonical;
      return (
        title.toLowerCase().includes(query) ||
        proto.protocolCanonical.toLowerCase().includes(query) ||
        proto.status.toLowerCase().includes(query)
      );
    });
  }, [orderedProtocols, protocolSearch, tracking.data]);

  // On first load, select whichever protocol the user actually came here
  // for, else the protocol most likely to need attention (has deviations,
  // else the first active one, else just the first).
  useEffect(() => {
    if (hasSetDefaultSelection || orderedProtocols.length === 0) return;
    const protocolsWithDeviations = new Set((deviations.data ?? []).map((d) => d.protocolInstanceId));
    const defaultProtocol =
      orderedProtocols.find((p) => p.protocolInstanceId === requestedProtocolInstanceId) ??
      orderedProtocols.find((p) => protocolsWithDeviations.has(p.protocolInstanceId)) ??
      orderedProtocols.find((p) => p.status === 'ACTIVE') ??
      orderedProtocols[0];
    setSelectedProtocolInstanceId(defaultProtocol.protocolInstanceId);
    setHasSetDefaultSelection(true);
  }, [orderedProtocols, deviations.data, hasSetDefaultSelection, requestedProtocolInstanceId]);

  function selectProtocol(protocolInstanceId: string) {
    setSelectedProtocolInstanceId(protocolInstanceId);
    setShowStepDetails(false);
    setCycleSelection({});
  }

  const isLoading = tracking.isLoading || timeline.isLoading;
  const error = tracking.error || timeline.error;
  const selectedProto = orderedProtocols.find((p) => p.protocolInstanceId === selectedProtocolInstanceId);
  const selectedTrackingMatch = tracking.data?.find((t) => t.protocolInstanceId === selectedProtocolInstanceId);

  return (
    <>
      <div ref={titleBlockRef} className="lg:sticky lg:top-14 lg:z-10 lg:bg-gray-50 lg:pb-4">
        <div className="mb-2">
          <Link to="/compliance/patients" className="text-sm text-blue-600 hover:text-blue-700">← Back to Patient List</Link>
        </div>
        <PageHeader
          title={`Patient: ${patientId}`}
          description={`Showing this patient's full record; the ${areaFilter() ? `${areaFilter()!.label}, ` : ''}Facility and date filters choose which patients are listed.`}
        />
      </div>

      {isLoading && <Card title="Protocol Journey"><LoadingSpinner /></Card>}
      {error && <Card title="Protocol Journey"><ErrorAlert error={error} /></Card>}
      {timeline.data && timeline.data.protocols.length === 0 && (
        <Card title="Protocol Journey">
          <p className="py-4 text-center text-sm text-gray-400">No protocols found for this patient.</p>
        </Card>
      )}

      {timeline.data && timeline.data.protocols.length > 0 && (
        <div className="flex flex-col gap-6 lg:flex-row">
          {/* Protocol list — pick one to see its full detail on the right */}
          <Card
            title="Protocols"
            className="lg:w-80 lg:flex-shrink-0 lg:self-start"
            style={
              isDesktop
                ? { position: 'sticky', top: `${protocolsTopPx}px` }
                : undefined
            }
          >
            {orderedProtocols.length > 5 && (
              <div className="relative mb-2">
                <svg
                  className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
                </svg>
                <input
                  type="text"
                  value={protocolSearch}
                  onChange={(e) => setProtocolSearch(e.target.value)}
                  placeholder="Search protocols…"
                  className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-300 focus:outline-none focus:ring-1 focus:ring-blue-300"
                />
              </div>
            )}
            <div
              className="space-y-2 overflow-y-auto"
              // `position: sticky` can't move an element's bottom edge past its
              // containing block's (this flex row's) bottom edge — so if the
              // Protocols card is nearly as tall as the row (which the row's
              // height takes from the Protocol Journey column), there's no
              // room left to stick into and it behaves as if unstuck. Capping
              // well under the viewport height keeps the card comfortably
              // shorter than a typical journey column regardless of how many
              // protocols this patient has.
              style={isDesktop ? { maxHeight: `min(calc(100vh - ${protocolsTopPx}px - 4rem), 32rem)` } : undefined}
            >
              {visibleProtocols.length === 0 && (
                <p className="py-4 text-center text-sm text-gray-400">No protocols match “{protocolSearch}”.</p>
              )}
              {visibleProtocols.map((proto) => {
                const isSelected = proto.protocolInstanceId === selectedProtocolInstanceId;
                const trackingMatch = tracking.data?.find((t) => t.protocolInstanceId === proto.protocolInstanceId);
                const title = trackingMatch?.protocolTitle || proto.protocolCanonical;
                const docArtifact = trackingMatch?.relatedArtifact?.find((a) => a.type === 'documentation');
                const thumbnailUrl = docArtifact?.extension?.find((e) => e.url === 'http://openphc.org/fhir/thumbnail')?.valueCode;
                const stepCount = stepRecordCount(trackingMatch);
                const protoDeviationCount = (deviations.data ?? []).filter((d) => d.protocolInstanceId === proto.protocolInstanceId).length;

                return (
                  <button
                    key={proto.protocolInstanceId}
                    type="button"
                    onClick={() => selectProtocol(proto.protocolInstanceId)}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      isSelected ? 'border-blue-300 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {thumbnailUrl && (
                        <img
                          src={toDirectImageUrl(thumbnailUrl)}
                          alt=""
                          className="h-6 w-6 flex-shrink-0 rounded object-cover border border-gray-200"
                        />
                      )}
                      <StatusBadge
                        label={proto.status}
                        color={STATUS_COLORS[proto.status as ProtocolInstanceStatus] ?? { bg: 'bg-gray-100', text: 'text-gray-700' }}
                      />
                    </div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-gray-900">{title}</p>
                    <p className="truncate text-xs text-gray-500">{proto.protocolCanonical}</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      {stepCount && <span className="text-xs text-gray-500">{stepCount.completed}/{stepCount.total} steps</span>}
                      <span className="text-xs font-medium text-gray-700">{formatPercentage(proto.complianceRate)}</span>
                      {protoDeviationCount > 0 && (
                        <span className="ml-auto inline-flex items-center rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                          {protoDeviationCount} deviation{protoDeviationCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Detail panel — everything about the selected protocol */}
          <Card title="Protocol Journey" className="min-w-0 flex-1">
            {!selectedProto && (
              <p className="py-4 text-center text-sm text-gray-400">Select a protocol to see its details.</p>
            )}

            {selectedProto && (() => {
              const proto = selectedProto;
              const trackingMatch = selectedTrackingMatch;
              const title = trackingMatch?.protocolTitle || proto.protocolCanonical;
              const docArtifact = trackingMatch?.relatedArtifact?.find((a) => a.type === 'documentation');
              const thumbnailUrl = docArtifact?.extension?.find((e) => e.url === 'http://openphc.org/fhir/thumbnail')?.valueCode;
              const journeySteps = proto.journey ?? [];
              const stepCount = stepRecordCount(trackingMatch);
              const protoDeviations = (deviations.data ?? []).filter((d) => d.protocolInstanceId === proto.protocolInstanceId);
              const protoOutbound = journeySteps.filter(isReferralInitiated);
              const protoInbound = journeySteps.filter(isReferralClosed);
              const hasReferralEvents = protoOutbound.length > 0 || protoInbound.length > 0;
              // One cycle of each step group at a time: the picked one, else the latest.
              const cycleView = showCycles(journeySteps, cycleSelection);
              const groupRows = cycleView.steps.filter((r) => r.group);
              const isCollapsed = (row: JourneyStep) => !!row.group && collapsedGroups.has(row.actionId);
              const toggleGroup = (row: JourneyStep) => setCollapsedGroups((current) => {
                const next = new Set(current);
                if (!next.delete(row.actionId)) next.add(row.actionId);
                return next;
              });
              const coversSeveralVisits = journeySteps.some((s) => (s.groupInstances?.length ?? 0) > 1);

              // The actions to mark with a deviation: the step that is late or missed, and the
              // prerequisites an out-of-order step skipped. Only deviations of step instances in the
              // cycles shown count.
              // Each step instance's deviation types, for its event's badges
              const deviationTypesByStepInstance = new Map<string, DeviationType[]>();
              for (const d of protoDeviations) {
                const types = deviationTypesByStepInstance.get(d.stepInstanceId) ?? [];
                if (!types.includes(d.deviationType)) types.push(d.deviationType);
                deviationTypesByStepInstance.set(d.stepInstanceId, types);
              }
              const deviationActionIds = new Set<string>();
              for (const d of protoDeviations) {
                if (!cycleView.isShown(d.stepInstanceId)) continue;
                if (d.deviationType === 'ORDER_VIOLATION' && d.metadata?.incompletePrerequisites) {
                  d.metadata.incompletePrerequisites.forEach((actionId) => deviationActionIds.add(actionId));
                }
                if ((d.deviationType === 'OVERDUE' || d.deviationType === 'MISSED') && d.actionId) {
                  deviationActionIds.add(d.actionId);
                }
              }

              return (
                <div>
                  {/* Header */}
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {thumbnailUrl && (
                        <a href={docArtifact?.url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                          <img
                            src={toDirectImageUrl(thumbnailUrl)}
                            alt={docArtifact?.display || 'Protocol thumbnail'}
                            className="h-10 w-10 rounded object-cover border border-gray-200"
                          />
                        </a>
                      )}
                      <StatusBadge
                        label={proto.status}
                        color={STATUS_COLORS[proto.status as ProtocolInstanceStatus] ?? { bg: 'bg-gray-100', text: 'text-gray-700' }}
                      />
                      <div className="min-w-0">
                        {docArtifact ? (
                          <a
                            href={docArtifact.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="truncate text-sm font-semibold text-blue-700 hover:underline"
                          >
                            {title}
                          </a>
                        ) : (
                          <p className="truncate text-sm font-semibold text-gray-900">{title}</p>
                        )}
                        <p className="truncate text-xs text-gray-500">
                          {proto.protocolCanonical}
                          {trackingMatch?.enrolledAt && <> · Enrolled: {formatDate(trackingMatch.enrolledAt)}</>}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-3">
                      {protoDeviations.length > 0 && (
                        <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                          {protoDeviations.length} deviation{protoDeviations.length > 1 ? 's' : ''}
                        </span>
                      )}
                      {stepCount && (
                        <span className="text-xs text-gray-500">
                          {stepCount.completed}/{stepCount.total} steps
                          {/* The journey shows one visit at a time; these counts cover them all. */}
                          {coversSeveralVisits && <> · all visits</>}
                        </span>
                      )}
                      <span className="text-xs font-medium text-gray-700">{formatPercentage(proto.complianceRate)}</span>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="mb-4 flex flex-wrap items-center gap-4 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-green-500" />
                      <span className="text-xs text-gray-600">Completed</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-blue-400" />
                      <span className="text-xs text-gray-600">Pending</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-2.5 w-2.5 rounded-full bg-red-500" />
                      <span className="text-xs text-gray-600">Deviation</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium bg-purple-100 text-purple-700">
                        Mandatory
                      </span>
                      <span className="text-xs text-gray-600">Required step (must)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ChevronDownIcon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                      <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Step group</span>
                      <span className="text-xs text-gray-600">
                        Steps that belong together, such as a visit. Collapse it to see a dot per step.
                      </span>
                    </div>
                  </div>

                  {deviations.isLoading && <div className="mb-3"><LoadingSpinner /></div>}
                  {deviations.error && <div className="mb-3"><ErrorAlert error={deviations.error} /></div>}

                  {groupRows.length > 0 && (
                    <div className="mb-2 flex justify-end gap-3 text-xs">
                      <button type="button" className="text-indigo-600 hover:underline" onClick={() => setCollapsedGroups(new Set())}>
                        Expand all
                      </button>
                      <button type="button" className="text-indigo-600 hover:underline"
                        onClick={() => setCollapsedGroups(new Set(groupRows.map((r) => r.actionId)))}>
                        Collapse all
                      </button>
                    </div>
                  )}
                  <div className="space-y-6">
                    <div className="space-y-0">
                      {cycleView.steps.map((step, i, arr) => {
                        const hasDeviation = deviationActionIds.has(step.actionId);
                        const isPending = step.status === 'NOT_STARTED' && !isUntriggered(step);
                        const displayStatus: JourneyDisplayStatus = hasDeviation && step.status !== 'COMPLETED'
                          ? 'DEVIATION'
                          : isPending ? 'PENDING' : step.status;
                        const info = JOURNEY_STATUS[displayStatus] ?? JOURNEY_STATUS.NOT_STARTED;
                        // An open group is in progress, not waiting to start
                        const statusLabel = step.group && displayStatus === 'PENDING' ? 'In progress' : info.label;
                        const depth = step.depth ?? 0;
                        const isSubStep = depth > 0;
                        const isDeviation = displayStatus === 'DEVIATION';
                        const isNotStarted = displayStatus === 'NOT_STARTED';
                        // The groups this row sits in: a group's steps follow it, one level deeper
                        const enclosing = enclosingGroups(arr, i);
                        const enclosingGroupDepths = enclosing.map((r) => r.depth ?? 0);
                        // A step of a collapsed group is hidden
                        if (enclosing.some(isCollapsed)) return null;
                        const collapsed = isCollapsed(step);
                        // A collapsed group shows its steps as small status dots, split by the groups nested in it
                        const dotSegments: { name: string | null; rows: JourneyStep[] }[] = [];
                        if (collapsed) {
                          const end = arr.findIndex((r, j) => j > i && (r.depth ?? 0) <= depth);
                          for (let j = i + 1; j < (end < 0 ? arr.length : end); j++) {
                            if (arr[j].group) continue;
                            // the outermost group between this one and the step, if any
                            const inner = enclosingGroups(arr, j).filter((g) => (g.depth ?? 0) > depth).pop();
                            const name = inner?.stepName ?? null;
                            const last = dotSegments[dotSegments.length - 1];
                            if (last && last.name === name) last.rows.push(arr[j]);
                            else dotSegments.push({ name, rows: [arr[j]] });
                          }
                        }
                        const groupInstance = step.group ? cycleView.shownInstances.get(step.actionId) : undefined;
                        // A step that received more than one event lists them under its row, on request
                        const events = stepEvents(step);
                        const eventListKey = `${proto.protocolInstanceId}:${step.actionId}`;
                        const eventListId = `events-${proto.protocolInstanceId}-${step.actionId}`;
                        const eventsOpen = !!events && openEventLists.has(eventListKey);

                        return (
                          <div
                            key={`${proto.protocolInstanceId}-j-${i}`}
                            className="relative flex gap-3 py-2.5"
                            style={{ paddingLeft: `${depth * 24}px` }}
                          >
                            {/* A line down the side of a group's steps, one per enclosing group: 2px wide, centred on the
                                group's 16px arrow (8px in), so it carries on the line drawn below that arrow */}
                            {enclosingGroupDepths.map((g) => (
                              <div
                                key={`rail-${g}`}
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-y-0 w-0.5 bg-indigo-200"
                                style={{ left: `${g * 24 + 7}px` }}
                              />
                            ))}
                            {step.group && !collapsed && (
                              // An open group's line: from below its arrow (10px padding + 2px + 16px arrow + 4px) to
                              // the bottom of its row, where its steps' line carries on
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute bottom-0 w-0.5 rounded-t bg-indigo-200"
                                style={{ left: `${depth * 24 + 7}px`, top: '32px' }}
                              />
                            )}
                            <div className="relative flex flex-col items-center">
                              {step.group ? (
                                // A group has no event of its own: an expand / collapse arrow, not a status dot
                                <button
                                    type="button"
                                    className="mt-0.5 flex items-center text-indigo-600 hover:text-indigo-800"
                                    aria-expanded={!collapsed}
                                    title={collapsed ? 'Show its steps' : 'Hide its steps'}
                                    onClick={() => toggleGroup(step)}
                                  >
                                    {collapsed
                                      ? <ChevronRightIcon className="h-4 w-4" />
                                      : <ChevronDownIcon className="h-4 w-4" />}
                                  </button>
                              ) : isNotStarted ? (
                                <div className="mt-1 h-3.5 w-3.5 rounded-full border-2 border-gray-300 bg-white" />
                              ) : (
                                <div className={`mt-1 ${isSubStep ? 'h-3 w-3' : 'h-3.5 w-3.5'} rounded-full ${info.dot}`} />
                              )}
                              {!(step.group && !collapsed) && i < arr.length - 1 && (
                                <div className="w-px flex-1 bg-gray-200" />
                              )}
                            </div>
                            <div className="relative min-w-0 pb-1 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className={`${
                                  step.group
                                    ? `text-sm font-bold uppercase tracking-wide ${isNotStarted ? 'text-gray-400' : 'text-indigo-700'}`
                                    : `${isSubStep ? 'text-sm' : 'text-base'} font-semibold ${isNotStarted ? 'text-gray-400' : 'text-gray-900'}`
                                }`}>{step.stepName}</p>
                                {/* A group's status is its chip below, not a badge */}
                                {!step.group && (
                                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${info.bg} ${info.text}`}>
                                    {statusLabel}
                                  </span>
                                )}
                                {step.group && (
                                  <button type="button" onClick={() => toggleGroup(step)}
                                    className="text-xs text-indigo-600 hover:underline">
                                    {collapsed ? `Show ${groupInstance?.totalSteps ?? ''} steps` : 'Hide steps'}
                                  </button>
                                )}
                                {dotSegments.length > 0 && (
                                  <span className="flex items-center gap-1" aria-label="Its steps">
                                    {dotSegments.map((seg, k) => (
                                      <span key={k} className="flex items-center gap-1">
                                        {k > 0 && <span aria-hidden="true" className="mx-0.5 h-3 w-px bg-gray-300" />}
                                        <span className={`flex items-center gap-1 ${seg.name ? 'rounded-full bg-indigo-50 px-1 py-0.5 ring-1 ring-inset ring-indigo-200' : ''}`}
                                          title={seg.name ?? undefined}>
                                          {seg.rows.map((r, m) => {
                                            const st = JOURNEY_STATUS[r.status as JourneyDisplayStatus] ?? JOURNEY_STATUS.NOT_STARTED;
                                            return (
                                              <span key={m} title={`${seg.name ? `${seg.name} › ` : ''}${r.stepName}: ${st.label}`}
                                                className={`h-2.5 w-2.5 rounded-full ${r.status === 'NOT_STARTED' ? 'border-2 border-gray-300 bg-white' : st.dot}`} />
                                            );
                                          })}
                                        </span>
                                      </span>
                                    ))}
                                  </span>
                                )}
                                {step.requiredBehavior === 'must' && (
                                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium bg-purple-100 text-purple-700">
                                    Mandatory
                                  </span>
                                )}

                                {events ? (
                                  <button
                                    type="button"
                                    aria-expanded={eventsOpen}
                                    aria-controls={eventsOpen ? eventListId : undefined}
                                    title={eventsOpen ? 'Hide its events' : 'This step received more than one event: show each'}
                                    onClick={() => toggleEventList(eventListKey)}
                                    className="inline-flex items-center gap-0.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 hover:bg-gray-200"
                                  >
                                    {events.events.length} events
                                    {eventsOpen
                                      ? <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5" />
                                      : <ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5" />}
                                  </button>
                                ) : !step.group && step.completionCount > 1 && (
                                  // An API without instances gives only the count
                                  <span className="text-xs text-gray-500" title="This step received more than one event">
                                    {step.completionCount} events
                                  </span>
                                )}
                              </div>
                              {step.group && (cycleView.offeredInstances.get(step.actionId)?.length ?? 0) > 0 && (
                                <GroupInstanceList
                                  instances={cycleView.offeredInstances.get(step.actionId)!}
                                  shownInstanceId={cycleView.shownInstances.get(step.actionId)?.groupInstanceId ?? null}
                                  onShow={(groupInstanceId) =>
                                    setCycleSelection((current) => ({ ...current, [step.actionId]: groupInstanceId }))}
                                />
                              )}
                              {/* With its events open, they say all this, event by event */}
                              {!step.group && !eventsOpen && <div className="mt-1 flex flex-wrap items-center gap-2">
                                {step.dueDate && (step.status === 'MISSED' || step.status === 'OVERDUE' || isPending) && (
                                  <span className="text-xs text-gray-500">Due: {formatDate(step.dueDate)}</span>
                                )}
                                {(step.status === 'OVERDUE' || step.status === 'MISSED') && (
                                  <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold text-red-700 bg-red-100">
                                    SLA BREACHED
                                  </span>
                                )}
                                {step.effectiveDateTime && (
                                  <span className="text-xs text-gray-500">{formatDateTime(step.effectiveDateTime)}</span>
                                )}
                                {step.stepStatus === 'COMPLETED' && (step.slaStatus === 'OVERDUE' || step.slaStatus === 'MISSED') && (
                                  <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold text-amber-700 bg-amber-100">
                                    LATE
                                  </span>
                                )}
                                {step.stepStatus === 'COMPLETED' && step.slaStatus === 'MET' && (
                                  <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold text-green-700 bg-green-100">
                                    ON TIME
                                  </span>
                                )}
                                {step.source && (
                                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${getSourceColor(step.source)}`}>
                                    {getSourceLabel(step.source)}
                                  </span>
                                )}
                                {step.practitioner && (
                                  <span className="text-xs text-gray-500">Practitioner: {step.practitioner}</span>
                                )}
                                {(step.facilityName || step.facilityId) && (
                                  <span className="text-xs text-gray-500">Facility: {step.facilityName
                                    ? facilityLabel(step.facilityId ?? '', step.facilityName, !!step.facilityId && isDuplicateName(step.facilityName))
                                    : step.facilityId}</span>
                                )}
                              </div>}
                              {isDeviation && step.description && (
                                <p className="mt-1 text-xs text-red-600">{step.description}</p>
                              )}
                              {events && eventsOpen && (
                                <StepEventList id={eventListId} stepEvents={events} deviationTypes={deviationTypesByStepInstance} isDuplicateName={isDuplicateName} />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="border-t border-gray-200 pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-gray-200">
                        <div className="md:pr-4">
                          <h4 className="mb-2 text-xs font-semibold uppercase text-gray-500">Deviations</h4>
                          {protoDeviations.length > 0 ? (
                            <div className="space-y-2">
                              {protoDeviations.map((d) => {
                                const visit = groupPathLabel(d.groupPath);
                                const shown = cycleView.isShown(d.stepInstanceId);
                                return (
                                  <div key={`dev-${d.deviationId}`} className="rounded-lg border border-gray-200 p-3">
                                    <span className={`text-xs font-bold ${d.deviationType === 'OVERDUE' ? 'text-amber-600' : d.deviationType === 'ORDER_VIOLATION' ? 'text-purple-600' : 'text-red-600'}`}>
                                      {d.deviationType === 'OVERDUE' ? '⚠' : d.deviationType === 'ORDER_VIOLATION' ? '🔀' : '🔴'} {d.deviationType}
                                    </span>
                                    <p className="mt-1 text-sm font-medium text-gray-900">{d.description || d.stepName || d.actionId || 'Unknown Step'}</p>
                                    {visit && (
                                      <p className="text-xs text-gray-600">
                                        In {visit}
                                        {shown ? (
                                          <span className="ml-1 text-gray-400">· shown above</span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setCycleSelection((current) => ({ ...current, ...selectionFor(d.groupPath) }))}
                                            className="ml-1 text-blue-600 hover:text-blue-700 hover:underline"
                                          >
                                            · Show this visit
                                          </button>
                                        )}
                                      </p>
                                    )}
                                    <p className="text-xs text-gray-500">Occurred: {formatDate(d.occurredAt ?? d.detectedAt)}</p>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="py-3 text-center text-xs text-gray-400">No deviations found.</p>
                          )}
                        </div>

                        <div className="mt-4 md:mt-0 md:pl-4">
                          <h4 className="mb-2 text-xs font-semibold uppercase text-gray-500">Intelligence Alerts</h4>
                          <p className="py-3 text-center text-xs text-gray-400">No alerts found.</p>
                        </div>
                      </div>
                    </div>

                    {hasReferralEvents && (
                      <div className="border-t border-gray-200 pt-4">
                        <h4 className="mb-2 text-xs font-semibold uppercase text-gray-500">Referral Events</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-gray-200">
                          <div className="md:pr-4">
                            <ReferralTable title="Initiated" steps={protoOutbound} emptyLabel="No referral initiated." />
                          </div>
                          <div className="mt-4 md:mt-0 md:pl-4">
                            <ReferralTable title="Closed" steps={protoInbound} emptyLabel="No referral closure." />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="border-t border-gray-200 pt-4">
                      <button
                        type="button"
                        onClick={() => setShowStepDetails((prev) => !prev)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-left hover:bg-gray-100"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-gray-600">
                          <svg
                            className={`h-3.5 w-3.5 flex-shrink-0 text-gray-500 transition-transform ${showStepDetails ? 'rotate-90' : ''}`}
                            fill="none" viewBox="0 0 24 24" stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                          Step Details
                        </span>
                        <span className="text-[11px] font-normal normal-case text-gray-400">
                          {showStepDetails ? 'Hide' : 'Show'} raw step-level data
                        </span>
                      </button>
                      {showStepDetails && detail.isLoading && <div className="mt-2"><LoadingSpinner /></div>}
                      {showStepDetails && detail.error && <div className="mt-2"><ErrorAlert error={detail.error} /></div>}
                      {showStepDetails && detail.data && detail.data.protocolInstanceId === proto.protocolInstanceId && (
                        <div className="mt-2 overflow-x-auto">
                          <table className="min-w-full text-sm">
                            <thead>
                              <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
                                <th className="pb-2 pr-4"><HeaderWithInfo label="Action" info={COLUMN_INFO.stepDetails.action} /></th>
                                <th className="pb-2 pr-4"><HeaderWithInfo label="Visit" info={COLUMN_INFO.stepDetails.visit} /></th>
                                <th className="pb-2 pr-4"><HeaderWithInfo label="State" info={COLUMN_INFO.stepDetails.state} /></th>
                                <th className="pb-2 pr-4"><HeaderWithInfo label="Due Date" info={COLUMN_INFO.stepDetails.dueDate} /></th>
                                <th className="pb-2 pr-4"><HeaderWithInfo label="Completed" info={COLUMN_INFO.stepDetails.completed} /></th>
                                <th className="pb-2"><HeaderWithInfo label="Source" info={COLUMN_INFO.stepDetails.source} /></th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {detail.data.steps.map((s) => (
                                <tr key={s.stepInstanceId} className="hover:bg-gray-50">
                                  <td className="py-2 pr-4 font-medium text-gray-900">{s.actionId}</td>
                                  <td className="py-2 pr-4 text-gray-600">{groupPathLabel(s.groupPath) || '—'}</td>
                                  <td className="py-2 pr-4">
                                    <StatusBadge label={stepDisplayStatus(s)} color={STATE_COLORS[stepDisplayStatus(s)]} />
                                  </td>
                                  <td className="py-2 pr-4 text-gray-600">{s.dueDate ? formatDate(s.dueDate) : '—'}</td>
                                  <td className="py-2 pr-4 text-gray-600">{s.completedAt ? formatDateTime(s.completedAt) : '—'}</td>
                                  <td className="py-2 text-gray-600">{s.completedBySource || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </Card>
        </div>
      )}
    </>
  );
}

/** The step-group rows that enclose row i of a journey: a group's steps follow its row with a greater depth. */
function enclosingGroups<T extends { group?: boolean; depth?: number }>(rows: T[], i: number): T[] {
  const groups: T[] = [];
  let level = rows[i].depth ?? 0;
  for (let j = i - 1; j >= 0 && level > 0; j--) {
    const d = rows[j].depth ?? 0;
    if (d < level) {
      if (rows[j].group) groups.push(rows[j]);
      level = d;
    }
  }
  return groups;
}

