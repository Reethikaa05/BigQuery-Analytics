import { useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { getTopProducts } from '../services/api'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { ChartTooltip, fmtUSD, fmtNum, CHART_COLORS } from '../components/charts/ChartHelpers'

export default function ProductsPage() {
  const [days, setDays] = useState(30)
  const { data, loading, error } = useAsync(() => getTopProducts(days, 15), [days])

  const topRevenue = (data || []).slice(0, 8)
  const maxRev = Math.max(...topRevenue.map(p => p.revenue), 1)

  return (
    <div className='page'>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <h2 style={{ flex: 1, fontSize: 20, fontWeight: 700 }}>Product Analytics</h2>
        <div className='period-tabs'>
          {[7, 30, 90, 365].map(d => (
            <button key={d} className={`period-tab${days === d ? ' active' : ''}`} onClick={() => setDays(d)}>
              {d === 365 ? '1Y' : `${d}D`}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className='loader-wrap'><div className='spinner'/><div className='loader-text'>QUERYING BIGQUERY…</div></div>
      ) : error ? (
        <div className='error-box'>⚠ {error}</div>
      ) : (
        <>
          {/* Top Products Bar */}
          <div className='card' style={{ marginBottom: 14 }}>
            <div className='card-header'>
              <div className='card-title'>Top Products by Revenue</div>
              <div className='card-subtitle'>SELECT product_name, SUM(revenue) … ORDER BY revenue DESC LIMIT 8</div>
            </div>
            <div className='card-body'>
              <ResponsiveContainer width='100%' height={240}>
                <BarChart data={topRevenue} layout='vertical' margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray='3 3' />
                  <XAxis type='number' tickFormatter={v => fmtUSD(v)} tick={{ fontSize: 10 }} />
                  <YAxis type='category' dataKey='product_name' tick={{ fontSize: 10 }} width={130} />
                  <Tooltip content={<ChartTooltip formatter={v => fmtUSD(v)} />} />
                  <Bar dataKey='revenue' name='Revenue' radius={[0, 4, 4, 0]}>
                    {topRevenue.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Full table */}
          <div className='card'>
            <div className='card-header'>
              <div className='card-title'>All Products Performance</div>
              <div className='card-subtitle'>GROUP BY product_id, product_name · ORDER BY revenue DESC</div>
            </div>
            <div className='table-wrap'>
              <table className='data-table'>
                <thead><tr><th>#</th><th>Product</th><th>Category</th><th>Revenue</th><th>Units Sold</th><th>Orders</th><th>Profit</th><th>Margin</th><th>Avg Price</th></tr></thead>
                <tbody>
                  {(data || []).map((p, i) => (
                    <tr key={p.product_id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text3)' }}>{i + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{p.product_name}</div>
                        <div style={{ width: `${Math.round(p.revenue / maxRev * 100)}%`, height: 2, background: CHART_COLORS[i % CHART_COLORS.length], marginTop: 4, borderRadius: 2, opacity: 0.6 }} />
                      </td>
                      <td><span style={{ fontSize: 10, color: 'var(--blue2)', fontFamily: 'var(--font-mono)' }}>{p.category}</span></td>
                      <td className='td-number' style={{ color: 'var(--blue2)' }}>{fmtUSD(p.revenue)}</td>
                      <td className='td-number'>{fmtNum(p.units_sold)}</td>
                      <td className='td-number'>{fmtNum(p.orders)}</td>
                      <td className='td-number' style={{ color: 'var(--green2)' }}>{fmtUSD(p.profit)}</td>
                      <td className='td-number' style={{ color: p.margin_pct >= 30 ? 'var(--green2)' : p.margin_pct >= 15 ? 'var(--yellow)' : 'var(--red2)' }}>
                        {p.margin_pct}%
                      </td>
                      <td className='td-muted'>{fmtUSD(p.avg_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
