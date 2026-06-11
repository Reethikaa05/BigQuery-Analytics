import { useState } from 'react'
import { runCustomQuery } from '../services/api'
import toast from 'react-hot-toast'

const SAMPLE_QUERIES = [
  {
    label: 'Monthly Revenue',
    sql: `SELECT
  FORMAT_DATE('%Y-%m', DATE(order_date)) AS month,
  ROUND(SUM(revenue), 2) AS revenue,
  ROUND(SUM(profit), 2) AS profit,
  COUNT(*) AS orders
FROM \`PROJECT_ID.sales_analytics.sales\`
GROUP BY month
ORDER BY month DESC
LIMIT 12`
  },
  {
    label: 'Top 5 Products',
    sql: `SELECT
  product_name,
  category,
  SUM(quantity) AS units_sold,
  ROUND(SUM(revenue), 2) AS revenue,
  ROUND(SUM(profit) / SUM(revenue) * 100, 1) AS margin_pct
FROM \`PROJECT_ID.sales_analytics.sales\`
GROUP BY product_name, category
ORDER BY revenue DESC
LIMIT 5`
  },
  {
    label: 'Revenue by Region & Category',
    sql: `SELECT
  region,
  category,
  ROUND(SUM(revenue), 2) AS revenue,
  COUNT(*) AS orders
FROM \`PROJECT_ID.sales_analytics.sales\`
WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
GROUP BY region, category
ORDER BY revenue DESC`
  },
  {
    label: 'Daily Orders (Last 7 Days)',
    sql: `SELECT
  DATE(order_date) AS day,
  COUNT(*) AS orders,
  ROUND(SUM(revenue), 2) AS revenue
FROM \`PROJECT_ID.sales_analytics.sales\`
WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
GROUP BY day
ORDER BY day DESC`
  },
  {
    label: 'Channel Performance',
    sql: `SELECT
  channel,
  COUNT(*) AS orders,
  ROUND(SUM(revenue), 2) AS revenue,
  ROUND(AVG(revenue), 2) AS avg_order,
  COUNT(DISTINCT customer_id) AS customers
FROM \`PROJECT_ID.sales_analytics.sales\`
GROUP BY channel
ORDER BY revenue DESC`
  }
]

export default function QueryPage() {
  const [sql,     setSql]     = useState(SAMPLE_QUERIES[0].sql)
  const [result,  setResult]  = useState(null)
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState(null)
  const [duration,setDuration]= useState(null)

  const runQuery = async () => {
    if (!sql.trim()) return toast.error('Enter a SQL query')
    setLoading(true); setError(null); setResult(null)
    const t0 = Date.now()
    try {
      const res = await runCustomQuery(sql)
      setResult(res)
      setDuration(Date.now() - t0)
      toast.success(`Query returned ${res.count} rows`)
    } catch (err) {
      setError(err.message)
      toast.error('Query failed')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runQuery()
  }

  const columns = result?.rows?.[0] ? Object.keys(result.rows[0]) : []

  const fmtCell = (val) => {
    if (val === null || val === undefined) return <span style={{ color: 'var(--text3)' }}>NULL</span>
    if (typeof val === 'object' && val.value) return String(val.value)
    if (typeof val === 'number') return val.toLocaleString()
    return String(val)
  }

  return (
    <div className='page'>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>🔍 SQL Explorer</h2>
        <p style={{ fontSize: 13, color: 'var(--text2)' }}>
          Run custom BigQuery SQL against the sales_analytics dataset
        </p>
      </div>

      {/* Sample Queries */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        <span style={{ fontSize: 11, color: 'var(--text3)', alignSelf: 'center', marginRight: 4 }}>Templates:</span>
        {SAMPLE_QUERIES.map(q => (
          <button key={q.label} onClick={() => setSql(q.sql)}
            className='btn btn-ghost btn-sm'
            style={{ fontSize: 11 }}>
            {q.label}
          </button>
        ))}
      </div>

      {/* SQL Editor */}
      <div className='sql-editor-wrap' style={{ marginBottom: 14 }}>
        <div className='sql-editor-header'>
          <span>BigQuery SQL · sales_analytics dataset</span>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <span style={{ opacity: 0.6 }}>⌘ + Enter to run</span>
            <button className='btn btn-blue btn-sm' onClick={runQuery} disabled={loading}>
              {loading ? (
                <><div className='spinner' style={{ width: 12, height: 12, borderWidth: 1.5 }} /> Running…</>
              ) : '▶ Run Query'}
            </button>
          </div>
        </div>
        <div className='sql-editor-body'>
          <textarea
            className='input sql-textarea'
            value={sql}
            onChange={e => setSql(e.target.value)}
            onKeyDown={handleKeyDown}
            style={{ border: 'none', borderRadius: 0, minHeight: 160, padding: '14px 16px' }}
          />
        </div>
        {(result || error || loading) && (
          <div className='sql-result-bar'>
            {loading && <span style={{ color: 'var(--blue2)' }}>⏳ Executing query…</span>}
            {result  && <><span style={{ color: 'var(--green2)' }}>✓ {result.count} rows</span><span>·</span><span>{duration}ms</span><span>·</span><span>BigQuery Standard SQL</span></>}
            {error   && <span style={{ color: 'var(--red2)' }}>✕ {error}</span>}
          </div>
        )}
      </div>

      {/* Error */}
      {error && <div className='error-box' style={{ marginBottom: 14 }}>⚠ {error}</div>}

      {/* Results Table */}
      {result?.rows?.length > 0 && (
        <div className='card'>
          <div className='card-header'>
            <div>
              <div className='card-title'>Query Results</div>
              <div className='card-subtitle'>{result.count} rows · {columns.length} columns · {duration}ms</div>
            </div>
            <button className='btn btn-ghost btn-sm' onClick={() => {
              const csv = [columns.join(','), ...result.rows.map(r => columns.map(c => r[c]).join(','))].join('\n')
              const a = document.createElement('a')
              a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
              a.download = 'query-results.csv'
              a.click()
              toast.success('CSV downloaded')
            }}>
              ↓ Export CSV
            </button>
          </div>
          <div className='table-wrap'>
            <table className='data-table'>
              <thead>
                <tr>{columns.map(c => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {result.rows.slice(0, 200).map((row, i) => (
                  <tr key={i}>
                    {columns.map(col => (
                      <td key={col} style={{
                        fontFamily: typeof row[col] === 'number' ? 'var(--font-mono)' : 'inherit',
                        fontSize:   typeof row[col] === 'number' ? 12 : 13,
                        color:      typeof row[col] === 'number' ? 'var(--blue2)' : 'var(--text)'
                      }}>
                        {fmtCell(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.count > 200 && (
            <div style={{ padding: '10px 16px', fontSize: 11, color: 'var(--text3)', borderTop: '1px solid var(--border)', fontFamily: 'var(--font-mono)' }}>
              Showing first 200 of {result.count} rows
            </div>
          )}
        </div>
      )}

      {!result && !loading && (
        <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text3)' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>🔍</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, marginBottom: 6 }}>Write a BigQuery SQL query above</div>
          <div style={{ fontSize: 12 }}>Results will appear here · Only SELECT queries are allowed</div>
        </div>
      )}
    </div>
  )
}
