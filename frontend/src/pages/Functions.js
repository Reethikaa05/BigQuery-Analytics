import { useState } from 'react'
import { useAsync } from '../hooks/useAsync'
import { getFunctionsStatus, triggerAggregate, checkAlerts, getAlerts } from '../services/api'
import toast from 'react-hot-toast'

export default function FunctionsPage() {
  const { data: status } = useAsync(getFunctionsStatus)
  const { data: alerts, loading: alertsLoading, refetch: refetchAlerts } = useAsync(getAlerts)
  const [aggResult,   setAggResult]   = useState(null)
  const [alertResult, setAlertResult] = useState(null)
  const [aggLoading,  setAggLoading]  = useState(false)
  const [alertLoading,setAlertLoading]= useState(false)

  const FUNCTIONS_INFO = [
    {
      key:     'dataIngestion',
      name:    'dataIngestion',
      trigger: 'HTTP POST',
      desc:    'Receives sale records via HTTP and streams them into BigQuery using the streaming insert API. Validates fields, auto-generates transaction IDs, and handles batch inserts.',
      tags:    ['HTTP Trigger', 'Streaming Insert', 'Validation'],
      tagColors: ['var(--blue)', 'var(--green)', 'var(--yellow)'],
      route:   '/ingest',
      icon:    '📥',
      color:   'var(--blue)'
    },
    {
      key:     'salesAggregator',
      name:    'salesAggregator',
      trigger: 'HTTP + Cloud Scheduler',
      desc:    'Reads raw sales data from BigQuery, aggregates by region+category per day, deletes old aggregates, and writes fresh summaries to the daily_aggregates table. Schedulable via Cloud Scheduler.',
      tags:    ['Scheduled', 'BigQuery Job', 'Aggregation'],
      tagColors: ['var(--cyan)', 'var(--purple)', 'var(--green)'],
      icon:    '⚡',
      color:   'var(--yellow)',
      action:  async () => {
        setAggLoading(true)
        try {
          const res = await triggerAggregate(null)
          setAggResult(res)
          toast.success(`Aggregated ${res.aggregated} rows!`)
        } catch (err) { toast.error(err.message) }
        finally { setAggLoading(false) }
      },
      actionLabel: 'Run Aggregation',
      loading: aggLoading,
      result:  aggResult
    },
    {
      key:     'alertTrigger',
      name:    'alertTrigger',
      trigger: 'Pub/Sub + HTTP',
      desc:    'Monitors BigQuery for revenue drops, spikes, low order volumes, and margin alerts. Triggered by Cloud Pub/Sub on a schedule. Logs alerts back to the alerts table for dashboard display.',
      tags:    ['Pub/Sub', 'Anomaly Detection', 'Auto-logging'],
      tagColors: ['var(--red)', 'var(--yellow)', 'var(--blue)'],
      icon:    '🔔',
      color:   'var(--red)',
      action:  async () => {
        setAlertLoading(true)
        try {
          const res = await checkAlerts()
          setAlertResult(res)
          toast.success(`Alert check done — ${res.alerts_found} alert(s) found`)
          refetchAlerts()
        } catch (err) { toast.error(err.message) }
        finally { setAlertLoading(false) }
      },
      actionLabel: 'Check Alerts',
      loading: alertLoading,
      result:  alertResult
    }
  ]

  const deployedCount = (status?.functions || []).filter(f => f.deployed).length

  return (
    <div className='page'>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>Cloud Functions Hub</h2>
        <p style={{ fontSize: 13, color: 'var(--text2)' }}>
          3 Cloud Functions connected to BigQuery · {deployedCount}/3 deployed
        </p>
      </div>

      {/* Deployment Status Banner */}
      <div style={{ padding: '14px 18px', background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 10 }}>
          Deployment Status
        </div>
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {(status?.functions || FUNCTIONS_INFO).map((f, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: f.deployed ? 'var(--green2)' : 'var(--yellow)', flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text2)' }}>{f.name || f.key}</span>
              <span style={{ fontSize: 10, color: f.deployed ? 'var(--green2)' : 'var(--yellow)' }}>
                {f.deployed ? '● Deployed' : '○ Local fallback'}
              </span>
            </div>
          ))}
        </div>
        {deployedCount === 0 && (
          <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text3)', fontFamily: 'var(--font-mono)' }}>
            Functions use direct BigQuery calls as fallback when not deployed. Set CF_* URLs in .env to use deployed functions.
          </div>
        )}
      </div>

      {/* Function Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {FUNCTIONS_INFO.map(f => (
          <div key={f.key} className='function-card'>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <span style={{ fontSize: 22 }}>{f.icon}</span>
                  <div>
                    <div className='function-name'>{f.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--font-mono)' }}>
                      Trigger: {f.trigger}
                    </div>
                  </div>
                </div>
                <div className='function-desc'>{f.desc}</div>
                <div className='function-meta'>
                  {f.tags.map((tag, i) => (
                    <span key={tag} className='function-tag' style={{ background: `${f.tagColors[i]}22`, color: f.tagColors[i], border: `1px solid ${f.tagColors[i]}44` }}>
                      {tag}
                    </span>
                  ))}
                </div>

                {/* Result display */}
                {f.result && (
                  <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: '12px 14px', marginTop: 8 }}>
                    <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--font-mono)', marginBottom: 6 }}>
                      ✅ Result from {f.result.source === 'cloud_function' ? 'Cloud Function' : 'Direct BigQuery'}:
                    </div>
                    <pre style={{ fontSize: 11, color: 'var(--text2)', fontFamily: 'var(--font-mono)', overflow: 'auto', maxHeight: 140, whiteSpace: 'pre-wrap' }}>
                      {JSON.stringify(f.result, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              {/* Action Button */}
              {f.action && (
                <button className='btn btn-blue' style={{ flexShrink: 0, marginTop: 4 }} onClick={f.action} disabled={f.loading}>
                  {f.loading ? (
                    <><div className='spinner' style={{ width: 12, height: 12, borderWidth: 1.5 }} /> Running…</>
                  ) : (
                    <>▶ {f.actionLabel}</>
                  )}
                </button>
              )}
              {f.route && !f.action && (
                <a href={f.route} className='btn btn-ghost' style={{ flexShrink: 0, marginTop: 4 }}>
                  → Go to {f.name === 'dataIngestion' ? 'Ingestion' : 'Page'}
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Recent Alerts */}
      <div className='card' style={{ marginTop: 16 }}>
        <div className='card-header'>
          <div>
            <div className='card-title'>🔔 Alerts Log</div>
            <div className='card-subtitle'>Written by alertTrigger Cloud Function → alerts table</div>
          </div>
          <button className='btn btn-ghost btn-sm' onClick={refetchAlerts}>↻ Refresh</button>
        </div>
        {alertsLoading ? (
          <div className='loader-wrap' style={{ padding: 24 }}><div className='spinner'/></div>
        ) : (alerts || []).length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text3)', fontSize: 13 }}>
            No alerts yet. Click "Check Alerts" above to run the function.
          </div>
        ) : (
          <div className='table-wrap'>
            <table className='data-table'>
              <thead><tr><th>Type</th><th>Severity</th><th>Message</th><th>Metric</th><th>Value</th><th>Region</th><th>Resolved</th></tr></thead>
              <tbody>
                {(alerts || []).map((a, i) => (
                  <tr key={i}>
                    <td className='td-mono' style={{ fontSize: 10 }}>{a.alert_type}</td>
                    <td><span className={`badge badge-${a.severity}`}>{a.severity}</span></td>
                    <td style={{ fontSize: 12, maxWidth: 280, color: 'var(--text2)' }}>{a.message}</td>
                    <td className='td-muted' style={{ fontSize: 11 }}>{a.metric || '—'}</td>
                    <td className='td-number'>{a.value != null ? Number(a.value).toLocaleString() : '—'}</td>
                    <td className='td-muted'>{a.region || '—'}</td>
                    <td>
                      <span style={{ fontSize: 11, color: a.resolved ? 'var(--green2)' : 'var(--red2)' }}>
                        {a.resolved ? '✅ Yes' : '🔴 No'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
