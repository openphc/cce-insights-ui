# CCE Insights UI — User Guide

Care Coordination Insights shows how well patients' care journeys follow their clinical protocols: who is on track, where steps were missed, and how data is flowing into the system.

## Getting started

- **Open** https://insights.cce.mdtlabs.org/ (dev environment).
- **Sign in** with the username and password shared with you. Use **Sign out** at the top right to leave.
- **Select your protocol** — the dev environment holds several protocol definitions. On pages with a protocol dropdown (Compliance, Facilities, Practitioners, Deviations, Patients, Intelligence), select **Kenya Facility Service Protocol** to see Tiberbu-specific metrics. Otherwise the figures may include, or show, other protocols.
- **Sidebar (left)** — the menus described below.
- **Date range (top bar)** — the *From / To* filter applies to every page. Change it to look at a different period.
- **Metric definitions** — hover over the **ⓘ** icon next to a metric or chart title to see what it measures and how it is calculated.
- **Drill down** — many cards, rows and protocol names are clickable and open a more detailed view.
- **Times** are shown in the deployment's configured display timezone (UTC if none is set).

## Menus

### Dashboard
The starting point for a quick health check of the whole programme. It answers "how are we doing overall?" by pulling the headline numbers from every other page into one view. Use it to spot whether compliance, consent or data volume has moved, then open the relevant menu to find out why.

What you'll find: cohort size, overall compliance, consent progress, facilities and practitioners grouped by compliance band, the best and worst facilities, and trend charts for deviations and events.

### Compliance
Shows how closely care is following each protocol. Every protocol defines a sequence of steps a patient should complete within set time windows; this page shows how many patients are staying on that path.

What you'll find: per-protocol compliance summaries and service workflow compliance. Click a protocol to open **Protocol Analytics**, which shows step by step where patients drop off, which steps run late, and how outcomes are distributed. Use it to find the specific step that is pulling compliance down.

### Facilities
Compares performance across healthcare facilities. Use it to see which sites are doing well, which need support, and which have had no activity in the selected period.

What you'll find: active vs inactive facility counts, a searchable **Facility Ranking** leaderboard (patients, compliance, deviations, event activity), and **Non-Compliant Hotspots** — the facilities with the most patients off-protocol.

### Practitioners
The same view as Facilities, at the level of individual practitioners. Use it to see who is consistently meeting protocol timelines and who may need follow-up or support.

What you'll find: practitioners grouped by compliance band, and a searchable **Practitioner Ranking** with their facility, patient count and step completion.

### Deviations
Explains *why* care is non-compliant. A deviation is raised when a protocol step goes wrong in one of three ways:
- **Overdue** — not done by its due date, still pending.
- **Missed** — past the maximum allowed window.
- **Order violation** — done out of the expected sequence.

What you'll find: totals by type, trends over time, the steps that deviate most often, and a searchable **Deviation List** to find affected patients.

### Patients
The patient-level view. Use it when you need to follow up on individual cases rather than aggregate numbers.

What you'll find: patients grouped by compliance category and searchable by patient ID. Click a patient to see their full **Protocol Journey** — every step with due and completed dates — along with their deviations, intelligence alerts and referral events.

### Intelligence
Tracks the alerts, notifications and recommendations that the platform sends to external systems (for example, to prompt a follow-up when a step is overdue). Use it to confirm these messages are reaching their destinations.

What you'll find: delivered, pending and failed counts, success/failure rate, deliveries by destination, active adaptors and routing, and the actions configured to trigger on each protocol step.

### Events
Shows the clinical data coming into the platform. Every compliance figure is based on these events (FHIR resources from source systems), so this page tells you whether the data is complete and being matched to patients' protocol steps.

What you'll find: event totals, matched, unmatched and duplicate rates, volume trends, and breakdowns by resource type, facility, practitioner and source. **Source Comparison** lets you compare two source systems to see which events overlap and which are unique to one source.

### Ingestion
A technical health view of the data pipeline, mainly for support and data teams. Use it when numbers look lower than expected, to check whether events are being rejected or lost before they reach the compliance engine.

What you'll find: the received → accepted → rejected funnel, top rejection reasons, per-source data quality, and **Pipeline Loss** (events accepted but never processed).

### Exports
Download compliance data for offline analysis or reporting. Choose a date range, and optionally a facility and protocol, then download as **CSV** or **JSON**. Exports is still in progress and not yet available for use.
