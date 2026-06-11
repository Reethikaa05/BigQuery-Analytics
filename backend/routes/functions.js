const router = require('express').Router()
const axios  = require('axios')
const { runQuery, insertRows, DATASET } = require('../config/bigquery')

const CF_URLS = {
  salesAggregator: process.env.CF_SALES_AGGREGATOR_URL,
  dataIngestion:   process.env.CF_DATA_INGESTION_URL,
  alertTrigger:    process.env.CF_ALERT_TRIGGER_URL
}

// ── POST /api/functions/ingest ────────────────────────────────
// Calls the Cloud Function to ingest a new sale record
router.post('/ingest', async (req, res) => {
  try {
    const saleData = req.body

    if (CF_URLS.dataIngestion && !CF_URLS.dataIngestion.includes('REGION')) {
      // Call deployed Cloud Function
      const cfRes = await axios.post(CF_URLS.dataIngestion, saleData)
      return res.json({ source: 'cloud_function', ...cfRes.data })
    }

    // Fallback: direct BigQuery insert (simulates what the CF would do)
    const row = {
      transaction_id:   `TXN-${Date.now()}`,
      order_date:       new Date().toISOString(),
      product_id:       saleData.product_id   || 'P001',
      product_name:     saleData.product_name || 'Demo Product',
      category:         saleData.category     || 'Electronics',
      region:           saleData.region        || 'North America',
      country:          saleData.country       || 'US',
      customer_id:      saleData.customer_id  || `CUST-${Date.now()}`,
      customer_segment: saleData.customer_segment || 'SMB',
      quantity:         Number(saleData.quantity)   || 1,
      unit_price:       Number(saleData.unit_price) || 99,
      discount:         Number(saleData.discount)   || 0,
      revenue:          Number(saleData.revenue)    || 99,
      cost:             Number(saleData.cost)       || 50,
      profit:           Number(saleData.profit)     || 49,
      channel:          saleData.channel      || 'Direct',
      sales_rep:        saleData.sales_rep    || null,
      ingested_at:      new Date().toISOString()
    }

    await insertRows('sales', [row])
    res.json({
      source:   'direct_bigquery',
      message:  'Sale ingested via BigQuery streaming insert',
      note:     'Deploy Cloud Function for production use',
      record:   row
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/functions/aggregate ────────────────────────────
// Triggers the sales aggregator Cloud Function
router.post('/aggregate', async (req, res) => {
  try {
    const { date } = req.body
    const targetDate = date || new Date().toISOString().split('T')[0]

    if (CF_URLS.salesAggregator && !CF_URLS.salesAggregator.includes('REGION')) {
      const cfRes = await axios.post(CF_URLS.salesAggregator, { date: targetDate })
      return res.json({ source: 'cloud_function', ...cfRes.data })
    }

    // Simulate: run the aggregation query directly
    const sql = `
      SELECT
        DATE(order_date)      AS agg_date,
        region,
        category,
        ROUND(SUM(revenue),2) AS total_revenue,
        COUNT(*)              AS total_orders,
        ROUND(SUM(profit),2)  AS total_profit,
        ROUND(AVG(revenue),2) AS avg_order_val
      FROM \`${process.env.GCP_PROJECT_ID}.${DATASET}.sales\`
      WHERE DATE(order_date) = @targetDate
      GROUP BY agg_date, region, category
    `
    const rows = await runQuery(sql, { targetDate })

    // Insert into daily_aggregates
    if (rows.length > 0) {
      const aggRows = rows.map(r => ({
        ...r,
        agg_date:    String(r.agg_date?.value || r.agg_date || targetDate),
        computed_at: new Date().toISOString()
      }))
      await insertRows('daily_aggregates', aggRows)
    }

    res.json({
      source:    'direct_bigquery',
      date:      targetDate,
      aggregated: rows.length,
      rows,
      note:      'Deploy Cloud Function to run this on a schedule'
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/functions/check-alerts ─────────────────────────
// Calls alert trigger Cloud Function
router.post('/check-alerts', async (req, res) => {
  try {
    if (CF_URLS.alertTrigger && !CF_URLS.alertTrigger.includes('REGION')) {
      const cfRes = await axios.post(CF_URLS.alertTrigger, req.body)
      return res.json({ source: 'cloud_function', ...cfRes.data })
    }

    // Simulate alert check with a BQ query
    const sql = `
      WITH daily_revenue AS (
        SELECT
          region,
          SUM(revenue) AS today_revenue
        FROM \`${process.env.GCP_PROJECT_ID}.${DATASET}.sales\`
        WHERE DATE(order_date) = DATE_SUB(CURRENT_DATE(), INTERVAL 0 DAY)
        GROUP BY region
      ),
      prev_week AS (
        SELECT
          region,
          AVG(daily_rev) AS avg_revenue
        FROM (
          SELECT region, DATE(order_date) AS d, SUM(revenue) AS daily_rev
          FROM \`${process.env.GCP_PROJECT_ID}.${DATASET}.sales\`
          WHERE order_date BETWEEN TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 14 DAY)
                               AND TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
          GROUP BY region, d
        )
        GROUP BY region
      )
      SELECT
        d.region,
        d.today_revenue,
        p.avg_revenue,
        ROUND((d.today_revenue - p.avg_revenue) / NULLIF(p.avg_revenue,0) * 100, 1) AS change_pct
      FROM daily_revenue d
      LEFT JOIN prev_week p USING(region)
      WHERE ABS((d.today_revenue - p.avg_revenue) / NULLIF(p.avg_revenue,0)) > 0.10
      ORDER BY change_pct ASC
    `
    const rows = await runQuery(sql)
    const alerts = rows.map(r => ({
      region:    r.region,
      change_pct:r.change_pct,
      severity:  Math.abs(r.change_pct) > 25 ? 'high' : 'medium',
      type:      r.change_pct < 0 ? 'revenue_drop' : 'revenue_spike'
    }))

    res.json({ source: 'direct_bigquery', alerts, checked_at: new Date().toISOString(), note: 'Deploy Cloud Function to run automatically' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/functions/alerts ─────────────────────────────────
router.get('/alerts', async (req, res) => {
  try {
    const sql = `
      SELECT * FROM \`${process.env.GCP_PROJECT_ID}.${DATASET}.alerts\`
      ORDER BY triggered_at DESC
      LIMIT 20
    `
    const rows = await runQuery(sql)
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/functions/status ─────────────────────────────────
router.get('/status', (req, res) => {
  res.json({
    functions: Object.entries(CF_URLS).map(([name, url]) => ({
      name,
      url,
      deployed: url && !url.includes('REGION') && !url.includes('PROJECT_ID'),
      description: {
        salesAggregator: 'Runs daily to aggregate sales into daily_aggregates table',
        dataIngestion:   'HTTP trigger to stream new sale records into BigQuery',
        alertTrigger:    'Pub/Sub triggered — checks thresholds and logs alerts'
      }[name]
    }))
  })
})

module.exports = router
