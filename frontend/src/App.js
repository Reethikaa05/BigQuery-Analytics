import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import Sidebar   from './components/layout/Sidebar'
import Overview  from './pages/Overview'
import Revenue   from './pages/Revenue'
import Products  from './pages/Products'
import Geography from './pages/Geography'
import Functions from './pages/Functions'
import Ingest    from './pages/Ingest'
import Query     from './pages/Query'
import './styles/globals.css'

const PAGE_TITLES = {
  '/':          'Sales Overview',
  '/revenue':   'Revenue Analytics',
  '/products':  'Product Analytics',
  '/geography': 'Geography & Segments',
  '/functions': 'Cloud Functions Hub',
  '/ingest':    'Data Ingestion',
  '/alerts':    'Alerts',
  '/query':     'SQL Explorer',
}

function Topbar() {
  const location = useLocation()
  const title    = PAGE_TITLES[location.pathname] || 'BigQuery Analytics'
  return (
    <header className='topbar'>
      <div className='topbar-title'>{title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'var(--font-mono)', padding: '3px 8px', background: 'var(--bg3)', borderRadius: 4, border: '1px solid var(--border)' }}>
          Google BigQuery + Cloud Functions
        </div>
      </div>
    </header>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <div className='app'>
        <Sidebar />
        <div className='main'>
          <Topbar />
          <Routes>
            <Route path='/'          element={<Overview  />} />
            <Route path='/revenue'   element={<Revenue   />} />
            <Route path='/products'  element={<Products  />} />
            <Route path='/geography' element={<Geography />} />
            <Route path='/segments'  element={<Geography />} />
            <Route path='/functions' element={<Functions />} />
            <Route path='/ingest'    element={<Ingest    />} />
            <Route path='/alerts'    element={<Functions />} />
            <Route path='/query'     element={<Query     />} />
          </Routes>
        </div>
      </div>
      <Toaster position='top-right' toastOptions={{
        style: {
          background: 'var(--bg2)', color: 'var(--text)',
          border: '1px solid var(--border2)', fontSize: 13,
          fontFamily: "'DM Sans', sans-serif"
        },
        success: { iconTheme: { primary: '#34a853', secondary: '#fff' } },
        error:   { iconTheme: { primary: '#ea4335', secondary: '#fff' } }
      }} />
    </BrowserRouter>
  )
}
