# UI Pages & Wireframes

> **CCE Insights UI** — Page-by-page design reference with ASCII wireframes  
> Each page maps to one or more Insights Service API endpoints. Compliance categories are binary: **Compliant** (`on_track`) and **Non-Compliant** (`non_compliant`).
> Default date range: **90 days** (`VITE_DEFAULT_DATE_RANGE_DAYS`).
>
> **Global County and Facility filters.** The sticky header holds **County**, **Facility** and the date range, and every
> page follows them; the pages have no facility dropdowns of their own. Both are searchable lists. County
> (`CountyFilter.tsx`, from `/lookups/counties`; hidden when no facility has a county) keeps the facilities of that county;
> its **No county** option (sent as `county=__none__`) keeps the facilities without one, and is offered when any has none. Facility
> (`FacilityFilter.tsx`, from `/lookups/facilities`) is a searchable list (name or ID) of the facilities that have sent
> events, narrowed to the chosen county; it scopes to one facility ID. Changing the county clears the facility. Both live in
> `FilterContext` and the URL (`?county=…&facilityId=…`), and `useGlobalFilters()` hands them to every API call, which sends
> them as `county` and `facilityId` (the service's `api-reference.md`, "The global Facility and County filters"). The
> Facility Ranking and Non-Compliant Hotspots keep each facility's overall rank under a filter. Paged tables go back to their
> first page when either filter changes (`useResetOnScopeChange`).
>
> **Facility names that repeat.** Wherever a facility is named (tables, lists, the patient timeline, the header's Facility
> filter), its ID is added only when another facility has the same name (case and spaces ignored): beneath the name in
> tables, lists and the Facility filter's list, in brackets in dropdowns, the Facility filter's button and inline text, and after the county in the Facility Ranking and
> Non-Compliant Hotspots (`Embu County · <ID>`; the hotspots API gives the county as `districtName`). A unique name is shown alone. Duplicates are found across the facility lookup and the rows on the
> page (`useIsDuplicateFacilityName`, `FacilityName`).
>
> **Column definitions.** Every table column header carries an "i" that shows what the column counts on hover or focus
> (`HeaderWithInfo`, `components/shared/InfoTip.tsx`). The text lives in `utils/metricDefinitions.ts`: `COLUMN_INFO`
> per table and `METRIC_DEFINITIONS` for the compliance measures, which the metric cards use as their descriptions too.
> The tooltip is drawn on `document.body`, so a scrolling table does not clip it.
>
> **Two compliance measures.** The UI names them apart:
> - **Patient Compliance**: tracked patients with no deviation (overdue, missed or order violation), out of all tracked patients.
> - **Step Compliance**: steps completed with no deviation, out of all steps. Used by the facility and practitioner rankings
>   and the dashboard's facility and practitioner bands. A facility or practitioner with no steps has no score: it shows "—",
>   has no rank when ranked by step compliance, and is left out of the bands and of the dashboard's top and bottom 3.

---

## Table of Contents

1. [Dashboard](#1-dashboard)
2. [Compliance Overview](#2-compliance-overview)
3. [Protocol Analytics](#3-protocol-analytics)
4. [Patient List](#4-patient-list)
5. [Patient Detail](#5-patient-detail)
6. [Deviations](#6-deviations)
7. [Event Volume](#7-event-volume)
8. [Source Comparison](#8-source-comparison)
9. [Facility Analytics](#9-facility-analytics)
10. [Practitioner Analytics](#10-practitioner-analytics)
11. [Intelligence](#11-intelligence)
12. [Ingestion Pipeline](#12-ingestion-pipeline)
13. [Exports](#13-exports)
14. [Shared Components](#14-shared-components)

---

## 1. Dashboard

**Route:** `/`  
**Purpose:** Landing page — high-level operational metrics, trend snapshots. Default 180-day date range.

### APIs Used

| Endpoint | Purpose |
|----------|---------|  
| `GET /v1/insights/dashboard/overview` | Summary metrics (events, deviations, etc.) |
| `GET /v1/insights/dashboard/compliance-summary` | Patient/facility/practitioner compliance |
| `GET /v1/insights/dashboard/handoffs` | Referral hand-off deviations (polled, `VITE_HANDOFF_POLLING_INTERVAL`) |
| `GET /v1/insights/deviations/trends` | Deviation trend sparkline |
| `GET /v1/insights/events/trends` | Event volume trend sparkline |
| `GET /v1/insights/lookups/protocols` | Protocol list for selectors |
| `GET /v1/insights/lookups/facilities` | Facility list (ID and name) for facility selectors |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ┌──────────┐                                                                 │
│ │ CCE      │  Dashboard                              [📅 180 days ▼]        │
│ │ Insights │                                                                 │
│ ├──────────┤  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐   │
│ │          │  │ Tracked    │ │ Compliant  │ │ Non-Compl. │ │ Active     │   │
│ │ Dashboard│  │ Cohort     │ │ Care       │ │ Care       │ │ Protocols  │   │
│ │ ● Dash   │  │   248      │ │ Journeys   │ │ Journeys   │ │    3       │   │
│ │          │  │            │ │    180     │ │    68      │ │            │   │
│ │Compliance│  └────────────┘ └────────────┘ └────────────┘ └────────────┘   │
│ │Facilities│                                                                 │
│ │Practition│  ┌─────────────────────────────┐ ┌─────────────────────────┐   │
│ │Deviations│  │ Deviation Trends            │ │ Event Volume            │   │
│ │Intelligen│  │                             │ │                         │   │
│ │ Patients │  │   ╱╲    ╱╲                  │ │   ▄▄▆▆██▇▇▆▆▄▄██▆▆    │   │
│ │ Events   │  │  ╱  ╲──╱  ╲──╱╲            │ │   Encounter ■           │   │
│ │ Ingestion│  │ ╱              ╲           │ │   Observation ■         │   │
│ │ Exports  │  │ overdue ── missed ──       │ │   Condition ■           │   │
│ │          │  └─────────────────────────────┘ └─────────────────────────┘   │
│ └──────────┘                                                                 │
└──────────────────────────────────────────────────────────────────────────────┘
```

### MetricCard Details

| Card | Value Source | Description |
|------|-------------|-------------|
| Tracked Cohort | `dashboard/compliance-summary → patients.trackedPatients` | Total patients enrolled |
| Compliant Care Journeys | `patients.compliantPatients` | No active deviations |
| Non-Compliant Care Journeys | `patients.nonCompliantPatients` | Has active deviations |
| Patient Compliance | `patients.complianceRate` | Tracked patients with no deviation, out of all tracked patients |

**Facility and practitioner rows** — Tracked Facilities / Tracked Practitioners, then the facilities or practitioners with
step compliance above 90%, between 75% and 90%, and below 75%, each out of `scoredFacilities` / `scoredPractitioners` (the
ones with steps to score). **Top 3 / Bottom 3 Facilities** are by step compliance, among scored facilities only; each row
shows Tracked Patients and Events, with an "i" on each.

**Referral Hand-off Deviations row** (`components/shared/HandoffMetrics.tsx`, hook `useDashboardHandoffs`): one `MetricCard` per hand-off returned by `dashboard/handoffs`, in the order configured in the service (`cce.insights.handoffs.items`). The service returns only the numbers and each hand-off's `key`; the card's name and ⓘ text are in the UI, in `HANDOFF_CARDS` (keyed by `key`), like the other cards' titles. A key with no entry shows the key itself. Refreshes every `VITE_HANDOFF_POLLING_INTERVAL` ms (default 10 s), so a deviation shows shortly after the event that caused it. Grid: 1 column, 2 from `sm`, 3 from `lg`, 5 from `xl`.

| Card part | Value Source | Description |
|-----------|-------------|-------------|
| Title | `HANDOFF_CARDS[key].title` | e.g. "Delayed ECG Reviews" |
| Value | `deviations` | Hand-offs completed late or still overdue |
| Denominator | `total - pending` | Hand-offs due (judged) in the range |
| Subtitle | `100 - deviationRate` | "N% on time"; "None due yet" when nothing is due |
| ⓘ tooltip | `HANDOFF_CARDS[key].description` | What the hand-off is |
| Background | | Red when `deviations > 0`, green when hand-offs are due and none deviated |

---

## 2. Compliance Overview

**Route:** `/compliance`  
**Purpose:** Protocol and facility compliance summaries. Entry point to protocol analytics and patient lists.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/protocols/{id}/compliance-summary` | Protocol-level compliance metrics |
| `GET /v1/insights/facilities/{id}/compliance-summary` | Facility-level compliance metrics |
| `GET /v1/insights/protocols/{id}/patients` | Patient list by compliance status |

The page has no facility dropdown: it follows the header's County and Facility filters. With a facility chosen, the
summary counts every patient with an event from that facility ID, so it matches the facility's row in the Facility Ranking
(see the service's `api-reference.md`, "Which facility a patient counts under"); with a county, the patients seen at any
of its facilities, each once. A patient with no steps yet shows Steps `0/0`.

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Compliance Overview              [📅 180 days ▼]                 │
│         │                                                                    │
│         │  Select Protocol: [ANC High-Risk v2.1              ▼]             │
│         │                                                                    │
│         │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐         │
│         │  │ Enrolled │ │Compliance│ │ Active   │ │ Deviations   │         │
│         │  │   248    │ │   72%    │ │   180    │ │    270       │         │
│         │  └──────────┘ └──────────┘ └──────────┘ └──────────────┘         │
│         │                                                                    │
│         │  ┌─ Transactions · mandatory steps ─────────────────────────────┐ │
│         │  │ Total Steps │ Completed │ Not Started │ Overdue │ Missed │ Not Yet Judged │
│         │  └──────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ SERVICE WORKFLOW COMPLIANCE (vertical timeline) ────────────┐  │
│         │  │                                                              │  │
│         │  │  ⬤───┌──────────────────────────────────────────────┐       │  │
│         │  │  │   │ 🟢 ANC Visit 1                    92%       │ light │  │
│         │  │  │   │ ████████████████████████████████░░       │ card  │  │
│         │  │  │   │ 210 of 228 completed · 18 missing       │ bg-   │  │
│         │  │  │   │                                              │ white │  │
│         │  │  │   │ Sub-actions (node timeline):                 │shadow │  │
│         │  │  │   │   ● 88% — Weight measurement                 │       │  │
│         │  │  │   │   │                                          │       │  │
│         │  │  │   │   ● 92% — Blood pressure check               │       │  │
│         │  │  │   │   │                                          │       │  │
│         │  │  │   │   ● 85% — Urine analysis                     │       │  │
│         │  │  │   └──────────────────────────────────────────────┘       │  │
│         │  │  │                                                        │  │
│         │  │  ⬤───┌──────────────────────────────────────────────┐       │  │
│         │  │  │   │ 🟡 ANC Visit 2                    65%       │       │  │
│         │  │  │   │ ████████████████████░░░░░░░░░░░░       │       │  │
│         │  │  │   │ 136 of 210 completed · 74 missing       │       │  │
│         │  │  │   └──────────────────────────────────────────────┘       │  │
│         │  │                                                              │  │
│         │  └──────────────────────────────────────────────────────────────┘  │
│         │                                                                    │
│         │  ┌─ Patient Compliance ──────────────────────────────────────────┐ │
│         │  │ Filter: [Compliant] [Non-Compliant]                          │ │
│         │  │                                                               │ │
│         │  │ Patient ID        │ Status        │ Rate │ Steps │ Deviat.   │ │
│         │  │ 260225-0002-5501  │ 🟢 Compliant  │ 85%  │ 5/6   │ 0         │ │
│         │  │ 260310-0008-4421  │ 🔴 Non-Compl. │ 25%  │ 1/4   │ 3         │ │
│         │  │                                 ◀ 1 of 5 ▶                   │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Key Interactions

| Action | Behavior |
|--------|----------|
| Select protocol from dropdown | Fetch compliance summary + step analytics + action order |
| Click "View Protocol Analytics →" | Navigate to `/compliance/protocols/{id}` |
| Click patient row | Navigate to `/compliance/patients/{patientId}` |
| Switch compliance filter tabs | Re-query patient list with `status` parameter |

**Transactions cards count mandatory steps only** (`stepMetrics`, whose counts the service takes
from `required_behavior = 'must'` steps). An optional step has no SLA and is made only when recorded,
so it would always read Completed and Not Yet Judged. The header reads "Transactions · mandatory
steps". The Total Steps card has "+ N optional steps recorded" under its bar, from
`stepMetrics.optionalRecorded`, shown only when N > 0 (as Completed has On Time / Late).

**Step groups in the Service Workflow Compliance tree** (`buildWorkflowTree`). A step group, such as
a visit, has no step data of its own. It shows as a container (`group: true` in the action order)
whenever a step inside it, at any depth, has data:
- A group inside a group, such as a consultation inside a visit, is nested inside it. It is not shown
  as a second card beside it, and its steps are not lifted to the top level.
- Its children are listed as **Steps (n)**. A step's children are **Sub-actions (n)**. `n` counts
  every step below, at any depth; a group inside it is not counted.
- Its header shows its own figures from step analytics `groups[]`: how often it opened, for how many
  patients, and how many of those had every step so far done. For example: `step group · 150 opened
  for 105 patients · 40% completed (60/150)`. Against an API without `groups[]`, it shows only
  "step group".
- A step inside a group, at any depth, can repeat once per visit. So it is measured per time it was
  expected (`completedStepInstanceCount / stepInstanceCount`), with its patients alongside:
  `30/150 times · 21/105 patients`. A step outside every group is measured per patient, against the
  patients who completed the step before it, as before: `50 of 105 patients completed`. Every count
  shows its unit.
- A step with no data is still left out. A step below it hangs on its nearest shown ancestor: a step
  with data, or a group. A protocol without groups, such as Kenya SHA, shows as before.
- **Optional steps.** Only a mandatory step (`requiredBehavior: must`) has an SLA and is expected of
  every patient. Any other step, `could` or with no `requiredBehavior`, gets a step instance only
  when it is recorded, so a rate would always read 100%. It shows an **Optional** tag, a hollow grey
  dot and how often it was recorded, in and outside a group alike: its completed step instances and
  its patients, `Recorded 60 times · 43 patients` (`1 time · 1 patient` in the singular). Each event
  for a step makes a step instance of its own (the matcher completes an open instance of the step, and
  with none open creates one), so a second event for the same patient is a second time. The patient's
  timeline shows such a step as "2 events". It has no rate, no bar and no "missing". The section header says
  "Optional steps have no SLA: they show how often they were recorded."

Example, the Rwanda outpatient protocol:

```
● Registration                                    48%
    50 of 105 patients completed · 55 missing
● Outpatient Visit   step group · 150 opened for 105 patients · 40% completed (60/150)
    STEPS (10)
    ● Patient Visit                  100%  140/140 times · 97/97 patients
    ● Vitals Recording                20%  30/150 times · 21/105 patients
    ○ Clinical Consultation  step group · 120 opened for 83 patients · 75% completed (90/120)
        STEPS (8)
        ● Clinical Consultation      83%  100/120 times · 73/83 patients
        ○ Chief Complaints  Optional     Recorded 60 times · 43 patients
        ● History of Present Illness 100% 12/12 times · 9/9 patients
        ● Laboratory Order          100%  40/40 times · 31/31 patients
            ● Laboratory Results     56%  14/25 times · 12/20 patients
        ● Clinical Diagnosis         32%  38/118 times · 27/82 patients
        ● Treatment Prescription    100%  30/30 times · 23/23 patients
        ● Referral                  100%  18/18 times · 15/15 patients
```

---

## 3. Protocol Analytics

**Route:** `/compliance/protocols/:protocolDefinitionId`  
**Purpose:** Deep-dive protocol performance — step-level analytics, completion funnel, outcome distribution, enrollment trends.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/protocols/{id}/step-analytics` | Per-step completion rates, timeliness |
| `GET /v1/insights/protocols/{id}/completion-funnel` | Drop-off at each step |
| `GET /v1/insights/protocols/{id}/outcome-distribution` | Terminal status breakdown |
| `GET /v1/insights/protocols/{id}/enrollment-trends` | Enrollments over time |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  ANC High-Risk Monitoring v2.1 — Protocol Analytics               │
│         │  ← Back to Compliance                                              │
│         │                                                                    │
│         │  ┌─ Step Analytics ──────────────────────────────────────────────┐ │
│         │  │ Action       │ Completed │ Rate  │ On Time │ Late │ vs Due   │ │
│         │  │ anc-visit-1  │ 210/248   │ 85%   │ 145     │ 25   │ 1.2      │ │
│         │  │ anc-visit-2  │ 160/248   │ 65%   │ 100     │ 45   │ 3.8      │ │
│         │  │ anc-visit-3  │ 105/248   │ 42%   │  60     │ 30   │ 5.1      │ │
│         │  │ lab-result   │  95/248   │ 38%   │  50     │ 35   │ 6.2      │ │
│         │  └──────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Completion Funnel ───────────┐ ┌─ Outcome Distribution ─────┐ │
│         │  │                               │ │                            │ │
│         │  │ ████████████████████████ 248  │ │        ┌─────────┐        │ │
│         │  │ enrollment (97%)              │ │       ╱  Active   ╲       │ │
│         │  │                               │ │      │   72.6%    │      │ │
│         │  │ ████████████████████  240     │ │       ╲           ╱       │ │
│         │  │ anc-visit-1 (88%)             │ │  Compl─┤         ├─Withd  │ │
│         │  │                               │ │  21.0% │         │ 3.2%  │ │
│         │  │ ██████████████  210           │ │        └─────────┘        │ │
│         │  │ anc-visit-2 (76%)             │ │        Expired 3.2%       │ │
│         │  │                               │ │                            │ │
│         │  │ ██████████  160               │ └────────────────────────────┘ │
│         │  │ anc-visit-3 (66%)             │                                │
│         │  │                               │                                │
│         │  └───────────────────────────────┘                                │
│         │                                                                    │
│         │  ┌─ Enrollment Trends ───────────────────────────────────────────┐ │
│         │  │ Interval: [Daily] [Weekly •] [Monthly]                       │ │
│         │  │                                                               │ │
│         │  │  30│       ●                                                  │ │
│         │  │  25│     ●   ╲                                                │ │
│         │  │  20│ ●─●     ●──●──●                                         │ │
│         │  │  15│                  ╲──●                                     │ │
│         │  │  10│                                                          │ │
│         │  │    └──────────────────────────                                │ │
│         │  │    Jan 6  Jan 13  Jan 20  Jan 27  Feb 3                      │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Step Analytics Table Columns

| Column | Source | Notes |
|--------|--------|-------|
| Action | `actionId` | Step name from PlanDefinition |
| Completed | `completedCount / totalInstances` | Ratio |
| Rate | `completionRate` (0–1 fraction) | Percentage bar, `formatRate` (×100) |
| On Time | `timelinessDistribution.completedOnTime` | Count (completed + SLA met) |
| Late | `timelinessDistribution.completedLate` | Count (completed + SLA overdue/missed), highlighted amber |
| Avg vs Due | `avgDaysToComplete` | Average of `completed_at − due_date` in days, shown as "N d early" / "N d late" (negative = before the due date) |
| Median | `medianDaysToComplete` | Median days (tooltip) |

The table shows two counts for each step:
- **Patients Completed** (`completedCount / totalInstances`) counts patients. A patient counts once,
  however many visits they had.
- **Visits Completed** (`completedStepInstanceCount / stepInstanceCount`) counts step instances. A step
  in a step group that repeats, such as one visit per day, has one per visit. So this shows how often
  it is done per visit. A patient who did vitals in visit 1 and skipped it in visits 2 to 5 counts as
  completed under Patients Completed, but only 1/5 here.

**Step Groups card.** It is shown below the table when the protocol has step groups. It has one row
per group, in protocol order:

| Column | Source | Notes |
|--------|--------|-------|
| Group | `groups[].title` | With the group's action id |
| Patients | `patientCount` | Patients with at least one instance |
| Instances | `instanceCount` | Each time the group opened, such as each visit. Also shown per patient. |
| Completed | `completedInstanceCount` | Every step in it so far done, nested groups' steps included, or recorded complete |
| Rate | `completionRate` | Bar; 0–1 from the API, shown ×100 |

---

## 4. Patient List

**Route:** `/compliance/patients`  
**Purpose:** Browse patients by compliance category (Compliant / Non-Compliant only).

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/protocols/{id}/patients` | Patient list with compliance status |
| `GET /v1/insights/patients/at-risk-hotspots` | Non-compliant concentration by facility |
| `GET /v1/insights/patients/repeat-deviations` | High-risk patients |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Patient Compliance              [📅 180 days ▼]                   │
│         │                                                                    │
│         │  ┌─ Patient List ────────────────────────────────────────────────┐ │
│         │  │ Protocol: [ANC High-Risk ▼]                                  │ │
│         │  │ Status: [Compliant] [Non-Compliant]                          │ │
│         │  │                                                               │ │
│         │  │ Patient ID        │ Category        │ Rate │ Steps │ Deviat. │ │
│         │  │ 260225-0002-5501  │ 🔴 Non-Compliant│ 25%  │ 1/4   │ 7       │ │
│         │  │ 260115-0001-7823  │ 🟢 Compliant    │ 85%  │ 5/6   │ 0       │ │
│         │  │                                      ◀ 1 of 5 ▶              │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Patient Detail

**Route:** `/compliance/patients/:patientId`  
**Purpose:** Individual patient compliance timeline, protocol tracking, events, and deviations.

**Global filters:** the County and Facility filters do not apply here, and the dates only narrow the compliance timeline.
The page shows the patient's full record, and says so under the title; the filters choose which patients the lists show (as on demo-rw-v2).

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/patients/{id}/compliance-timeline` | Chronological timeline |
| `GET /v1/insights/patients/{id}/protocol-tracking` | All protocol instances |
| `GET /v1/insights/patients/{id}/protocol-tracking/{piId}` | Step details |
| `GET /v1/insights/patients/{id}/events` | Clinical event history |
| `GET /v1/insights/patients/{id}/deviations` | Cross-protocol deviations |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Patient: 260225-0002-5501                                         │
│         │  ← Back to Patient List                                            │
│         │                                                                    │
│         │  ┌─ Protocol Enrollments ────────────────────────────────────────┐ │
│         │  │                                                               │ │
│         │  │  ┌─────────────────────────────────────────────────────────┐  │ │
│         │  │  │ 🟢 ACTIVE  ANC High-Risk v2.1                         │  │ │
│         │  │  │ Enrolled: Jan 15, 2026  ·  Rate: 50%  ·  Steps: 3/6  │  │ │
│         │  │  │ ████████░░░░░░░░  ■ 2 completed ■ 1 overdue ○ 3 pend │  │ │
│         │  │  │                                            [Details →] │  │ │
│         │  │  └─────────────────────────────────────────────────────────┘  │ │
│         │  │                                                               │ │
│         │  │  ┌─────────────────────────────────────────────────────────┐  │ │
│         │  │  │ 🔵 COMPLETED  Malaria Treatment v1.0                   │  │ │
│         │  │  │ Enrolled: Dec 10, 2025  ·  Rate: 100%  ·  Steps: 4/4  │  │ │
│         │  │  │ ████████████████  ■ 3 on-time ■ 1 late                │  │ │
│         │  │  │                                            [Details →] │  │ │
│         │  │  └─────────────────────────────────────────────────────────┘  │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Compliance Timeline ─────────────┐ ┌─ Deviations ───────────┐ │
│         │  │                                   │ │                         │ │
│         │  │  ● Jan 15  Enrolled in ANC v2.1   │ │ ⚠ OVERDUE              │ │
│         │  │                                   │ │ anc-visit-2             │ │
│         │  │  ● Jan 20  🟢 anc-visit-1         │ │ 5 days overdue         │ │
│         │  │    Completed ON_TIME              │ │ Occurred: Feb 20       │ │
│         │  │    Source: ebuzima/kigali-south    │ │                         │ │
│         │  │                                   │ └─────────────────────────┘ │
│         │  │  ● Feb 15  🟠 anc-visit-2         │                            │
│         │  │    OVERDUE (5 days)               │                            │
│         │  │                                   │                            │
│         │  │  ● Mar 10  ⚪ anc-visit-3          │                            │
│         │  │    PENDING                        │                            │
│         │  └───────────────────────────────────┘                            │
│         │                                                                    │
│         │  ┌─ Event History ───────────────────────────────────────────────┐ │
│         │  │ Time         │ Source       │ Type      │ Action   │ Status   │ │
│         │  │ Jan 20 09:30 │ ebuzima      │ Encounter │ visit-1  │ MATCHED  │ │
│         │  │ Jan 20 09:35 │ ebuzima      │ Observatn │ visit-1  │ MATCHED  │ │
│         │  │ Feb 05 11:00 │ rhie         │ Condition │ —        │ ZERO_MTH │ │
│         │  │                              ◀ 1 of 3 ▶                      │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Protocol Journey statuses

Every journey step is listed. An untriggered action — `status` `NOT_STARTED` with no `stepStatus` — shows as **Not Started** (gray). A step that exists but is still outstanding with no breached deadline also arrives as `NOT_STARTED`, but with `stepStatus: 'NOT_STARTED'`; the page renders it as **Pending** (blue).

### Step groups

A step group is a set of steps that belong together, such as one visit. The protocol defines it. Its
row in the journey has a **Step group** badge, and its steps follow it, one level deeper.

Under the group's name, each of its instances is listed, in the order they opened. A group that
repeats, such as one visit per day, has one instance per cycle. Each instance shows:
- a number (`#1`, `#2`, …), when the group opened more than once;
- its status: **Completed**, **In progress** (still open), **Overdue** or **Missed** (the group's own
  deadline);
- how many of its steps are done, such as `1/2 steps`. Steps in a group nested inside it count too;
- the day it opened.

**One cycle at a time.** The steps under a group show one of its instances, not all of them merged:
- By default, the latest instance is shown.
- When a group has more than one instance, each instance is a button. Click one to show its steps.
  The shown instance has a blue ring.
- The group's badge, and each step's badge, time, SLA badge, practitioner and facility, come from the
  shown instance.
- A step with nothing in the shown instance reads **Not started**.
- A nested group, such as a consultation inside a visit, lists only its instances inside the shown
  visit. It is numbered from `#1` inside each visit. With none in that visit, it reads **Not started**.
- A step under another step, such as lab results under lab order, follows the group around them both.
- Deviation highlights count only step instances in the shown instances, or in no group.
- Picking another protocol goes back to the latest instances.
- An API without `instances[]` on step rows still works: the steps then merge every cycle, as before.

- A link can open the page at a visit: `?visit=groupActionId:groupInstanceId,…`. The Deviations page
  uses it.

An instance is named by its number and the day it opened, such as `#2 · Nov 3, 2026`. A group that
opened once shows only the day.

An open group reads **In progress** rather than Pending. A group that never opened is
**Not started**, and follows the visibility rules above like an untriggered step. The protocol's
`x/y steps` count and its deviation count still cover every cycle, and leave groups out. When a
group has more than one instance, the header says so: `4/5 steps · all visits`.

The `x/y steps` count, on the protocol header and its card under **Protocols**, is the one the
patient list shows: step records done out of all recorded, from `protocol-tracking`
(`stepsCompleted`/`totalSteps`). A step done 8 times counts 8, and a step not yet started has no
record. The compliance rate beside it is worked out from the same count. It shows once
`protocol-tracking` has loaded.

**Which visit.** Other parts of the page name the visit a step instance is in, from its `groupPath`,
such as `Outpatient Visit #2 (Sep 6, 2026) › Clinical Consultation`:
- Each card in **Deviations** says "In …" for a step in a group. When that visit isn't the one shown,
  **Show this visit** shows it. Otherwise the card says "shown above".
- The **Step Details** table has a **Visit** column.

**Intelligence Alerts.** The panel beside **Deviations** is kept, but no alerts are wired to it yet,
so it always reads "No alerts found." It used to repeat every deviation with a hardcoded
"Notification Sent" badge.

Example: a patient with two visits. The first visit is done. The second has history recorded but not
BP. Visit #2 is shown, as the latest:

```
● Visit                       [In progress] [Step group]
  [#1 · Nov 2, 2026 · Completed · 2/2 steps] ((#2 · Nov 3, 2026 · In progress · 1/2 steps))
  ● History                   [Completed]
  ● Blood Pressure            [Pending]
```

Clicking `#1` shows the first visit: Visit and both steps read **Completed**.

### Timeliness badges

Each completed journey step shows a timeliness badge read from the CCE 2.0.0 status pair:

| `stepStatus` | `slaStatus` | Badge | Color |
|--------------|-------------|-------|-------|
| `COMPLETED` | `MET` | **ON TIME** | green |
| `COMPLETED` | `OVERDUE` / `MISSED` | **LATE** | amber |

A completed step whose `slaStatus` is still null (the verdict lands within one Step SLA cycle, and
never for an optional step) shows no timeliness badge. 1.x's `EARLY` has no 2.0.0 equivalent — it is
`MET`.

---

## 6. Deviations

**Route:** `/deviations`  
**Purpose:** Deviation trends, most-deviated steps, resolution rate, and paginated deviation list.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/deviations/trends` | Time-bucketed deviation trends |
| `GET /v1/insights/deviations/by-action` | Most-deviated protocol steps |
| `GET /v1/insights/deviations/resolution-rate` | Resolved vs escalated overdue steps |
| `GET /v1/insights/intelligence/summary` | Deviation summary counts |
| `GET /v1/insights/deviations` | Paginated deviation list |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Deviation Analytics              [📅 Last 30 days ▼] [🏥 All ▼] │
│         │                                                                    │
│         │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────────┐     │
│         │  │ Total    │ │ ⚠ Over-  │ │ 🔴 Missed│ │ Resolution Rate  │     │
│         │  │ Deviat.  │ │ due      │ │          │ │                  │     │
│         │  │   270    │ │   180    │ │    90    │ │  66.7% resolved  │     │
│         │  └──────────┘ └──────────┘ └──────────┘ └───────────────────┘     │
│         │                                                                    │
│         │  ┌─ Deviation Trends ────────────────────────────────────────────┐ │
│         │  │ Interval: [Daily] [Weekly •] [Monthly]                       │ │
│         │  │                                                               │ │
│         │  │  20│  ▓▓                              ▓▓▓▓                   │ │
│         │  │  15│  ▓▓▒▒▒▒    ▓▓▓▓                  ▓▓▓▓▒▒               │ │
│         │  │  10│  ▓▓▒▒▒▒    ▓▓▓▓▒▒▒▒    ▓▓▓▓▒▒  ▓▓▓▓▒▒               │ │
│         │  │   5│  ▓▓▒▒▒▒    ▓▓▓▓▒▒▒▒    ▓▓▓▓▒▒  ▓▓▓▓▒▒               │ │
│         │  │    └──────────────────────────────                            │ │
│         │  │    ■ Overdue    ▒ Missed                                     │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Most Deviated Steps ──────────┐ ┌─ Resolution Rate ─────────┐ │
│         │  │                                │ │                           │ │
│         │  │ Action         │ Total │ Missed│ │ ████████████████░░░░░░░░  │ │
│         │  │ lab-result     │  85   │  23   │ │ 66.7% Resolved (120)     │ │
│         │  │ anc-visit-3    │  58   │  18   │ │ 33.3% Escalated (60)     │ │
│         │  │ anc-visit-2    │  42   │  12   │ │                           │ │
│         │  │ monthly-check  │  35   │   8   │ │ Avg days to resolve: 4.2 │ │
│         │  └────────────────────────────────┘ └───────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Deviation List ──────────────────────────────────────────────┐ │
│         │  │ Type: [All ▼]  Protocol: [All ▼]  Sort: [Occurred ▼ desc]   │ │
│         │  │                                                               │ │
│         │  │ Patient          │ Action     │ Type    │ Facility │ Occurred │ │
│         │  │ 260225-0002-5501 │ anc-visit-2│ OVERDUE │ 0002     │ Feb 20   │ │
│         │  │ 260310-0008-4421 │ lab-result │ MISSED  │ 0008     │ Feb 22   │ │
│         │  │                               ◀ 1 of 3 ▶                     │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

> **Most Deviated Steps** has one row per step that had a deviation, most deviated first. It is bounded by
> the protocols' steps, so it comes in one request and the page shows it 10 at a time (First / Previous /
> Next, shown only past 10 steps).

> **Paging:** the service pages the Deviation List: each page is one request for 20 deviations
> (`limit=20`, `cursor` = the page's offset), and "Showing 1–20 of N" and "Page X of Y" come from
> `pagination.total`. The patient search is sent as `patientId` and runs in the service. It used to load
> at most 1000 deviations and page them in the browser, so the rest were never shown.

> **Step groups:** the Deviation List has a **Visit** column, such as `Outpatient Visit #2
> (Sep 6, 2026)`, for a step in a step group, and `—` otherwise. The patient link opens the patient at
> that visit.

---

## 7. Event Volume

**Route:** `/events`  
**Purpose:** Clinical event metrics — volume by resource type, facility, practitioner, source, and processing quality.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/events/summary` | Composite event volume |
| `GET /v1/insights/events/trends` | Volume over time |
| `GET /v1/insights/events/by-resource-type` | Resource type breakdown |
| `GET /v1/insights/events/by-facility` | Facility event counts |
| `GET /v1/insights/events/by-practitioner` | Practitioner activity |
| `GET /v1/insights/events/by-source` | Source system counts |
| `GET /v1/insights/events/processing-quality` | MATCHED/ZERO_MATCH/DUPLICATE per source |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Event Volume & Activity          [📅 Last 30 days ▼] [🏥 All ▼] │
│         │                                                                    │
│         │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐             │
│         │  │ Total    │ │ Matched  │ │ Zero     │ │ Duplicate│             │
│         │  │ Events   │ │ Rate     │ │ Match    │ │ Rate     │             │
│         │  │ 12,480   │ │ 78.7%   │ │ 20.4%   │ │ 0.9%    │             │
│         │  └──────────┘ └──────────┘ └──────────┘ └──────────┘             │
│         │                                                                    │
│         │  ┌─ Volume Trends ───────────────────────────────────────────────┐ │
│         │  │ Interval: [Daily] [Weekly •] [Monthly]                       │ │
│         │  │                                                               │ │
│         │  │  2000│ ▒▒▒▒▒▒▓▓▓▓       ▒▒▒▒▒▒▒▓▓▓                         │ │
│         │  │  1500│ ▒▒▒▒▒▒▓▓▓▓       ▒▒▒▒▒▒▒▓▓▓                         │ │
│         │  │  1000│ ▒▒▒▒▒▒▓▓▓▓       ▒▒▒▒▒▒▒▓▓▓                         │ │
│         │  │   500│ ▒▒▒▒▒▒▓▓▓▓       ▒▒▒▒▒▒▒▓▓▓                         │ │
│         │  │      └──────────────────────────────                          │ │
│         │  │  ■ Encounter  ▒ Observation  ▓ Condition  □ Other            │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  Tabs: [By Resource Type •] [By Facility] [By Practitioner]       │
│         │        [By Source] [Processing Quality]                            │
│         │                                                                    │
│         │  ┌─ By Resource Type ────────────────────────────────────────────┐ │
│         │  │ Resource Type    │ Count │ Percentage │ Bar                   │ │
│         │  │ Encounter        │ 4,200 │ 33.7%      │ ████████████████     │ │
│         │  │ Observation      │ 3,850 │ 30.8%      │ ███████████████      │ │
│         │  │ Condition        │ 1,600 │ 12.8%      │ ██████               │ │
│         │  │ MedicationReq    │ 1,200 │  9.6%      │ █████                │ │
│         │  │ ServiceRequest   │   820 │  6.6%      │ ███                  │ │
│         │  │ Immunization     │   450 │  3.6%      │ ██                   │ │
│         │  │ Procedure        │   360 │  2.9%      │ █                    │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  [Compare Sources →]                                               │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Volume Trends → By Resource Type** draws one series per resource type seen in any period of the
range, largest first. A period without a type counts it as 0. (Each period in `events/trends` lists
only the types it had, so the series can't be taken from the first period.)

### Tab Panels (within Events page)

| Tab | Content | API |
|-----|---------|-----|
| By Resource Type | Bar chart + table with counts and percentages | `events/by-resource-type` |
| By Facility | Table: facility name (ID beneath only when another facility has the same name), total events, resource type sub-groups | `events/by-facility` |
| By Practitioner | Table: practitioner ID (the reference without its `Practitioner/` prefix), display name, facility name (from the facility table, else the ID), event counts | `events/by-practitioner` |
| By Source | Table: source system, total events, status breakdown | `events/by-source` |
| Processing Quality | Stacked bar chart per source: MATCHED/ZERO_MATCH/DUPLICATE | `events/processing-quality` |

The By Facility and By Practitioner tables are paged by the API, 20 rows a page (`limit=20`; for
`events/by-facility` the limit is what turns paging on). Both have First, Previous and Next: the page
keeps the cursor of each page visited (`useCursorPaging`), so Previous returns to the page before.

Each of the two tables has a search box at the right end of the tab bar, shown while its tab is open
(**Search Facility**: name or ID; **Search Practitioner**: display name or ID). The search is sent as `search` once typing pauses, and the
service narrows the whole list before paging it, so a match on any page is found; a new search
starts again from the first page. With no match the table says so.

**Volume Trends hover card** shows the period and its total, then only the resource types the period
had, largest first, in two columns. It stays inside the chart, so it no longer covers the cards below.

---

## 8. Source Comparison

**Route:** `/events/source-comparison`  
**Purpose:** Compare two source systems for event overlap and unique events.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/events/source-comparison` | Overlap detection between two sources |
| `GET /v1/insights/events/by-source` | Source list for selectors |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Source Comparison                                                 │
│         │  ← Back to Event Volume                                            │
│         │                                                                    │
│         │  Source A: [rhie-mediator       ▼]                                │
│         │  Source B: [ebuzima/kigali-south▼]                                │
│         │  Match Window: [300] seconds     [Compare]                        │
│         │                                                                    │
│         │  ┌──────────────────┐  ┌──────────┐  ┌──────────────────┐        │
│         │  │ Source A         │  │ Overlap  │  │ Source B         │        │
│         │  │ rhie-mediator    │  │          │  │ ebuzima/south    │        │
│         │  │ Total: 8,400     │  │  3,200   │  │ Total: 4,080     │        │
│         │  │ Unique: 5,200    │  │ events   │  │ Unique: 880      │        │
│         │  │ Overlap: 38.1%   │  │          │  │ Overlap: 78.4%   │        │
│         │  └──────────────────┘  └──────────┘  └──────────────────┘        │
│         │                                                                    │
│         │  ┌─ Overlap by Resource Type ────────────────────────────────────┐ │
│         │  │ Encounter     ████████████  1,100                            │ │
│         │  │ Observation   ██████████    950                              │ │
│         │  │ Condition     █████         480                              │ │
│         │  │ MedicationReq ████          380                              │ │
│         │  │ ServiceReq    ███           290                              │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Sample Pairs ────────────────────────────────────────────────┐ │
│         │  │ Patient          │ ResourceType │ Time A     │ Time B  │ Diff│ │
│         │  │ 260225-0002-5501 │ Encounter    │ Jan 20 9:30│ 9:30    │ 0s  │ │
│         │  │ 260115-0001-7823 │ Observation  │ Jan 22 14:0│ 14:02   │ 120s│ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 9. Facility Analytics

**Route:** `/facilities`  
**Purpose:** Facility leaderboard by step compliance, deviation count, or event volume. Color-coded step compliance column with legend. Non-Compliant Hotspots section (patients On Track / Overdue or Missed).

A facility counts every patient with an event carrying its ID. When a source sends one facility under two IDs, each ID
gets its own row and both count the patients they share.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/facilities/ranking` | Facility leaderboard |
| `GET /v1/insights/patients/at-risk-hotspots` | Non-compliant concentration by facility |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Facility Analytics               [📅 180 days ▼]                 │
│         │                                                                    │
│         │  Protocol: [All Protocols ▼]          Search Facility: [______]   │
│         │                                                                    │
│         │  ┌─ Facility Ranking ─ [Step Compliance •][Deviations][Name] [Best First][Worst First] ┐ │
│         │  │ Rank │ Facility │ Tracked Pts │ Step Compl.│ Deviations│Status│ │
│         │  │  1   │ 0015     │ 89          │ 🟢 82%     │ 5         │Active│ │
│         │  │  2   │ 0002     │ 156         │ 🟡 74%     │ 12        │Active│ │
│         │  │  —   │ 0011     │ 0           │ —          │ 0         │Active│ │
│         │  │                                                              │ │
│         │  │  Legend: 🟢 ≥80%  🟡 50-79%  🔴 <50%                         │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Non-Compliant Hotspots ──────────────────────────────────────┐ │
│         │  │ Facility │ Total │ On-track │ On Track    │ Overdue or Missed   │ │
│         │  │ 0008     │  62   │ 29%      │ 🟢 18 (29%) │ 🔴 44 (71%)         │ │
│         │  │ 0002     │ 156   │ 61%      │ 🟢 95 (61%) │ 🔴 61 (39%)         │ │
│         │  │ 0015     │  89   │ 71%      │ 🟢 63 (71%) │ 🔴 26 (29%)         │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Controls:** each control sits where its effect is.
- The page bar's **Protocol** and **Search Facility** apply to both cards. The hotspots then count only that
  protocol's enrolments (`protocolDefinitionId`), and the search finds a facility in either list. Changing
  either takes both tables back to their first page. A card with no match says *No facility matches "x".*
- The sort (rank by, and its order) is the ranking's own, in the Facility Ranking card's header. Hotspots
  are always the most non-compliant first.

**Paging:** the service pages both tables, each page one request: the Facility Ranking 15 a page
and the Non-Compliant Hotspots 10 a page (`limit`, and `cursor` = the page's offset), with
"Page X of Y (N results)" from `pagination.total`. They used to load every facility (the ranking up to
1000) and page them in the browser.

- The search box matches a facility's name or ID, ignoring case, in both tables. It is sent as `search` once
  typing pauses (300 ms) and runs in the service, so it covers every facility. A facility keeps the
  rank it has in the whole ranking.
- Ties in the ranking go by facility ID, so pages never overlap or skip a facility.
- **Facility Name** sorts the whole list by name (`rankBy=facilityName`), inactive facilities included, so
  facilities that share a name sit together, ordered by ID. The order buttons then read A → Z / Z → A
  (A → Z first); going back to a measure sets Best First. Each facility keeps its step compliance rank.
- A facility shows its ID when another facility carries the same name. The service works that out over
  every known facility and sends it per row as `nameShared`, since one page can't tell.

**Non-Compliant Hotspots** names each facility the way the ranking does: the facility table first,
then the facility's events, then the ID. The service sends the name as `facilityName`. Hotspots come
worst first: most non-compliant patients, then lowest compliance, then facility ID.

---

## 10. Practitioner Analytics

**Route:** `/practitioners`  
**Purpose:** Practitioner leaderboard with color-coded step compliance and legend. Steps (Compliant/Total) are the steps
of the patients the practitioner saw, for enrolments in the date range. A practitioner with no steps shows "—" for rank
and step compliance and is listed after the scored ones.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/practitioners/ranking` | Practitioner leaderboard |

- The page asks for up to 1000 practitioners (`limit=1000`), then searches and pages them in the browser,
  15 a page. It used to ask for 200, so practitioners past the 200th were never shown.
- A practitioner is shown by name; without a name, by ID (the reference without its `Practitioner/` prefix).
- When more than one practitioner ID carries the same name (trimmed, case ignored), each such row shows its ID
  under the name, e.g. `OMAR MOHAMUD ISMAIL` / `PUID-0442828-1`. This includes one person the source sends
  under two ID schemes: the rows stay separate and each counts its own patients and steps.
- Search matches the name or the ID.
- Sort by Step Compliance, Patients Served or **Practitioner Name** (`rankBy=practitionerName`). By name,
  practitioners that share a name sit together, ordered by ID, each keeping their step compliance rank; the
  order buttons read A → Z / Z → A.

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Practitioner Analytics           [📅 180 days ▼]                 │
│         │                                                                    │
│         │  Protocol: [All Protocols ▼]                                       │
│         │                                                                    │
│         │  ┌─ Practitioner Table ──────────────────────────────────────────┐ │
│         │  │ Practitioner    │ Facility │ Patients │ Step Compl.│ Steps   │ │
│         │  │ Dr. A           │ 0015     │ 45       │ 🟢 88%     │ 88/100  │ │
│         │  │ Dr. B           │ 0002     │ 72       │ 🟡 71%     │ 71/100  │ │
│         │  │ Nurse C         │ 0008     │ 30       │ —          │ 0/0     │ │
│         │  │                                                              │ │
│         │  │  Legend: 🟢 ≥80%  🟡 50-79%  🔴 <50%                         │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 11. Intelligence

**Route:** `/intelligence`  
**Purpose:** Intelligence delivery analytics — action instances, delivery status donut, destinations, adaptors, and actions table.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/intelligence/summary` | Intelligence delivery summary |
| `GET /v1/insights/protocols/{id}/action-order` | Action definitions for protocol |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Intelligence                                                      │
│         │                                                                    │
│         │  ┌────────────────┐                                               │
│         │  │ Total Action   │                                               │
│         │  │ Instances      │                                               │
│         │  │   1,240        │                                               │
│         │  └────────────────┘                                               │
│         │                                                                    │
│         │  ┌──────────┐  ┌───────────────────┐  ┌──────────────────┐       │
│         │  │  Donut   │  │ Destinations      │  │ Adaptors         │       │
│         │  │  Chart   │  │ dest-1  │ 450     │  │ adaptor-a │ 600  │       │
│         │  │  (status │  │ dest-2  │ 320     │  │ adaptor-b │ 400  │       │
│         │  │  breakdown)│ │ dest-3  │ 270     │  │ adaptor-c │ 240  │       │
│         │  └──────────┘  └───────────────────┘  └──────────────────┘       │
│         │                                                                    │
│         │  ┌─ Intelligence Actions ────────────────────────────────────────┐ │
│         │  │ Action ID       │ Type │ Title           │ Deliveries │ Rate  │ │
│         │  │ alert-overdue   │ alert│ Overdue Alert   │ 320        │ 95%   │ │
│         │  │ notify-provider │ push │ Provider Notify │ 280        │ 88%   │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 12. Ingestion Pipeline

**Route:** `/ingestion`  
**Purpose:** Ingestion health monitoring — acceptance/rejection funnel, rejection reasons, source quality, pipeline loss detection.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/ingestion/funnel` | ACCEPTED/REJECTED/DUPLICATE breakdown |
| `GET /v1/insights/ingestion/rejections` | Rejection reason analytics |
| `GET /v1/insights/ingestion/source-quality` | Per-source acceptance rates |
| `GET /v1/insights/ingestion/pipeline-loss` | Lost events detection |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Ingestion Pipeline               [📅 Last 30 days ▼] [🏥 All ▼] │
│         │                                                                    │
│         │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐             │
│         │  │ Received │ │ Accepted │ │ Rejected │ │ Pipeline │             │
│         │  │ 15,000   │ │ 88.0%   │ │  8.0%   │ │ Loss     │             │
│         │  │          │ │ 13,200   │ │  1,200   │ │ 30 (0.2%)│             │
│         │  └──────────┘ └──────────┘ └──────────┘ └──────────┘             │
│         │                                                                    │
│         │  ┌─ Ingestion Funnel ────────────────────────────────────────────┐ │
│         │  │                                                               │ │
│         │  │  ████████████████████████████████████████  15,000 Received    │ │
│         │  │  ████████████████████████████████████      13,200 Accepted    │ │
│         │  │  ████████                                   1,200 Rejected    │ │
│         │  │  ████                                         600 Duplicate   │ │
│         │  │                                                               │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Rejection Reasons ───────────┐ ┌─ Source Quality ────────────┐ │
│         │  │                               │ │                            │ │
│         │  │ INVALID_FHIR     ████ 40.0%  │ │ Source        │Accept│Reject│ │
│         │  │ MISSING_SUBJECT  ███  25.0%  │ │ rhie-mediator │91.3% │ 5.7% │ │
│         │  │ INVALID_ENVELOPE ██   15.0%  │ │ ebuzima/south │93.8% │ 4.1% │ │
│         │  │ PAYLOAD_TOO_LARGE █   10.0%  │ │              │      │      │ │
│         │  │ DESERIALIZATION   █    6.0%  │ │              │      │      │ │
│         │  │ UNSUPPORTED_TYPE  ░    4.0%  │ │              │      │      │ │
│         │  └───────────────────────────────┘ └────────────────────────────┘ │
│         │                                                                    │
│         │  ┌─ Pipeline Loss ───────────────────────────────────────────────┐ │
│         │  │ ⚠ 30 events accepted by Collector but not found in          │ │
│         │  │   Compliance event_log (loss rate: 0.2%)                     │ │
│         │  │                                                               │ │
│         │  │ Lost by Source:  rhie-mediator: 18  ·  ebuzima/south: 12    │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 13. Exports

**Route:** `/exports`  
**Purpose:** Download compliance data as CSV or JSON with filter options.

### APIs Used

| Endpoint | Purpose |
|----------|---------|
| `GET /v1/insights/exports/compliance-report` | Generate and download export |

### Wireframe

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Sidebar │  Export Compliance Data                                             │
│         │                                                                    │
│         │  ┌─ Export Configuration ─────────────────────────────────────────┐ │
│         │  │                                                               │ │
│         │  │  Format:    (●) JSON    (○) CSV                               │ │
│         │  │                                                               │ │
│         │  │  Protocol:  [All Protocols                    ▼]              │ │
│         │  │  Facility:  [All Facilities                   ▼]              │ │
│         │  │  Date Range: [2026-03-01] to [2026-03-31]                     │ │
│         │  │                                                               │ │
│         │  │                                    [📥 Download Report]       │ │
│         │  └───────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 14. Shared Components

### MetricCard

```
┌──────────────────┐
│ 📊 Label         │
│                  │
│     12,480       │   ← large value
│   ▲ 8.2%         │   ← trend indicator (optional)
│   vs last period │
└──────────────────┘
```

Props: `label`, `value`, `icon`, `trend?` (up/down/neutral), `trendLabel?`

### StatusBadge

Unified badge component (`StatusBadge.tsx`) for compliance categories, step states, deviation types, processing status, and protocol statuses. Color-coded pills with consistent styling:
- Compliance: `on_track` (green), `non_compliant` (red)
- Step states: NOT_STARTED (gray), OVERDUE (amber), MISSED (red), COMPLETED (green)
- Deviation types: `OVERDUE` (amber), `MISSED` (red), `ORDER_VIOLATION` (purple)
- Processing: `MATCHED` (green), `ZERO_MATCH` (amber), `DUPLICATE` (gray)

### DateRangeFilter

Global date range filter (`DateRangeFilter.tsx`). Two date inputs (From/To) in the sticky header. Updates `FilterContext`
only when both dates are set and From is on or before To. While a date is cleared or the two are out of order, the pages keep
the last full range and a red message under the dates says what is missing, e.g. *"Choose a From date. Showing 30 Sep 2026 –
29 Dec 2026 until then."* A link that carries a cleared or broken date (`?startDate=`) opens with the default range.

### CountyFilter

Global county selector (`CountyFilter.tsx`) in the sticky header, before Facility. Like the Facility filter, a button that
opens a list with a search box (`SearchableSelect.tsx`); the counties come from `useCounties()` (`/lookups/counties`),
after "All counties". Hidden when there are none. Changing it clears the facility. Updates `FilterContext`.

The filter's name comes from `VITE_AREA_FILTER_LABEL` (`src/utils/areaFilter.ts`): `County` on demo-tiberbu,
`District` would suit Rwanda, and every text follows it (All districts, No district, All facilities with no
district, the Exports summary, the patient page note). Empty, as on demo-dev and demo-cathlab: there is no area
filter, the header shows Facility and the dates only, and a `?county=` in a link is ignored.

### FacilityFilter

Global facility selector (`FacilityFilter.tsx`, built on `SearchableSelect.tsx`) in the sticky header. A button showing the chosen facility ("All facilities"
when none; `Name (ID)` when the name is shared) opens a list with a search box that matches name or ID. The list comes from
`useFacilityLookup()`, narrowed to the chosen county, and shows the ID beneath a shared name. Escape or a click outside
closes it. Updates `FilterContext`.

### CursorPagination

```
Showing 1-50 of many    [← Previous] [Next →]
```

Shows First and Previous after the first page, and Next only when `has_more = true`. A cursor only leads
forward, so the page keeps the cursor of every page visited with `useCursorPaging` and passes its
`previous` as `onPrevious`; without `onPrevious` there is no Previous button.

### PercentageBar

Horizontal stacked bar showing proportions. Used for status breakdown, compliance categories, processing quality.

```
████████████████░░░░░░░░
78.7% matched    20.4% zero-match   0.9% dup
```

### Additional Shared Components

- **Card** (`Card.tsx`) — Wrapper with white background, border, rounded corners
- **PageHeader** (`PageHeader.tsx`) — Page title + subtitle
- **ErrorAlert** (`ErrorAlert.tsx`) — Error message display with optional retry
- **EmptyState** (`EmptyState.tsx`) — No data placeholder
- **LoadingSpinner** (`LoadingSpinner.tsx`) — Tailwind spinner

### DataTable

Generic paginated table with:
- Column sorting (client-side or via `sort` query param)
- Row click handler (for navigation)
- Loading skeleton state
- Empty state placeholder
