import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ProtocolFilter } from '../components/shared/ProtocolFilter';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { PageHeader } from '../components/shared/PageHeader';
import { MetricCard } from '../components/shared/MetricCard';
import { Card } from '../components/shared/Card';
import { LoadingSpinner } from '../components/shared/LoadingSpinner';
import { ErrorAlert } from '../components/shared/ErrorAlert';
import { DeviationTrendChart } from '../components/charts/DeviationTrendChart';
import { useIntelligenceSummary, useDeviationTrends, useDeviationsByAction } from '../hooks/useDeviations';
import { useActionOrder } from '../hooks/useProtocols';
import { useGlobalFilters } from '../hooks/useGlobalFilters';
import { useFacilityLookup } from '../hooks/useLookups';
import { useIsDuplicateFacilityName } from '../hooks/useFacilityNames';
import { FacilityName } from '../components/shared/FacilityName';
import { getDeviations } from '../api/deviations';
import { formatNumber } from '../utils/formatters';
import { formatDate } from '../utils/dates';
import { INTERVAL_OPTIONS } from '../config';
import { groupPathLabel, selectionFor, selectionToParam } from '../utils/groupCycles';
import { HeaderWithInfo } from '../components/shared/InfoTip';
import { COLUMN_INFO } from '../utils/metricDefinitions';
import { useResetOnScopeChange } from '../hooks/useResetOnScopeChange';

// Most Deviated Steps, paged in the browser
const STEPS_PAGE_SIZE = 10;

export default function Deviations() {
  const [protocolId, setProtocolId] = useState('');
  const [interval, setInterval] = useState('weekly');
  const [deviationType, setDeviationType] = useState('');
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const PAGE_SIZE = 20;
  const [stepPage, setStepPage] = useState(1);
  // A new facility or county is a new list: back to its first page.
  useResetOnScopeChange(() => { setPage(1); setStepPage(1); });
  const filters = useGlobalFilters();

  const intel = useIntelligenceSummary();
  const trends = useDeviationTrends(interval);
  const byAction = useDeviationsByAction(protocolId || undefined);
  const actionOrder = useActionOrder(protocolId);
  const facilities = useFacilityLookup();

  const actionNameMap = useMemo(() => {
    const map = new Map<string, string>();
    actionOrder.data?.forEach((a) => {
      if (a.title) map.set(a.actionId, a.title);
    });
    return map;
  }, [actionOrder.data]);

  const getActionName = (actionId: string) => actionNameMap.get(actionId) || actionId;

  const facilityNameMap = useMemo(() => {
    const map = new Map<string, string>();
    facilities.data?.forEach((f) => map.set(f.id, f.name));
    return map;
  }, [facilities.data]);

  const getFacilityName = (facilityId: string) => facilityNameMap.get(facilityId) || facilityId;
  const isDuplicateName = useIsDuplicateFacilityName();

  // The service pages the list: each page is its own request for PAGE_SIZE deviations, and the
  // patient search runs there too, so every deviation is reachable however many there are.
  const deviationList = useQuery({
    queryKey: ['deviations', 'list', { deviationType, protocolId, searchQuery, page, ...filters }],
    queryFn: () => getDeviations({
      deviationType: deviationType || undefined,
      protocolDefinitionId: protocolId || undefined,
      patientId: searchQuery.trim() || undefined,
      ...filters,
      limit: PAGE_SIZE,
      cursor: String((page - 1) * PAGE_SIZE),
    }),
    // Keep the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

  // Most Deviated Steps has one row per step that had a deviation, so it is bounded by the protocols'
  // steps: it comes in one request, most deviated first, and is paged here.
  const allSteps = byAction.data ?? [];
  const stepTotalPages = Math.max(1, Math.ceil(allSteps.length / STEPS_PAGE_SIZE));
  // A date or protocol change can shrink the list below the current page.
  const stepCurrentPage = Math.min(stepPage, stepTotalPages);
  const stepsOnPage = allSteps.slice((stepCurrentPage - 1) * STEPS_PAGE_SIZE, stepCurrentPage * STEPS_PAGE_SIZE);

  const paginatedDeviations = deviationList.data?.data ?? [];
  const totalDeviations = deviationList.data?.pagination.total ?? paginatedDeviations.length;
  const totalPages = Math.max(1, Math.ceil(totalDeviations / PAGE_SIZE));

  return (
    <>
      <PageHeader title="Deviation Analytics" description="Trends, most-deviated steps, resolution rate" />

      <div className="mb-4">
        <label className="mb-1 block text-xs font-medium text-gray-500">Protocol</label>
        <ProtocolFilter value={protocolId} onChange={(v) => { setProtocolId(v); setPage(1); setStepPage(1); }} />
      </div>

      {intel.isLoading ? <LoadingSpinner /> : intel.error ? <ErrorAlert error={intel.error} /> : intel.data ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <MetricCard title="Total Deviations" value={formatNumber(intel.data.totalDeviations)} description="Total number of protocol deviations detected across all patients and facilities." />
          <MetricCard title="Overdue" value={formatNumber(intel.data.byType?.overdue ?? 0)} description="Steps that were not completed by the due date and are still pending." />
          <MetricCard title="Missed" value={formatNumber(intel.data.byType?.missed ?? 0)} description="Steps that exceeded the maximum allowed window and are now considered missed." />
          <MetricCard title="Order Violation" value={formatNumber(intel.data.byType?.orderViolation ?? 0)} description="Steps completed out of the expected sequence order defined in the protocol." />
        </div>
      ) : null}

      <Card title="Deviation Trends" className="mt-6"
        action={
          <div className="flex gap-1">
            {INTERVAL_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setInterval(opt.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  interval === opt.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      >
        {trends.isLoading ? <LoadingSpinner /> : trends.data ? (
          <DeviationTrendChart data={trends.data.trends} />
        ) : null}
      </Card>

      <div className="mt-6">
        <Card title="Most Deviated Steps">
          {byAction.isLoading ? <LoadingSpinner /> : byAction.error ? <ErrorAlert error={byAction.error} /> : byAction.data ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Action" info={COLUMN_INFO.deviationsByStep.action} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Total Deviations" info={COLUMN_INFO.deviationsByStep.total} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Overdue" info={COLUMN_INFO.deviationsByStep.overdue} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Missed" info={COLUMN_INFO.deviationsByStep.missed} /></th>
                    <th className="pb-2"><HeaderWithInfo label="Order Violation" info={COLUMN_INFO.deviationsByStep.orderViolation} /></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {stepsOnPage.map((a) => (
                    <tr key={a.actionId} className="hover:bg-gray-50">
                      <td className="py-2 pr-4 font-medium text-gray-900">{getActionName(a.actionId)}</td>
                      <td className="py-2 pr-4">{formatNumber(a.totalDeviations)}</td>
                      <td className="py-2 pr-4 text-amber-600">{formatNumber(a.overdueCount)}</td>
                      <td className="py-2 pr-4 text-red-600">{formatNumber(a.missedCount)}</td>
                      <td className="py-2 text-purple-600">{formatNumber(a.orderViolationCount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stepTotalPages > 1 && (
                <div className="mt-2 flex items-center justify-between border-t border-gray-100 pt-3">
                  <p className="text-xs text-gray-500">Page {stepCurrentPage} of {stepTotalPages} ({allSteps.length} steps)</p>
                  <div className="flex gap-2">
                    {stepCurrentPage > 1 && (
                      <button
                        onClick={() => setStepPage(1)}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        ⟪ First
                      </button>
                    )}
                    {stepCurrentPage > 1 && (
                      <button
                        onClick={() => setStepPage(stepCurrentPage - 1)}
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        ← Previous
                      </button>
                    )}
                    {stepCurrentPage < stepTotalPages && (
                      <button
                        onClick={() => setStepPage(stepCurrentPage + 1)}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        Next →
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </Card>
      </div>

      <Card title="Deviation List" className="mt-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex gap-2">
            {[{ value: '', label: 'All Types' }, { value: 'OVERDUE', label: 'Overdue' }, { value: 'MISSED', label: 'Missed' }, { value: 'ORDER_VIOLATION', label: 'Order Violation' }].map((t) => (
              <button
                key={t.value}
                onClick={() => { setDeviationType(t.value); setPage(1); }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  deviationType === t.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <input
                type="text"
                placeholder="Search Patient / Enter patient ID..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { setSearchQuery(searchInput); setPage(1); } }}
                className="w-64 rounded-md border border-gray-300 py-1.5 pl-8 pr-3 text-sm placeholder-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <svg className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <button
              onClick={() => { setSearchQuery(searchInput); setPage(1); }}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              Search
            </button>
            {searchQuery && (
              <button
                onClick={() => { setSearchInput(''); setSearchQuery(''); setPage(1); }}
                className="rounded-md bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-600 hover:bg-gray-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {deviationList.isLoading && <LoadingSpinner />}
        {deviationList.error && <ErrorAlert error={deviationList.error} />}

        {deviationList.data && (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs font-medium uppercase text-gray-500">
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Patient" info={COLUMN_INFO.deviationList.patient} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Action" info={COLUMN_INFO.deviationList.action} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Visit" info={COLUMN_INFO.deviationList.visit} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Type" info={COLUMN_INFO.deviationList.type} /></th>
                    <th className="pb-2 pr-4"><HeaderWithInfo label="Facility" info={COLUMN_INFO.deviationList.facility} /></th>
                    <th className="pb-2"><HeaderWithInfo label="Occurred" info={COLUMN_INFO.deviationList.occurred} /></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedDeviations.map((d) => (
                    <tr key={d.deviationId} className="hover:bg-gray-50">
                      <td className="py-2 pr-4">
                        <Link
                          // Opens the patient at the visit the deviation is in.
                          to={`/compliance/patients/${encodeURIComponent(d.patientId)}?protocolInstanceId=${encodeURIComponent(d.protocolInstanceId)}${
                            d.groupPath?.length ? `&visit=${encodeURIComponent(selectionToParam(selectionFor(d.groupPath)))}` : ''}`}
                          className="font-medium text-blue-600 hover:text-blue-700"
                        >
                          {d.patientId}
                        </Link>
                      </td>
                      <td className="py-2 pr-4">{getActionName(d.actionId)}</td>
                      <td className="py-2 pr-4 text-gray-600">{groupPathLabel(d.groupPath) || '—'}</td>
                      <td className="py-2 pr-4">
                        <span className={`text-xs font-bold ${d.deviationType === 'OVERDUE' ? 'text-amber-600' : d.deviationType === 'ORDER_VIOLATION' ? 'text-purple-600' : 'text-red-600'}`}>
                          {d.deviationType}
                        </span>
                      </td>
                      <td className="py-2 pr-4 text-gray-600">
                        <FacilityName facilityId={d.facilityId} facilityName={getFacilityName(d.facilityId)} showId={isDuplicateName(getFacilityName(d.facilityId))} />
                      </td>
                      <td className="py-2 text-gray-600">{formatDate(d.occurredAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-3">
              <p className="text-sm text-gray-600">
                Showing {totalDeviations === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + paginatedDeviations.length} of {formatNumber(totalDeviations)} deviations
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="rounded-md border border-gray-300 px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="rounded-md border border-gray-300 px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </Card>
    </>
  );
}
