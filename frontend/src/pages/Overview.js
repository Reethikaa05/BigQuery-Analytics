import { useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { getOverview, getRevenueTimeline, getByCategory, getByChannel, getRecentTransactions } from '../services/api'
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { ChartTooltip, fmtUSD, fmtNum, CHART_COLORS } from '../components/charts/ChartHelpers'
import { format } from 'date-fns'

function KpiCard({ label, value, change, isUp, color, prefix, suffix }) {
  return (
    <div className={`kpi-card ${color}`}>
      <div className='kpi-label'>{label}</div>
      <div className='kpi-value'>{prefix}{typeof value === 'number' ? value.toLocaleString() : value}{suffix}</div>
      {change !== undefined && (
        <div className={`kpi-change ${change > 0 ? 'up' : change < 0 ? 'down' : 'neutral'}`}>
          {change > 0 ? '▲' : change < 0 ? '▼' : '—'}
          <span>{Math.abs(change)}%</span>
          <span className='kpi-change-note'>vs prev period</span>
        </div>
      )}
    </div>
  )
}

export default function Overview() {
  const [days, setDays] = useState(30)

  const overview  = useAsync(() => getOverview(days),              [days])
  const timeline  = useAsync(() => getRevenueTimeline(days, 'day'),[days])
  const categories= useAsync(() => getByCategory(days),            [days])
  const channels  = useAsync(() => getByChannel(days),             [days])
  const recent    = useAsync(() => getRecentTransactions(10),      [])

  const kv = overview.data || {}

  // Format timeline for recharts
  const timelineData = (timeline.data || []).map(d => ({
    ...d,
    label: d.period?.value
      ? format(new Date(d.period.value), days <= 30 ? 'MMM d' : 'MMM d')
      : String(d.period || ''),
    revenue: d.revenue,
    profit:  d.profit
  }))

  return (
    <div className='page'>
      {/* Topbar controls */}
      <div className='topbar' style={{ position: 'static', background: 'transparent', border: 'none', padding: '0 0 20px 0', height: 'auto' }}>
        <div className='topbar-title'>Sales Overview</div>
        <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--font-mono)', marginRight: 8 }}>
          BigQuery SQL · {kv.total_orders?.toLocaleString() || '—'} rows
        </div>
        <div className='period-tabs'>
          {[7, 30, 90, 365].map(d => (
            <button key={d} className={`period-tab${days === d ? ' active' : ''}`} onClick={() => setDays(d)}>
              {d === 365 ? '1Y' : `${d}D`}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      {overview.loading ? (
        <div className='kpi-grid'>
          {[...Array(5)].map((_, i) => (
            <div key={i} className='kpi-card' style={{ opacity: 0.4, animation: `fadeUp 0.4s ease ${i*0.08}s both` }}>
              <div className='kpi-label'>Loading…</div>
              <div className='kpi-value'>—</div>
            </div>
          ))}
        </div>
      ) : overview.error ? (
        <div className='error-box' style={{ marginBottom: 20 }}>⚠ {overview.error}</div>
      ) : (
        <div className='kpi-grid'>
          <KpiCard label='Total Revenue'      value={fmtUSD(kv.total_revenue)}   change={kv.revenue_growth}  isUp={kv.revenue_growth >= 0} color='blue'   />
          <KpiCard label='Total Orders'       value={fmtNum(kv.total_orders)}    change={kv.orders_growth}   isUp={kv.orders_growth >= 0}  color='green'  />
          <KpiCard label='Gross Profit'       value={fmtUSD(kv.total_profit)}    color='cyan'   />
          <KpiCard label='Avg Order Value'    value={fmtUSD(kv.avg_order_value)} color='yellow' />
          <KpiCard label='Profit Margin'      value={`${kv.profit_margin_pct}%`} color='green'  />
        </div>
      )}

      {/* Revenue Timeline + Category Breakdown */}
      <div className='charts-2col'>
        <div className='card'>
          <div className='card-header'>
            <div>
              <div className='card-title'>Revenue & Profit Timeline</div>
              <div className='card-subtitle'>SELECT DATE_TRUNC(order_date, DAY), SUM(revenue) … GROUP BY period</div>
            </div>
          </div>
          <div className='card-body'>
            {timeline.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner' /></div>
            ) : (
              <ResponsiveContainer width='100%' height={220}>
                <AreaChart data={timelineData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id='gradRev' x1='0' y1='0' x2='0' y2='1'>
                      <stop offset='5%'  stopColor='#4285f4' stopOpacity={0.3} />
                      <stop offset='95%' stopColor='#4285f4' stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id='gradProfit' x1='0' y1='0' x2='0' y2='1'>
                      <stop offset='5%'  stopColor='#34a853' stopOpacity={0.3} />
                      <stop offset='95%' stopColor='#34a853' stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray='3 3' />
                  <XAxis dataKey='label' tick={{ fontSize: 10 }} interval={Math.floor(timelineData.length / 6)} />
                  <YAxis tickFormatter={v => fmtUSD(v)} tick={{ fontSize: 10 }} />
                  <Tooltip content={<ChartTooltip formatter={(v) => fmtUSD(v)} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type='monotone' dataKey='revenue' stroke='#4285f4' fill='url(#gradRev)'    strokeWidth={2} name='Revenue' dot={false} />
                  <Area type='monotone' dataKey='profit'  stroke='#34a853' fill='url(#gradProfit)' strokeWidth={2} name='Profit'  dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Category Bar */}
        <div className='card'>
          <div className='card-header'>
            <div>
              <div className='card-title'>Revenue by Category</div>
              <div className='card-subtitle'>GROUP BY category ORDER BY revenue DESC</div>
            </div>
          </div>
          <div className='card-body'>
            {categories.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner' /></div>
            ) : (
              <ResponsiveContainer width='100%' height={220}>
                <BarChart data={categories.data || []} layout='vertical' margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray='3 3' />
                  <XAxis type='number' tickFormatter={v => fmtUSD(v)} tick={{ fontSize: 9 }} />
                  <YAxis type='category' dataKey='category' tick={{ fontSize: 10 }} width={90} />
                  <Tooltip content={<ChartTooltip formatter={v => fmtUSD(v)} />} />
                  <Bar dataKey='revenue' name='Revenue' radius={[0, 4, 4, 0]}>
                    {(categories.data || []).map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Channel Donut + Recent Transactions */}
      <div className='charts-2col'>
        <div className='card'>
          <div className='card-header'>
            <div>
              <div className='card-title'>Recent Transactions</div>
              <div className='card-subtitle'>SELECT * FROM sales ORDER BY order_date DESC LIMIT 10</div>
            </div>
          </div>
          <div className='table-wrap'>
            {recent.loading ? (
              <div className='loader-wrap' style={{ padding: 24 }}><div className='spinner' /></div>
            ) : (
              <table className='data-table'>
                <thead>
                  <tr><th>ID</th><th>Product</th><th>Category</th><th>Region</th><th>Revenue</th><th>Channel</th></tr>
                </thead>
                <tbody>
                  {(recent.data || []).map((r, i) => (
                    <tr key={i}>
                      <td className='td-mono'>{r.transaction_id}</td>
                      <td style={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.product_name}</td>
                      <td><span style={{ fontSize: 10, color: 'var(--blue2)' }}>{r.category}</span></td>
                      <td className='td-muted'>{r.region}</td>
                      <td className='td-number' style={{ color: 'var(--green2)', fontWeight: 600 }}>{fmtUSD(r.revenue)}</td>
                      <td className='td-muted' style={{ fontSize: 11 }}>{r.channel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className='card'>
          <div className='card-header'>
            <div>
              <div className='card-title'>Revenue by Channel</div>
              <div className='card-subtitle'>GROUP BY channel ORDER BY revenue DESC</div>
            </div>
          </div>
          <div className='card-body'>
            {channels.loading ? (
              <div className='loader-wrap' style={{ padding: 32 }}><div className='spinner' /></div>
            ) : (
              <>
                <ResponsiveContainer width='100%' height={180}>
                  <PieChart>
                    <Pie data={channels.data || []} dataKey='revenue' nameKey='channel'
                      cx='50%' cy='50%' outerRadius={70} innerRadius={40}>
                      {(channels.data || []).map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip formatter={v => fmtUSD(v)} />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ marginTop: 8 }}>
                  {(channels.data || []).map((c, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: CHART_COLORS[i % CHART_COLORS.length], flexShrink: 0 }} />
                        <span style={{ color: 'var(--text)' }}>{c.channel}</span>
                      </div>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text2)' }}>{fmtUSD(c.revenue)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
