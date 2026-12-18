import { useMemo } from 'react';
import { useFacilityLookup } from './useLookups';

export interface FacilityRef {
  facilityId?: string | null;
  facilityName?: string | null;
}

const normalize = (name: string) => name.trim().toLowerCase();

/**
 * Tells whether a facility name is shared by more than one facility ID, so the page can show the ID beside it.
 *
 * The facility lookup lists only facilities seen in events, while some lists (the facility ranking) hold every
 * known facility: pass the rows on the page too and a name repeated in either counts. Names compare case- and
 * whitespace-insensitively. A row whose "name" is its ID (no name known) never counts.
 */
export function useIsDuplicateFacilityName(rows?: readonly FacilityRef[]): (facilityName?: string | null) => boolean {
  const lookup = useFacilityLookup();
  return useMemo(() => {
    const idsByName = new Map<string, Set<string>>();
    const add = (id?: string | null, name?: string | null) => {
      if (!id || !name || name === id) return;
      const key = normalize(name);
      let ids = idsByName.get(key);
      if (!ids) idsByName.set(key, (ids = new Set()));
      ids.add(id);
    };
    lookup.data?.forEach((f) => add(f.id, f.name));
    rows?.forEach((r) => add(r.facilityId, r.facilityName));
    const duplicates = new Set([...idsByName].filter(([, ids]) => ids.size > 1).map(([name]) => name));
    return (facilityName?: string | null) => !!facilityName && duplicates.has(normalize(facilityName));
  }, [lookup.data, rows]);
}

/** A facility's one-line label (dropdowns, inline text): its name, with the ID in brackets when another facility has the same name. */
export function facilityLabel(id: string, name: string, isDuplicate: boolean): string {
  return isDuplicate && name !== id ? `${name} (${id})` : name;
}
