/**
 * What each compliance figure means, in one place, so every page explains a figure the same way.
 * A facility's figures cover the patients enrolled in the period whose events carried its facility
 * ID; a patient seen under two facility IDs counts under both.
 */
export const METRIC_DEFINITIONS = {
  facilityTrackedPatients:
    'Patients enrolled in the period whose events carried this facility ID. A patient seen under two facility IDs counts under both.',
  stepCompliance:
    "Steps completed with no deviation (not overdue, missed or out of order), out of all steps of the facility's tracked patients. A facility with no steps has no score (—).",
  stepComplianceBand: (band: string) =>
    `Facilities whose step compliance is ${band}: steps completed with no deviation, out of all steps of their tracked patients. Out of the facilities with steps to score.`,
  practitionerStepCompliance:
    "Steps completed with no deviation (not overdue, missed or out of order), out of all steps of the patients this practitioner saw, for their enrolments in the period. A practitioner with no steps has no score (—).",
  practitionerStepComplianceBand: (band: string) =>
    `Practitioners whose step compliance is ${band}: steps completed with no deviation, out of all steps of the patients they saw. Out of the practitioners with steps to score.`,
  practitionerSteps:
    'Steps completed with no deviation / all steps of the patients this practitioner saw.',
  patientCompliance:
    'Tracked patients with no deviation (overdue, missed or order violation), out of all tracked patients under this protocol.',
  onTrackRate:
    'Tracked patients with no step still outstanding past its due date, out of all tracked patients of the facility.',
} as const;

const FACILITY_NAME =
  'The facility name from the facility table, or from its events. Its ID shows when another facility ID has the same name.';
const DEVIATION_TYPES = 'Overdue, missed or order violation.';

/** What each table column shows, by page and table, for the "i" beside its header. */
export const COLUMN_INFO = {
  dashboardFacilityRow: {
    events: 'Events that carried this facility ID and reached the matcher, with their clinical time in the period. Duplicates are left out.',
  },
  facilityRanking: {
    rank: 'Position by the measure chosen above; sorted by facility name, the position by step compliance. A facility with no score, or an inactive one, has no rank (—).',
    facility: FACILITY_NAME,
    deviations: "Deviations (overdue, missed or order violation) of the facility's tracked patients.",
    outboundEvents: "Referral steps completed in the period by the facility's tracked patients: referrals sent out.",
    inboundEvents: "Referral acknowledgement steps completed in the period by the facility's tracked patients: referrals acknowledged.",
    status: 'Active: the facility has events or protocol steps in the period. Inactive: neither.',
  },
  facilityHotspots: {
    facility: FACILITY_NAME,
    total: 'Tracked patients with at least one step: enrolled in the period, with events that carried this facility ID.',
    onTrack: 'Tracked patients with no step still open past its due date.',
    overdueOrMissed: 'Tracked patients with at least one step still open past its due date (overdue or missed).',
  },
  practitionerRanking: {
    rank: 'Position by the measure chosen above; sorted by practitioner name, the position by step compliance. A practitioner with no score has no rank (—).',
    practitioner: 'The practitioner named on the events.',
    facility: 'The facility ID on the first of this practitioner\'s events that carries one.',
    patients: 'Patients with at least one event in the period that names this practitioner.',
  },
  deviationsByStep: {
    action: 'The protocol step the deviations are on.',
    total: 'Deviations on this step that occurred in the period.',
    overdue: 'The step passed its due date before it was recorded.',
    missed: 'The step was still not recorded at the end of its allowed window (due date plus tolerance).',
    orderViolation: 'The step was recorded before a step that must come first.',
  },
  deviationList: {
    patient: 'The patient. Opens their journey at this visit.',
    action: 'The protocol step that has the deviation.',
    visit: 'The visit (step group) the step belongs to; — when it belongs to none.',
    type: DEVIATION_TYPES,
    facility: "The facility ID of the patient's latest event.",
    occurred: 'When the deviation happened, in clinical time: the due date (overdue), the end of the allowed window (missed) or when the step was recorded (order violation).',
  },
  eventsByFacility: {
    facility: FACILITY_NAME,
    totalEvents: 'Events that carried this facility ID and reached the matcher, with their clinical time in the period. Duplicates are left out.',
    resourceTypes: 'The same events by FHIR resource type.',
  },
  eventsByPractitioner: {
    practitioner: "The practitioner's ID from the events.",
    displayName: "The practitioner's name as given on the events; — when none is given.",
    facility: 'The facility ID on the first of their events that carries one.',
    totalEvents: 'Events in the period that name this practitioner.',
  },
  eventsBySource: {
    source: 'The system that sent the events.',
    totalEvents: 'Every event received from this source with its clinical time in the period, whatever its status.',
    byStatus: 'The same events by processing status, such as accepted, rejected or duplicate.',
  },
  ingestionSources: {
    source: 'The system that sent the events.',
    accept: "Share of the source's events received in the period that were accepted.",
    reject: "Share of the source's events received in the period that were rejected.",
  },
  intelligenceAdaptors: {
    adaptor: 'A receiver adaptor registered with CCE.',
    status: "The adaptor's registered status.",
    destinations: 'The destinations mapped to this adaptor.',
  },
  intelligenceActions: {
    order: 'The order of the action in the protocol.',
    action: 'A protocol action that fires an intelligence event.',
    trigger: 'The title of the protocol action this intelligence event is defined on.',
    parentStep: 'The step or group this action sits under; — at the top level.',
  },
  patientList: {
    patientId: "The patient's ID. Opens their journey.",
    category: 'Compliant: no deviation and no step still open past its due date. Non-compliant: otherwise.',
    rate: "Steps completed (on time or late), out of all of this enrolment's steps.",
    steps: "Completed steps / all of this enrolment's steps.",
    deviations: 'Deviations of this enrolment.',
  },
  stepEvents: {
    when: 'The clinical time of the event.',
    source: 'The system that sent the event.',
    practitioner: 'The practitioner named on the event.',
    facility: 'The facility ID the event carried.',
    sla: "Whether the event met the step's deadline; — when it was not judged.",
    deviation: "The step's deviations shown for this event; None when its SLA was judged and met.",
  },
  referrals: {
    step: 'The referral step.',
    source: 'The system that sent the referral event.',
    facility: 'The facility ID the referral event carried.',
    date: 'The clinical time of the referral event.',
  },
  stepDetails: {
    action: "The step's action ID in the protocol.",
    visit: 'The visit (step group) the step belongs to; — when it belongs to none.',
    state: "The step's status.",
    dueDate: 'When the step is due.',
    completed: 'When the step was recorded as done.',
    source: 'The system whose event completed the step.',
  },
  protocolSteps: {
    action: 'The protocol step.',
    patientsCompleted: 'Patients who completed the step at least once, of the patients who have it. A patient counts once, however many visits they had.',
    rate: 'Patients who completed the step, out of the patients who have it.',
    visitsCompleted: 'Step instances completed, of all of them. A step in a step group that repeats, such as one visit per day, has one per visit, so this shows how often it is done per visit.',
    onTime: 'Patients who completed the step by its due date at least once.',
    late: 'Patients who completed the step after its due date at least once.',
    avgVsDue: 'Average of completion date minus due date, for completed steps that have a due date.',
  },
  protocolGroups: {
    group: 'A step group of the protocol, such as a visit.',
    patients: 'Patients the group opened for.',
    instances: 'Each time the group opened for a patient, such as each visit. A group inside another group opens once per instance of its parent.',
    completed: 'Instances with every step in them so far done, including the steps of the groups inside them, or that the Matcher recorded as complete.',
    rate: 'Completed instances, out of all instances.',
  },
  ccnDeviationList: {
    patient: 'The patient with the deviation.',
    reason: 'Why the deviation was raised.',
  },
  ccnDisputes: {
    id: "The dispute's ID.",
    patient: 'The patient whose deviation is disputed.',
    action: 'The protocol step of the disputed deviation.',
    type: 'Overdue or missed.',
    facility: 'The facility named on the dispute.',
    raised: 'When the dispute was raised.',
    status: 'Where the dispute stands.',
  },
} as const;
