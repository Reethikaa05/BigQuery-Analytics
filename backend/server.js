require('dotenv').config()
const express         = require('express')
const cors            = require('cors')
const morgan          = require('morgan')
const { checkConnection } = require('./config/bigquery')

const app = express()

app.use(cors({ origin: ['http://localhost:3000', 'http://localhost:5173'] }))
app.use(express.json())
app.use(morgan('dev'))

// ── Routes ────────────────────────────────────────────────────
app.use('/api/analytics', require('./routes/analytics'))
app.use('/api/functions', require('./routes/functions'))

// ── Health ────────────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  const bq = await checkConnection()
  res.json({ server: 'ok', timestamp: new Date().toISOString(), bigquery: bq })
})

// ── 404 / Error ───────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, req, res, next) => res.status(500).json({ error: err.message }))

const PORT = process.env.PORT || 5000
app.listen(PORT, async () => {
  console.log(`\n🚀 Server → http://localhost:${PORT}`)
  const bq = await checkConnection()
  console.log(bq.connected
    ? `✅ BigQuery connected: ${bq.project} / ${bq.dataset}`
    : `⚠️  BigQuery not connected: ${bq.error}`)
  console.log('\nEndpoints:')
  console.log('  GET  /api/health')
  console.log('  GET  /api/analytics/overview')
  console.log('  GET  /api/analytics/revenue-timeline')
  console.log('  GET  /api/analytics/by-category')
  console.log('  GET  /api/analytics/by-region')
  console.log('  GET  /api/analytics/top-products')
  console.log('  GET  /api/analytics/by-channel')
  console.log('  GET  /api/analytics/by-segment')
  console.log('  GET  /api/analytics/sales-reps')
  console.log('  POST /api/analytics/custom-query')
  console.log('  POST /api/functions/ingest')
  console.log('  POST /api/functions/aggregate')
  console.log('  POST /api/functions/check-alerts\n')
})
