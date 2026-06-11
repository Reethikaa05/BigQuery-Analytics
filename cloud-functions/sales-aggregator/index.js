/**
 * Cloud Function: salesAggregator
 * Type: HTTP Trigger (also schedulable via Cloud Scheduler)
 *
 * Reads from sales table, aggregates by region+category per day,
 * and writes results into daily_aggregates table.
 *
 * Deploy command:
 *   gcloud functions deploy salesAggregator \
 *     --runtime nodejs20 \
 *     --trigger-http \
 *     --allow-unauthenticated \
 *     --region us-central1 \
 *     --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics
 *
 * Schedule via Cloud Scheduler (runs daily at 1am UTC):
 *   gcloud scheduler jobs create http sales-daily-agg \
 *     --schedule="0 1 * * *" \
 *     --uri="https://REGION-PROJECT.cloudfunctions.net/salesAggregator" \
 *     --message-body='{"date":"AUTO"}' \
 *     --time-zone="UTC"
 */
const { BigQuery } = require('@google-cloud/bigquery')

const bigquery   = new BigQuery()
const PROJECT_ID = process.env.GCP_PROJECT_ID
const DATASET    = process.env.BQ_DATASET || 'sales_analytics'

exports.salesAggregator = async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*')

  const startTime = Date.now()
  const body      = req.body || {}

  // Determine target date (yesterday if auto/not specified)
  let targetDate = body.date
  if (!targetDate || targetDate === 'AUTO') {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    targetDate = d.toISOString().split('T')[0]
  }

  console.log(`[salesAggregator] Running for date: ${targetDate}`)

  try {
    // Step 1: Aggregate sales data
    const aggSQL = `
      SELECT
        DATE(order_date)      AS agg_date,
        region,
        category,
        ROUND(SUM(revenue),2) AS total_revenue,
        COUNT(*)              AS total_orders,
        ROUND(SUM(profit),2)  AS total_profit,
        ROUND(AVG(revenue),2) AS avg_order_val
      FROM \`${PROJECT_ID}.${DATASET}.sales\`
      WHERE DATE(order_date) = @targetDate
      GROUP BY agg_date, region, category
      ORDER BY total_revenue DESC
    `
    const [aggRows] = await bigquery.query({
      query: aggSQL,
      params: { targetDate },
      useLegacySql: false
    })

    console.log(`[salesAggregator] Found ${aggRows.length} groups to aggregate`)

    if (aggRows.length === 0) {
      return res.status(200).json({
        success:    true,
        date:       targetDate,
        aggregated: 0,
        message:    'No sales data found for this date',
        duration_ms:Date.now() - startTime
      })
    }

    // Step 2: Delete existing aggregates for that date (upsert pattern)
    const deleteSQL = `
      DELETE FROM \`${PROJECT_ID}.${DATASET}.daily_aggregates\`
      WHERE agg_date = @targetDate
    `
    await bigquery.query({ query: deleteSQL, params: { targetDate }, useLegacySql: false })

    // Step 3: Insert fresh aggregates
    const rows = aggRows.map(r => ({
      agg_date:      String(r.agg_date?.value || r.agg_date || targetDate),
      region:        r.region,
      category:      r.category,
      total_revenue: r.total_revenue,
      total_orders:  r.total_orders,
      total_profit:  r.total_profit,
      avg_order_val: r.avg_order_val,
      computed_at:   new Date().toISOString()
    }))

    const aggTable = bigquery.dataset(DATASET).table('daily_aggregates')
    await aggTable.insert(rows)

    const duration = Date.now() - startTime
    console.log(`[salesAggregator] Done in ${duration}ms — ${rows.length} aggregate rows written`)

    return res.status(200).json({
      success:    true,
      date:       targetDate,
      aggregated: rows.length,
      sample:     rows.slice(0, 3),
      duration_ms:duration
    })
  } catch (err) {
    console.error('[salesAggregator] Error:', err)
    return res.status(500).json({ error: err.message })
  }
}
