import { NavLink } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { getHealth } from '../../services/api'

const NAV = [
  { section: 'Analytics',
    items: [
      { to: '/',          label: 'Overview',        icon: '⬡', end: true },
      { to: '/revenue',   label: 'Revenue',         icon: '📈' },
      { to: '/products',  label: 'Products',        icon: '📦' },
      { to: '/geography', label: 'Geography',       icon: '🌍' },
      { to: '/segments',  label: 'Segments',        icon: '👥' },
    ]
  },
  { section: 'Cloud Functions',
    items: [
      { to: '/functions', label: 'Functions Hub',   icon: '⚡' },
      { to: '/ingest',    label: 'Data Ingestion',  icon: '📥' },
      { to: '/alerts',    label: 'Alerts',          icon: '🔔' },
    ]
  },
  { section: 'Tools',
    items: [
      { to: '/query',     label: 'SQL Explorer',    icon: '🔍' },
    ]
  }
]

export default function Sidebar() {
  const [bqStatus, setBqStatus] = useState(null)

  useEffect(() => {
    getHealth()
      .then(d => setBqStatus({
        connected: d?.bigquery?.connected,
        isMock: d?.bigquery?.isMock
      }))
      .catch(() => setBqStatus({ connected: false, isMock: false }))
  }, [])

  return (
    <aside className='sidebar'>
      <div className='sidebar-header'>
        <div className='gcp-logo'>
          <div className='gcp-dots'>
            <div className='gcp-dot' style={{ background: '#4285f4' }} />
            <div className='gcp-dot' style={{ background: '#ea4335' }} />
            <div className='gcp-dot' style={{ background: '#34a853' }} />
            <div className='gcp-dot' style={{ background: '#fbbc04' }} />
          </div>
          <div>
            <div className='sidebar-title'>BigQuery</div>
            <div className='sidebar-subtitle'>Analytics Demo</div>
          </div>
        </div>
      </div>

      <nav className='sidebar-nav'>
        {NAV.map(section => (
          <div key={section.section} style={{ marginBottom: 8 }}>
            <div className='nav-section-label'>{section.section}</div>
            {section.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <span className='icon'>{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className='sidebar-footer'>
        <div className={`bq-pill${bqStatus === null ? '' : bqStatus.connected ? (bqStatus.isMock ? ' mock' : '') : ' offline'}`}>
          <span className='dot' />
          {bqStatus === null ? 'Checking…' : bqStatus.connected ? (bqStatus.isMock ? 'BigQuery (Mock)' : 'BigQuery Connected') : 'BigQuery Offline'}
        </div>
        {bqStatus && !bqStatus.connected && (
          <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 6, lineHeight: 1.5 }}>
            Set GCP_PROJECT_ID in .env<br/>and run: node scripts/setup-bigquery.js
          </div>
        )}
        {bqStatus?.connected && bqStatus?.isMock && (
          <div style={{ fontSize: 9, color: 'var(--yellow)', marginTop: 6, opacity: 0.7, lineHeight: 1.3 }}>
            Running locally on mock data. Add GCP credentials in .env to connect.
          </div>
        )}
      </div>
    </aside>
  )
}
