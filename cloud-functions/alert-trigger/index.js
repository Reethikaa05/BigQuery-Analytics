/**
 * Cloud Function: alertTrigger
 * Type: Pub/Sub Trigger (also HTTP-callable for testing)
 *
 * Monitors BigQuery for revenue anomalies and logs alerts.
 * Triggered by Cloud Pub/Sub on a schedule, or HTTP for testing.
 *
 * Deploy command:
 *   gcloud functions deploy alertTrigger \
 *     --runtime nodejs20 \
 *     --trigger-http \
 *     --allow-unauthenticated \
 *     --region us-central1 \
 *     --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics
 *
 * For Pub/Sub trigger:
 *   1. Create topic:
 *      gcloud pubsub topics create sales-alerts
 *   2. Deploy with Pub/Sub trigger:
 *      gcloud functions deploy alertTrigger \
 *        --trigger-topic sales-alerts \
 *        --runtime nodejs20
 *   3. Publish a message to trigger:
 *      gcloud pubsub topics publish sales-alerts --message='{"check":"all"}'
 */
const { BigQuery } = require('@google-cloud/bigquery')

const bigquery   = new BigQuery()
const PROJECT_ID = process.env.GCP_PROJECT_ID
const DATASET    = process.env.BQ_DATASET || 'sales_analytics'

const THRESHOLDS = {
  revenue_drop_pct:    -15,   // Alert if daily revenue drops >15%
  revenue_spike_pct:    50,   // Alert if daily revenue spikes >50%
  min_daily_orders:     10,   // Alert if fewer than 10 orders in a day/region
  min_profit_margin:    10    // Alert if profit margin drops below 10%
}

async function query(sql, params = {}) {
  const [rows] = await bigquery.query({ query: sql, params, useLegacySql: false })
  return rows
}

async function runAlertChecks() {
  const alerts    = []
  const now       = new Date().toISOString()
  const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0]

  // ── Check 1: Revenue drop by region ─────────────────────────
  const revSQL = `
    WITH today AS (
      SELECT region, ROUND(SUM(revenue),2) AS rev
      FROM \`${PROJECT_ID}.${DATASET}.sales\`
      WHERE DATE(order_date) = DATE_SUB(CURRENT_DATE(), INTERVAL 0 DAY)
      GROUP BY region
    ),
    prev AS (
      SELECT region, ROUND(AVG(daily_rev),2) AS avg_rev
      FROM (
        SELECT region, DATE(order_date) AS d, SUM(revenue) AS daily_rev
        FROM \`${PROJECT_ID}.${DATASET}.sales\`
        WHERE order_date BETWEEN TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 14 DAY)
                             AND TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 DAY)
        GROUP BY region, d
      ) GROUP BY region
    )
    SELECT t.region, t.rev AS today_rev, p.avg_rev,
      ROUND((t.rev - p.avg_rev) / NULLIF(p.avg_rev,0) * 100, 1) AS pct_change
    FROM today t JOIN prev p USING(region)
    WHERE ABS((t.rev - p.avg_rev) / NULLIF(p.avg_rev,0)) > 0.10
  `
  try {
    const rows = await query(revSQL)
    rows.forEach(r => {
      if (r.pct_change < THRESHOLDS.revenue_drop_pct) {
        alerts.push({
          alert_id:    `ALT-${Date.now()}-${r.region}`,
          alert_type:  'revenue_drop',
          severity:    r.pct_change < -25 ? 'high' : 'medium',
          message:     `Revenue in ${r.region} dropped ${Math.abs(r.pct_change)}% vs 2-week avg`,
          metric:      'daily_revenue',
          value:        r.today_rev,
          threshold:    r.avg_rev,
          region:      r.region,
          triggered_at:now,
          resolved:    false
        })
      } else if (r.pct_change > THRESHOLDS.revenue_spike_pct) {
        alerts.push({
          alert_id:    `ALT-${Date.now()}-SPK-${r.region}`,
          alert_type:  'revenue_spike',
          severity:    'info',
          message:     `Revenue spike in ${r.region}: +${r.pct_change}% vs avg 🚀`,
          metric:      'daily_revenue',
          value:        r.today_rev,
          threshold:    r.avg_rev,
          region:      r.region,
          triggered_at:now,
          resolved:    false
        })
      }
    })
  } catch (e) { console.warn('Revenue check skipped:', e.message) }

  // ── Check 2: Low order volume ────────────────────────────────
  const orderSQL = `
    SELECT region, COUNT(*) AS orders
    FROM \`${PROJECT_ID}.${DATASET}.sales\`
    WHERE DATE(order_date) = DATE_SUB(CURRENT_DATE(), INTERVAL 0 DAY)
    GROUP BY region
    HAVING orders < @minOrders
  `
  try {
    const rows = await query(orderSQL, { minOrders: THRESHOLDS.min_daily_orders })
    rows.forEach(r => {
      alerts.push({
        alert_id:    `ALT-${Date.now()}-ORD-${r.region}`,
        alert_type:  'low_order_volume',
        severity:    'medium',
        message:     `Only ${r.orders} orders in ${r.region} today (threshold: ${THRESHOLDS.min_daily_orders})`,
        metric:      'daily_orders',
        value:        r.orders,
        threshold:    THRESHOLDS.min_daily_orders,
        region:      r.region,
        triggered_at:now,
        resolved:    false
      })
    })
  } catch (e) { console.warn('Order check skipped:', e.message) }

  // ── Check 3: Low profit margin ───────────────────────────────
  const marginSQL = `
    SELECT category,
      ROUND(SUM(profit)/NULLIF(SUM(revenue),0)*100, 1) AS margin_pct
    FROM \`${PROJECT_ID}.${DATASET}.sales\`
    WHERE order_date >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 7 DAY)
    GROUP BY category
    HAVING margin_pct < @minMargin
  `
  try {
    const rows = await query(marginSQL, { minMargin: THRESHOLDS.min_profit_margin })
    rows.forEach(r => {
      alerts.push({
        alert_id:    `ALT-${Date.now()}-MRG-${r.category}`,
        alert_type:  'low_profit_margin',
        severity:    r.margin_pct < 5 ? 'high' : 'medium',
        message:     `${r.category} profit margin is ${r.margin_pct}% (below ${THRESHOLDS.min_profit_margin}% threshold)`,
        metric:      'profit_margin_pct',
        value:        r.margin_pct,
        threshold:    THRESHOLDS.min_profit_margin,
        region:      null,
        triggered_at:now,
        resolved:    false
      })
    })
  } catch (e) { console.warn('Margin check skipped:', e.message) }

  return alerts
}

// ── HTTP entry point (for testing) ───────────────────────────
exports.alertTrigger = async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*')

  // Handle Pub/Sub message
  if (req.body?.message) {
    const msg = Buffer.from(req.body.message.data, 'base64').toString()
    console.log('[alertTrigger] Pub/Sub message:', msg)
  }

  try {
    console.log('[alertTrigger] Running alert checks...')
    const alerts = await runAlertChecks()

    // Write alerts to BigQuery
    if (alerts.length > 0) {
      const table = bigquery.dataset(DATASET).table('alerts')
      await table.insert(alerts)
      console.log(`[alertTrigger] Wrote ${alerts.length} alerts to BigQuery`)
    } else {
      console.log('[alertTrigger] No alerts triggered')
    }

    if (res) {
      return res.status(200).json({
        success:      true,
        alerts_found: alerts.length,
        alerts,
        checked_at:   new Date().toISOString()
      })
    }
  } catch (err) {
    console.error('[alertTrigger] Error:', err)
    if (res) return res.status(500).json({ error: err.message })
  }
}
