import axios from 'axios'

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  timeout: 30000
})

api.interceptors.response.use(
  res => res.data,
  err => Promise.reject(new Error(err.response?.data?.error || err.message))
)

// ── Analytics ─────────────────────────────────────────────────
export const getOverview          = (days = 30) => api.get('/analytics/overview',             { params: { days } })
export const getRevenueTimeline   = (days = 30, granularity = 'day') => api.get('/analytics/revenue-timeline', { params: { days, granularity } })
export const getByCategory        = (days = 30) => api.get('/analytics/by-category',          { params: { days } })
export const getByRegion          = (days = 30) => api.get('/analytics/by-region',            { params: { days } })
export const getTopProducts       = (days = 30, limit = 10) => api.get('/analytics/top-products', { params: { days, limit } })
export const getByChannel         = (days = 30) => api.get('/analytics/by-channel',           { params: { days } })
export const getBySegment         = (days = 30) => api.get('/analytics/by-segment',           { params: { days } })
export const getSalesReps         = (days = 30) => api.get('/analytics/sales-reps',           { params: { days } })
export const getRecentTransactions= (limit = 20) => api.get('/analytics/recent-transactions', { params: { limit } })
export const runCustomQuery       = (sql)        => api.post('/analytics/custom-query',        { sql })

// ── Cloud Functions ───────────────────────────────────────────
export const ingestSale           = (data)       => api.post('/functions/ingest',       data)
export const triggerAggregate     = (date)       => api.post('/functions/aggregate',    { date })
export const checkAlerts          = ()           => api.post('/functions/check-alerts', {})
export const getAlerts            = ()           => api.get('/functions/alerts')
export const getFunctionsStatus   = ()           => api.get('/functions/status')

// ── Health ────────────────────────────────────────────────────
export const getHealth = () => api.get('/health')
