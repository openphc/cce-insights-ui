import { useMemo, useState } from 'react';
import { PageHeader } from '../components/shared/PageHeader';
import { MetricCard } from '../components/shared/MetricCard';
import { ProtocolFilter } from '../components/shared/ProtocolFilter';
import { Card } from '../components/shared/Card';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { ErrorAlert } from '../components/shared/ErrorAlert';
import { useFacilityRanking } from '../hooks/useFacilities';
import { useDashboardComplianceSummary } from '../hooks/useDashboard';
import { useAtRiskHotspots } from '../hooks/usePatients';
import { useIsDuplicateFacilityName } from '../hooks/useFacilityNames';
import { formatNumber, formatPercentage } from '../utils/formatters';
import { RANK_BY_OPTIONS, SORT_ORDER_OPTIONS } from '../config';
import type { RankBy, SortOrder } from '../api/types';

// The ranking lists every known facility, active or not, and the search box filters it
// client-side, so ask for all of them instead of the API's default page of 50 and page the
// filtered list here.
const FACILITY_RANKING_LIMIT = 1000;
const FACILITY_RANKING_PAGE_SIZE = 15;
// The hotspots endpoint returns every facility in one response (it ignores limit), so page it here.
const HOTSPOTS_PAGE_SIZE = 10;

export default function FacilityAnalytics() {
  const [protocolId, setProtocolId] = useState('');
  const [rankBy, setRankBy] = useState<RankBy>('complianceRate');
  const [order, setOrder] = useState<SortOrder>('desc');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const ranking = useFacilityRanking({ rankBy, order, limit: FACILITY_RANKING_LIMIT, protocolDefinitionId: protocolId || undefined });
  const filteredFacilities = useMemo(() => {
    const facilities = ranking.data?.data ?? [];
    if (!search) return facilities;
    const query = search.toLowerCase();
    return facilities.filter((f) => (f.facilityName ?? f.facilityId).toLowerCase().includes(query));
  }, [ranking.data, search]);
  const totalPages = Math.max(1, Math.ceil(filteredFacilities.length / FACILITY_RANKING_PAGE_SIZE));
  // A date or protocol change can shrink the list below the current page.
  const currentPage = Math.min(page, totalPages);
  const facilitiesOnPage = filteredFacilities.slice(
    (currentPage - 1) * FACILITY_RANKING_PAGE_SIZE, currentPage * FACILITY_RANKING_PAGE_SIZE);
  // The ranking holds every known facility, so it decides which names are shared (shown with their ID).
  const isDuplicateName = useIsDuplicateFacilityName(ranking.data?.data);
  const [hotspotPage, setHotspotPage] = useState(1);
  const hotspots = useAtRiskHotspots();
  const allHotspots = hotspots.data?.data ?? [];
  const hotspotTotalPages = Math.max(1, Math.ceil(allHotspots.length / HOTSPOTS_PAGE_SIZE));
  // A date change can shrink the list below the current page.
  const hotspotCurrentPage = Math.min(hotspotPage, hotspotTotalPages);
  const hotspotsOnPage = allHotspots.slice(
    (hotspotCurrentPage - 1) * HOTSPOTS_PAGE_SIZE, hotspotCurrentPage * HOTSPOTS_PAGE_SIZE);
  const complianceSummary = useDashboardComplianceSummary();
  const facilityMetrics = complianceSummary.data?.facilities;
  // Total is every known facility (the facility table plus any seen only in events); active ones have
  // events or protocol steps in the period, and the rest are inactive.
  const totalFacilities = facilityMetrics?.trackedFacilities ?? 0;
  const activeFacilities = facilityMetrics?.activeFacilities ?? 0;

  return (
    <>
      <PageHeader title="Facility Analytics" description="Facility leaderboard and non-compliant hotspots" />

      {/* Metric Tiles */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Facilities"
          description="All healthcare facilities being tracked."
          value={formatNumber(totalFacilities)}
        />
        <MetricCard
          title="Active Facilities"
          description="Facilities with events or protocol steps in the period."
          value={formatNumber(activeFacilities)}
          bgColor="bg-green-50"
        />
        <MetricCard
          title="Inactive Facilities"
          description="Facilities with no events or protocol steps in the period."
          value={formatNumber(totalFacilities - activeFacilities)}
          bgColor="bg-red-50"
        />
        <MetricCard
          title="> 90% Compliance"
          description="Active facilities with compliance rate above 90%."
          value={formatNumber(facilityMetrics?.above90 ?? 0)}
          denomination={formatNumber(activeFacilities)}
          bgColor="bg-emerald-50"
        />
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Protocol</label>
          <ProtocolFilter value={protocolId} onChange={(v) => { setProtocolId(v); setPage(1); }} />
        </div>
        <div className="flex gap-2 items-end">
          {RANK_BY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => { setRankBy(opt.value as RankBy); setPage(1); }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                rankBy === opt.value ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2 items-end">
          {SORT_ORDER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => { setOrder(opt.value as SortOrder); setPage(1); }}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                order === opt.value ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Search Facility</label>
          <input
            type="text"
            placeholder="Enter facility name..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-56 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm placeholder-gray-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      <Card title="Facility Ranking">
        {ranking.isLoading ? <LoadingSpinner /> : ranking.error ? <ErrorAlert error={ranking.error} /> : ranking.data ? (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
                    <th className="pb-2 pr-4">Rank</th>
                    <th className="pb-2 pr-4">Facility</th>
                    <th className="pb-2 pr-4">Tracked Patients</th>
                    <th className="pb-2 pr-4">Compliance</th>
                    <th className="pb-2 pr-4">Deviations</th>
                    <th className="pb-2 pr-4">Outbound Events</th>
                    <th className="pb-2 pr-4">Inbound Events</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {facilitiesOnPage.map((f) => {
                    // Same rule as the Active/Inactive tiles: events or protocol steps in the period.
                    const isInactive = !f.active;
                    return (
                    <tr key={f.facilityId} className="hover:bg-gray-50">
                      <td className="py-2 pr-4 font-bold text-gray-400">{f.rank > 0 ? f.rank : '—'}</td>
                      <td className="py-2 pr-4">
                        <FacilityCell facilityId={f.facilityId} facilityName={f.facilityName} districtName={f.districtName}
                          showId={isDuplicateName(f.facilityName)} />
                      </td>
                      <td className="py-2 pr-4">{formatNumber(f.totalEnrollments)}</td>
                      <td className="py-2 pr-4">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${
                          f.complianceRate == null ? 'bg-gray-50 text-gray-500' :
                          f.complianceRate >= 80 ? 'bg-green-50 text-green-700' :
                          f.complianceRate >= 50 ? 'bg-amber-50 text-amber-700' :
                          'bg-red-50 text-red-700'
                        }`}>
                          {formatPercentage(f.complianceRate)}
                        </span>
                      </td>
                      <td className="py-2 pr-4">{formatNumber(f.activeDeviations)}</td>
                      <td className="py-2 pr-4">{formatNumber(f.outboundEvents ?? 0)}</td>
                      <td className="py-2 pr-4">{formatNumber(f.inboundEvents ?? 0)}</td>
                      <td className="py-2">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isInactive
                            ? 'bg-red-50 text-red-700'
                            : 'bg-green-50 text-green-700'
                        }`}>
                          {isInactive ? 'Inactive' : 'Active'}
                        </span>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex items-center gap-4 text-xs text-gray-500">
              <span className="font-medium">Compliance:</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-green-500" /> ≥ 80%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> 50–79%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> &lt; 50%</span>
            </div>
            {/* Pagination — client-side over the search-filtered list (same as Practitioner Analytics) */}
            <div className="flex items-center justify-between border-t border-gray-100 pt-3 mt-2">
              <p className="text-xs text-gray-500">Page {currentPage} of {totalPages} ({filteredFacilities.length} results)</p>
              <div className="flex gap-2">
                {currentPage > 1 && (
                  <button
                    onClick={() => setPage(1)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    ⟪ First
                  </button>
                )}
                {currentPage > 1 && (
                  <button
                    onClick={() => setPage(currentPage - 1)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    ← Previous
                  </button>
                )}
                {currentPage < totalPages && (
                  <button
                    onClick={() => setPage(currentPage + 1)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Next →
                  </button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </Card>

      <Card title="Non-Compliant Hotspots" description="Facilities with the highest non-compliant patient counts" className="mt-6">
        {hotspots.isLoading ? <LoadingSpinner /> : hotspots.error ? <ErrorAlert error={hotspots.error} /> : hotspots.data ? (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
                    <th className="pb-2 pr-4">Facility</th>
                    <th className="pb-2 pr-4">Total</th>
                    <th className="pb-2 pr-4">Compliance Rate</th>
                    <th className="pb-2 pr-4">Compliant</th>
                    <th className="pb-2">Non-Compliant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {hotspotsOnPage.map((h) => {
                    const compliancePct = h.onTrack.percentage;
                    const barColor = compliancePct >= 80 ? 'bg-green-500' : compliancePct >= 50 ? 'bg-amber-500' : 'bg-red-500';
                    return (
                      <tr key={h.facilityId} className="hover:bg-gray-50">
                        <td className="py-2.5 pr-4">
                          <FacilityCell facilityId={h.facilityId} facilityName={h.facilityName} districtName={h.districtName}
                            showId={isDuplicateName(h.facilityName)} />
                        </td>
                        <td className="py-2.5 pr-4">{formatNumber(h.totalPatients)}</td>
                        <td className="py-2.5 pr-4 w-48">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
                              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${compliancePct}%` }} />
                            </div>
                            <span className={`text-xs font-semibold ${compliancePct >= 80 ? 'text-green-700' : compliancePct >= 50 ? 'text-amber-700' : 'text-red-700'}`}>
                              {formatPercentage(compliancePct)}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 text-green-600">{h.onTrack.count}</td>
                        <td className="py-2.5 text-red-600">{h.atRisk.count + h.nonCompliant.count}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-gray-100 pt-3 mt-2">
              <p className="text-xs text-gray-500">Page {hotspotCurrentPage} of {hotspotTotalPages} ({allHotspots.length} results)</p>
              <div className="flex gap-2">
                {hotspotCurrentPage > 1 && (
                  <button
                    onClick={() => setHotspotPage(1)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    ⟪ First
                  </button>
                )}
                {hotspotCurrentPage > 1 && (
                  <button
                    onClick={() => setHotspotPage(hotspotCurrentPage - 1)}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    ← Previous
                  </button>
                )}
                {hotspotCurrentPage < hotspotTotalPages && (
                  <button
                    onClick={() => setHotspotPage(hotspotCurrentPage + 1)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    Next →
                  </button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </Card>
    </>
  );
}

/** A facility's name, with its county beneath and, when another facility has the same name, its ID after the county. */
function FacilityCell({ facilityId, facilityName, districtName, showId }: {
  facilityId: string;
  facilityName?: string | null;
  districtName?: string | null;
  showId: boolean;
}) {
  const id = showId && facilityName && facilityName !== facilityId ? facilityId : null;
  const subline = [districtName, id].filter(Boolean).join(' · ');
  return (
    <>
      <div className="font-medium text-gray-900">{facilityName ?? facilityId}</div>
      {subline && <div className="text-xs text-gray-500">{subline}</div>}
    </>
  );
}
