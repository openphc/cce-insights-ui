import { describe, it, expect } from 'vitest';
import type { JourneyStep, JourneyStepInstance } from '../api/types';
import { eventSpan, stepEvents } from './stepEvents';

const done = (id: string, at?: string, extra: Partial<JourneyStepInstance> = {}): JourneyStepInstance => ({
  stepInstanceId: id, groupInstanceId: null, status: 'COMPLETED', stepStatus: 'COMPLETED', effectiveDateTime: at, ...extra,
});

const step = (instances: JourneyStepInstance[] | undefined, extra: Partial<JourneyStep> = {}): JourneyStep => ({
  actionId: 'lab-order', stepName: 'Lab Order', status: 'COMPLETED', stepStatus: 'COMPLETED',
  completionCount: instances?.filter((i) => i.stepStatus === 'COMPLETED').length ?? 0, instances, ...extra,
});

describe('stepEvents', () => {
  it('has nothing to list for a step with one event, or none', () => {
    expect(stepEvents(step([done('a', '2026-11-02T10:00:00Z')]))).toBeNull();
    expect(stepEvents(step([]))).toBeNull();
  });

  it('has nothing to list for a group, or a row from an API without instances', () => {
    expect(stepEvents(step([done('a'), done('b')], { group: true }))).toBeNull();
    expect(stepEvents(step(undefined, { completionCount: 3 }))).toBeNull();
  });

  it('lists the completed events in the order they came, oldest first', () => {
    const result = stepEvents(step([
      done('first', '2026-11-02T10:00:00Z'),
      { stepInstanceId: 'awaited', groupInstanceId: null, status: 'NOT_STARTED', stepStatus: 'NOT_STARTED' },
      done('third', '2026-11-05T10:00:00Z'),
      done('second', '2026-11-04T10:00:00Z'),
    ]));
    expect(result!.events.map((e) => e.stepInstanceId)).toEqual(['first', 'second', 'third']);
  });

  it('puts an event without a time, or with one it cannot read, last', () => {
    const result = stepEvents(step([
      done('untimed'),
      done('garbled', 'not a date'),
      done('timed', '2026-11-02T10:00:00Z'),
    ]));
    expect(result!.events.map((e) => e.stepInstanceId)).toEqual(['timed', 'untimed', 'garbled']);
  });

  it('keeps an event without a practitioner or facility', () => {
    const result = stepEvents(step([
      done('a', '2026-11-02T10:00:00Z', { practitioner: 'Dr. A', facilityName: 'Al-Noor PHC' }),
      done('b', '2026-11-03T10:00:00Z'),
    ]));
    expect(result!.events).toHaveLength(2);
  });
});

describe('eventSpan', () => {
  it('spans the oldest to the newest timed event', () => {
    const { events } = stepEvents(step([
      done('a', '2026-12-01T10:00:00Z'), done('b', '2026-12-22T04:58:00Z'), done('c'),
    ]))!;
    expect(eventSpan(events)).toEqual({ first: '2026-12-01T10:00:00Z', latest: '2026-12-22T04:58:00Z' });
  });

  it('has no span when no event has a time', () => {
    expect(eventSpan([done('a'), done('b')])).toBeNull();
  });
});
