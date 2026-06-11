const router    = require('express').Router()
const { runQuery, DATASET } = require('../config/bigquery')

const tbl = (name) => `\`${process.env.GCP_PROJECT_ID}.${DATASET}.${name}\``

// ── GET /api/analytics/overview ───────────────────────────────
// KPI totals — total revenue, orders, profit, avg order value
router.get('/overview', async (req, res) => {
  try {
    const { days = 30 } = req.query

    const sql = `
      SELECT
        ROUND(SUM(revenue), 2)                    AS total_revenue,
        COUNT(*)                                   AS total_orders,
        ROUND(SUM(profit), 2)                      AS total_profit,
        ROUND(AVG(revenue), 2)                     AS avg_order_value,
        ROUND(SUM(profit) / NULLIF(SUM(revenue),0) * 100, 1) AS profit_margin_pct,
        COUNT(DISTINCT customer_id)                AS unique_customers,
        COUNT(DISTINCT product_id)                 AS products_sold
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
    `
    const [row] = await runQuery(sql, { days: Number(days) })

    // Also get previous period for comparison
    const prevSql = `
      SELECT ROUND(SUM(revenue), 2) AS prev_revenue, COUNT(*) AS prev_orders
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days2 DAY)
        AND order_date <  TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
    `
    const [prev] = await runQuery(prevSql, { days: Number(days), days2: Number(days) * 2 })

    res.json({
      ...row,
      revenue_growth: prev.prev_revenue
        ? parseFloat(((row.total_revenue - prev.prev_revenue) / prev.prev_revenue * 100).toFixed(1))
        : 0,
      orders_growth: prev.prev_orders
        ? parseFloat(((row.total_orders - prev.prev_orders) / prev.prev_orders * 100).toFixed(1))
        : 0
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/revenue-timeline ───────────────────────
// Daily revenue over N days
router.get('/revenue-timeline', async (req, res) => {
  try {
    const { days = 30, granularity = 'day' } = req.query

    const dateTrunc = granularity === 'week'  ? 'WEEK'  :
                      granularity === 'month' ? 'MONTH' : 'DAY'

    const sql = `
      SELECT
        DATE_TRUNC(DATE(order_date), ${dateTrunc}) AS period,
        ROUND(SUM(revenue), 2)  AS revenue,
        ROUND(SUM(profit), 2)   AS profit,
        COUNT(*)                AS orders,
        ROUND(AVG(revenue), 2)  AS avg_order_value
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY period
      ORDER BY period ASC
    `
    const rows = await runQuery(sql, { days: Number(days) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/by-category ───────────────────────────
// Revenue, orders, profit by category
router.get('/by-category', async (req, res) => {
  try {
    const { days = 30 } = req.query
    const sql = `
      SELECT
        category,
        ROUND(SUM(revenue), 2)                              AS revenue,
        COUNT(*)                                             AS orders,
        ROUND(SUM(profit), 2)                               AS profit,
        ROUND(SUM(profit)/NULLIF(SUM(revenue),0)*100, 1)   AS margin_pct,
        ROUND(AVG(revenue), 2)                              AS avg_order_value,
        SUM(quantity)                                        AS units_sold
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY category
      ORDER BY revenue DESC
    `
    const rows = await runQuery(sql, { days: Number(days) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/by-region ─────────────────────────────
// Revenue breakdown by region and country
router.get('/by-region', async (req, res) => {
  try {
    const { days = 30 } = req.query
    const sql = `
      SELECT
        region,
        country,
        ROUND(SUM(revenue), 2) AS revenue,
        COUNT(*)                AS orders,
        ROUND(SUM(profit), 2)  AS profit,
        ROUND(AVG(revenue), 2) AS avg_order_value
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY region, country
      ORDER BY revenue DESC
    `
    const rows = await runQuery(sql, { days: Number(days) })

    // Group by region
    const byRegion = {}
    rows.forEach(r => {
      if (!byRegion[r.region]) byRegion[r.region] = { region: r.region, revenue: 0, orders: 0, countries: [] }
      byRegion[r.region].revenue += r.revenue
      byRegion[r.region].orders  += r.orders
      byRegion[r.region].countries.push(r)
    })

    res.json({
      byRegion: Object.values(byRegion).sort((a,b) => b.revenue - a.revenue),
      byCountry: rows.slice(0, 15)
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/top-products ──────────────────────────
router.get('/top-products', async (req, res) => {
  try {
    const { days = 30, limit = 10 } = req.query
    const sql = `
      SELECT
        product_id,
        product_name,
        category,
        ROUND(SUM(revenue), 2)                           AS revenue,
        SUM(quantity)                                     AS units_sold,
        COUNT(*)                                          AS orders,
        ROUND(SUM(profit), 2)                            AS profit,
        ROUND(SUM(profit)/NULLIF(SUM(revenue),0)*100, 1) AS margin_pct,
        ROUND(AVG(unit_price), 2)                        AS avg_price
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY product_id, product_name, category
      ORDER BY revenue DESC
      LIMIT @lim
    `
    const rows = await runQuery(sql, { days: Number(days), lim: Number(limit) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/by-channel ────────────────────────────
router.get('/by-channel', async (req, res) => {
  try {
    const { days = 30 } = req.query
    const sql = `
      SELECT
        channel,
        ROUND(SUM(revenue), 2) AS revenue,
        COUNT(*)                AS orders,
        ROUND(SUM(profit), 2)  AS profit,
        ROUND(AVG(revenue), 2) AS avg_order_value,
        COUNT(DISTINCT customer_id) AS customers
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY channel
      ORDER BY revenue DESC
    `
    const rows = await runQuery(sql, { days: Number(days) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/by-segment ────────────────────────────
router.get('/by-segment', async (req, res) => {
  try {
    const { days = 30 } = req.query
    const sql = `
      SELECT
        customer_segment,
        ROUND(SUM(revenue), 2)        AS revenue,
        COUNT(*)                       AS orders,
        COUNT(DISTINCT customer_id)    AS customers,
        ROUND(AVG(revenue), 2)         AS avg_order_value,
        ROUND(SUM(profit), 2)          AS profit
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY customer_segment
      ORDER BY revenue DESC
    `
    const rows = await runQuery(sql, { days: Number(days) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/sales-reps ────────────────────────────
router.get('/sales-reps', async (req, res) => {
  try {
    const { days = 30 } = req.query
    const sql = `
      SELECT
        COALESCE(sales_rep, 'Self-Service') AS sales_rep,
        ROUND(SUM(revenue), 2)  AS revenue,
        COUNT(*)                 AS orders,
        ROUND(SUM(profit), 2)   AS profit,
        ROUND(AVG(revenue), 2)  AS avg_deal_size
      FROM ${tbl('sales')}
      WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL @days DAY)
      GROUP BY sales_rep
      ORDER BY revenue DESC
      LIMIT 10
    `
    const rows = await runQuery(sql, { days: Number(days) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/analytics/recent-transactions ────────────────────
router.get('/recent-transactions', async (req, res) => {
  try {
    const { limit = 20 } = req.query
    const sql = `
      SELECT
        transaction_id, order_date, product_name, category,
        region, customer_segment, quantity, revenue, profit, channel
      FROM ${tbl('sales')}
      ORDER BY order_date DESC
      LIMIT @lim
    `
    const rows = await runQuery(sql, { lim: Number(limit) })
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/analytics/custom-query ─────────────────────────
// Run a custom BigQuery SQL query (demo of direct BQ access)
router.post('/custom-query', async (req, res) => {
  try {
    const { sql } = req.body
    if (!sql) return res.status(400).json({ error: 'SQL query required' })

    // Safety: only allow SELECT
    const trimmed = sql.trim().toUpperCase()
    if (!trimmed.startsWith('SELECT') && !trimmed.startsWith('WITH')) {
      return res.status(400).json({ error: 'Only SELECT queries are allowed' })
    }

    const rows = await runQuery(sql)
    res.json({ rows, count: rows.length })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
