'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Single-series daily bar chart (one axis, no legend: the title names the series). */
export function DailyBars({ title, data, dataKey, format = (v) => v }) {
  return (
    <figure className="rounded-xl border border-line bg-surface p-4">
      <figcaption className="text-sm font-medium text-ink">{title}</figcaption>
      <div className="mt-3 h-52" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
            barCategoryGap={2}
          >
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="day"
              tickFormatter={(d) => d.slice(5)}
              tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
              axisLine={false}
              tickLine={false}
              minTickGap={16}
            />
            <YAxis
              tickFormatter={format}
              tick={{ fontSize: 11, fill: 'var(--ink-muted)' }}
              axisLine={false}
              tickLine={false}
              width={56}
            />
            <Tooltip
              cursor={{ fill: 'var(--blush)' }}
              formatter={(v) => [format(v), title]}
              labelStyle={{ color: 'var(--ink)' }}
              contentStyle={{ borderRadius: 8, borderColor: 'var(--line)', fontSize: 12 }}
            />
            <Bar dataKey={dataKey} fill="var(--brand)" radius={[4, 4, 0, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.day}</th>
              <td>{format(d[dataKey])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
