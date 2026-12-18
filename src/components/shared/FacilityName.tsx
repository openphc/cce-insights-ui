interface FacilityNameProps {
  facilityId?: string | null;
  facilityName?: string | null;
  /** True when another facility has the same name: the ID is then shown beneath it. */
  showId: boolean;
  /** Text when neither name nor ID is known. */
  fallback?: string;
  className?: string;
}

/** A facility's name, or its ID when it has none; the ID goes beneath the name only when the name is not unique. */
export function FacilityName({ facilityId, facilityName, showId, fallback = '—', className }: FacilityNameProps) {
  const label = facilityName || facilityId || fallback;
  return (
    <>
      <div className={className}>{label}</div>
      {showId && facilityId && facilityName && facilityName !== facilityId && (
        <div className="text-xs text-gray-500">{facilityId}</div>
      )}
    </>
  );
}
