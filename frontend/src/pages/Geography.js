import { useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { getByRegion, getBySegment, getSalesReps } from '../services/api'
import {
  BarChart, Bar, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell
} from 'recharts'
import { ChartTooltip, fmtUSD, fmtNum, CHART_COLORS } from '../components/charts/ChartHelpers'

export default function GeographyPage() {
  const [days, setDays] = useState(30)
  const region  = useAsync(() => getByRegion(days),  [days])
  const segment = useAsync(() => getBySegment(days), [days])
  const reps    = useAsync(() => getSalesReps(days),  [days])

  const regionData  = region.data?.byRegion   || []
  const countryData = region.data?.byCountry  || []
  const segmentData = segment.data             || []
  const repsData    = reps.data                || []

  return (
    <div className='page'>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <h2 style={{ flex: 1, fontSize: 20, fontWeight: 700 }}>Geography & Segments</h2>
        <div className='period-tabs'>
          {[7, 30, 90, 365].map(d => (
            <button key={d} className={`period-tab${days === d ? ' active' : ''}`} onClick={() => setDays(d)}>
              {d === 365 ? '1Y' : `${d}D`}
            </button>
          ))}
        </div>
      </div>

      <div className='charts-2col'>
        {/* Revenue by Region */}
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Revenue by Region</div>
            <div className='card-subtitle'>GROUP BY region ORDER BY revenue DESC</div>
          </div>
          <div className='card-body'>
            {region.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner'/><div className='loader-text'>QUERYING BIGQUERY…</div></div>
            ) : (
              <ResponsiveContainer width='100%' height={220}>
                <BarChart data={regionData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray='3 3' />
                  <XAxis dataKey='region' tick={{ fontSize: 10 }} />
                  <YAxis tickFormatter={v => fmtUSD(v)} tick={{ fontSize: 10 }} />
                  <Tooltip content={<ChartTooltip formatter={v => fmtUSD(v)} />} />
                  <Bar dataKey='revenue' name='Revenue' radius={[3, 3, 0, 0]}>
                    {regionData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Segment Radar */}
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Customer Segments</div>
            <div className='card-subtitle'>GROUP BY customer_segment</div>
          </div>
          <div className='card-body'>
            {segment.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner'/></div>
            ) : (
              <ResponsiveContainer width='100%' height={220}>
                <RadarChart data={segmentData} cx='50%' cy='50%' outerRadius={80}>
                  <PolarGrid stroke='var(--border)' />
                  <PolarAngleAxis dataKey='customer_segment' tick={{ fontSize: 10, fill: 'var(--text2)' }} />
                  <Radar name='Revenue'  dataKey='revenue'  stroke='#4285f4' fill='#4285f4' fillOpacity={0.2} />
                  <Radar name='Profit'   dataKey='profit'   stroke='#34a853' fill='#34a853' fillOpacity={0.15} />
                  <Tooltip content={<ChartTooltip formatter={v => fmtUSD(v)} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </RadarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Top Countries Table */}
      <div className='charts-2col' style={{ marginBottom: 14 }}>
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Top Countries</div>
            <div className='card-subtitle'>GROUP BY country ORDER BY revenue DESC LIMIT 15</div>
          </div>
          <div className='table-wrap'>
            <table className='data-table'>
              <thead><tr><th>#</th><th>Country</th><th>Region</th><th>Revenue</th><th>Orders</th><th>Avg Order</th></tr></thead>
              <tbody>
                {countryData.map((c, i) => (
                  <tr key={i}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)' }}>{i + 1}</td>
                    <td style={{ fontWeight: 600 }}>🌐 {c.country}</td>
                    <td className='td-muted'>{c.region}</td>
                    <td className='td-number' style={{ color: 'var(--blue2)' }}>{fmtUSD(c.revenue)}</td>
                    <td className='td-number'>{fmtNum(c.orders)}</td>
                    <td className='td-number' style={{ color: 'var(--yellow)' }}>{fmtUSD(c.avg_order_value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sales Reps */}
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Sales Rep Leaderboard</div>
            <div className='card-subtitle'>GROUP BY sales_rep ORDER BY revenue DESC</div>
          </div>
          <div className='table-wrap'>
            <table className='data-table'>
              <thead><tr><th>Rank</th><th>Sales Rep</th><th>Revenue</th><th>Orders</th><th>Avg Deal</th></tr></thead>
              <tbody>
                {repsData.map((r, i) => (
                  <tr key={i}>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: i < 3 ? 'var(--yellow)' : 'var(--text3)' }}>
                        {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{r.sales_rep}</td>
                    <td className='td-number' style={{ color: 'var(--blue2)' }}>{fmtUSD(r.revenue)}</td>
                    <td className='td-number'>{fmtNum(r.orders)}</td>
                    <td className='td-number' style={{ color: 'var(--cyan)' }}>{fmtUSD(r.avg_deal_size)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
