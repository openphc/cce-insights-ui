import { useMemo, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { CHART_COLORS } from '../../utils/colors';

interface EventTrendChartProps {
  data: { period: string; total: number; byResourceType: Record<string, number> }[];
  height?: number;
}

export function EventTrendChart({ data, height = 280 }: EventTrendChartProps) {
  const [view, setView] = useState<'combined' | 'byType'>('combined');
  // Each period lists only the resource types it had, so take every type seen in any period,
  // largest first; a period without a type counts it as 0.
  const resourceTypes = useMemo(() => {
    const totals = new Map<string, number>();
    for (const point of data) {
      for (const [type, count] of Object.entries(point.byResourceType ?? {})) {
        totals.set(type, (totals.get(type) ?? 0) + count);
      }
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([type]) => type);
  }, [data]);

  return (
    <div>
      <div className="flex justify-end gap-1 mb-2">
        {(['combined', 'byType'] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`px-3 py-1 text-xs rounded-md border transition-colors ${
              view === v
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
            }`}
          >
            {v === 'combined' ? 'Combined' : 'By Resource Type'}
          </button>
        ))}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data}>
          <XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={50} />
          <Tooltip />
          <Legend />
          {view === 'combined' ? (
            <Area
              type="monotone"
              dataKey="total"
              fill="#3b82f6"
              stroke="#2563eb"
              fillOpacity={0.3}
              strokeWidth={2}
              name="Total Events"
            />
          ) : (
            resourceTypes.map((rt, i) => (
              <Area
                key={rt}
                type="monotone"
                dataKey={(point: EventTrendChartProps['data'][number]) => point.byResourceType?.[rt] ?? 0}
                stackId="1"
                fill={CHART_COLORS.resourceTypes[i % CHART_COLORS.resourceTypes.length]}
                stroke={CHART_COLORS.resourceTypes[i % CHART_COLORS.resourceTypes.length]}
                fillOpacity={0.6}
                name={rt}
              />
            ))
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
