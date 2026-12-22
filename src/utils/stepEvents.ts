import type { JourneyStep, JourneyStepInstance } from '../api/types';

/**
 * The events of a step that has received more than one, such as two lab orders: one per completed
 * step instance, each with its own time, source, practitioner and facility.
 */
export interface StepEvents {
  /** The step's completed instances, in the order they came: oldest first. One without a time goes last. */
  events: JourneyStepInstance[];
}

function timeOf(instance: JourneyStepInstance): number {
  const parsed = instance.effectiveDateTime ? Date.parse(instance.effectiveDateTime) : NaN;
  return Number.isNaN(parsed) ? Number.NEGATIVE_INFINITY : parsed;
}

/**
 * A step's events, when it has more than one; null otherwise, and for a group, or a row from an
 * API without `instances`. Give it a row as the page shows it, so a step in a repeating group lists
 * only the events of the cycle shown.
 */
export function stepEvents(step: JourneyStep): StepEvents | null {
  if (step.group || !step.instances) return null;
  const completed = step.instances.filter((instance) => instance.stepStatus === 'COMPLETED');
  if (completed.length < 2) return null;
  // Oldest first, then those without a time, which keep their order
  const known = (t: number) => Number.isFinite(t);
  const events = [...completed].sort((a, b) => {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (known(ta) !== known(tb)) return known(ta) ? -1 : 1;
    return ta === tb ? 0 : ta < tb ? -1 : 1;
  });
  return { events };
}

/**
 * The span of a step's events, oldest to newest, as ISO times: null when none has a time. Give it
 * the events as stepEvents lists them, oldest first.
 */
export function eventSpan(events: JourneyStepInstance[]): { first: string; latest: string } | null {
  const timed = events.filter((event) => Number.isFinite(timeOf(event)));
  if (timed.length === 0) return null;
  return { first: timed[0].effectiveDateTime!, latest: timed[timed.length - 1].effectiveDateTime! };
}
