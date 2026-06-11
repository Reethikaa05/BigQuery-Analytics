export const ChartTooltip = ({ active, payload, label, formatter }) => {
  if (!active || !payload?.length) return null
  return (
    <div className='chart-tooltip'>
      <div className='tooltip-label'>{label}</div>
      {payload.map((p, i) => (
        <div key={i} className='tooltip-row'>
          <div className='tooltip-dot' style={{ background: p.color }} />
          <span className='tooltip-name'>{p.name}</span>
          <span className='tooltip-value'>
            {formatter ? formatter(p.value, p.name) : p.value?.toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  )
}

export const fmtUSD = (v) => v >= 1e6 ? `$${(v/1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v/1e3).toFixed(1)}k` : `$${(v||0).toFixed(0)}`
export const fmtNum = (v) => v >= 1e6 ? `${(v/1e6).toFixed(1)}M`  : v >= 1e3 ? `${(v/1e3).toFixed(1)}k`  : (v||0).toLocaleString()
export const fmtPct = (v) => `${(v||0).toFixed(1)}%`

export const CHART_COLORS = ['#4285f4','#34a853','#fbbc04','#ea4335','#00bcd4','#9c27b0','#ff9800','#607d8b']
