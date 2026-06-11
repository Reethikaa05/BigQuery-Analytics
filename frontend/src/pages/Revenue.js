import { useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { getRevenueTimeline, getByCategory } from '../services/api'
import {
  ComposedChart, AreaChart, Area, Bar, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { ChartTooltip, fmtUSD, fmtNum, fmtPct } from '../components/charts/ChartHelpers'
import { format } from 'date-fns'

export default function RevenuePage() {
  const [days,        setDays]        = useState(30)
  const [granularity, setGranularity] = useState('day')

  const timeline  = useAsync(() => getRevenueTimeline(days, granularity), [days, granularity])
  const categories= useAsync(() => getByCategory(days), [days])

  const timelineData = (timeline.data || []).map(d => ({
    ...d,
    label:  String(d.period?.value || d.period || '').slice(0, 10),
    margin: d.revenue > 0 ? parseFloat((d.profit / d.revenue * 100).toFixed(1)) : 0
  }))

  const catData = categories.data || []

  return (
    <div className='page'>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <h2 style={{ flex: 1, fontSize: 20, fontWeight: 700 }}>Revenue Analytics</h2>
        <div className='period-tabs'>
          {[7, 14, 30, 90, 365].map(d => (
            <button key={d} className={`period-tab${days === d ? ' active' : ''}`} onClick={() => setDays(d)}>
              {d === 365 ? '1Y' : `${d}D`}
            </button>
          ))}
        </div>
        <div className='period-tabs' style={{ marginLeft: 6 }}>
          {['day', 'week', 'month'].map(g => (
            <button key={g} className={`period-tab${granularity === g ? ' active' : ''}`} onClick={() => setGranularity(g)}
              style={{ textTransform: 'capitalize' }}>
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Revenue + Orders + Margin Composed Chart */}
      <div className='card' style={{ marginBottom: 14 }}>
        <div className='card-header'>
          <div>
            <div className='card-title'>Revenue, Profit & Margin</div>
            <div className='card-subtitle'>
              DATE_TRUNC(order_date, {granularity.toUpperCase()}) · {days} days · {timelineData.length} data points
            </div>
          </div>
        </div>
        <div className='card-body'>
          {timeline.loading ? (
            <div className='loader-wrap' style={{ padding: 40 }}><div className='spinner'/><div className='loader-text'>QUERYING BIGQUERY…</div></div>
          ) : timeline.error ? (
            <div className='error-box'>⚠ {timeline.error}</div>
          ) : (
            <ResponsiveContainer width='100%' height={300}>
              <ComposedChart data={timelineData} margin={{ top: 5, right: 20, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id='gRev' x1='0' y1='0' x2='0' y2='1'>
                    <stop offset='5%'  stopColor='#4285f4' stopOpacity={0.25} />
                    <stop offset='95%' stopColor='#4285f4' stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray='3 3' />
                <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={Math.max(0, Math.floor(timelineData.length / 7) - 1)} />
                <YAxis yAxisId='left'  tickFormatter={v => fmtUSD(v)} tick={{ fontSize: 10 }} />
                <YAxis yAxisId='right' orientation='right' tickFormatter={v => `${v}%`} tick={{ fontSize: 10 }} />
                <Tooltip content={<ChartTooltip formatter={(v, name) => name === 'Margin %' ? `${v}%` : fmtUSD(v)} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area yAxisId='left'  type='monotone' dataKey='revenue' fill='url(#gRev)' stroke='#4285f4' strokeWidth={2} name='Revenue' dot={false} />
                <Bar  yAxisId='left'  dataKey='profit'  fill='#34a853' fillOpacity={0.7} name='Profit' radius={[2,2,0,0]} />
                <Line yAxisId='right' type='monotone' dataKey='margin' stroke='#fbbc04' strokeWidth={2} dot={false} name='Margin %' />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Category deep-dive */}
      <div className='charts-2col'>
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Category Performance</div>
            <div className='card-subtitle'>SUM(revenue), SUM(profit), AVG(revenue) · GROUP BY category</div>
          </div>
          {categories.loading ? (
            <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner'/></div>
          ) : (
            <div className='table-wrap'>
              <table className='data-table'>
                <thead><tr><th>#</th><th>Category</th><th>Revenue</th><th>Profit</th><th>Margin</th><th>Orders</th><th>Units</th></tr></thead>
                <tbody>
                  {catData.map((c, i) => (
                    <tr key={c.category}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)' }}>{i + 1}</td>
                      <td style={{ fontWeight: 600 }}>{c.category}</td>
                      <td className='td-number' style={{ color: 'var(--blue2)' }}>{fmtUSD(c.revenue)}</td>
                      <td className='td-number' style={{ color: 'var(--green2)' }}>{fmtUSD(c.profit)}</td>
                      <td className='td-number' style={{ color: c.margin_pct >= 30 ? 'var(--green2)' : c.margin_pct >= 15 ? 'var(--yellow)' : 'var(--red2)' }}>
                        {c.margin_pct}%
                      </td>
                      <td className='td-number'>{fmtNum(c.orders)}</td>
                      <td className='td-muted'>{fmtNum(c.units_sold)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Orders per day distribution */}
        <div className='card'>
          <div className='card-header'>
            <div className='card-title'>Daily Order Volume</div>
            <div className='card-subtitle'>COUNT(*) per period</div>
          </div>
          <div className='card-body'>
            {timeline.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner'/></div>
            ) : (
              <ResponsiveContainer width='100%' height={280}>
                <AreaChart data={timelineData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id='gOrders' x1='0' y1='0' x2='0' y2='1'>
                      <stop offset='5%'  stopColor='#00bcd4' stopOpacity={0.3} />
                      <stop offset='95%' stopColor='#00bcd4' stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray='3 3' />
                  <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={Math.max(0, Math.floor(timelineData.length / 6) - 1)} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type='monotone' dataKey='orders' stroke='#00bcd4' fill='url(#gOrders)' strokeWidth={2} name='Orders' dot={false} />
                  <Area type='monotone' dataKey='avg_order_value' stroke='#fbbc04' fill='none' strokeWidth={1.5} strokeDasharray='4 2' name='Avg Order $' />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
