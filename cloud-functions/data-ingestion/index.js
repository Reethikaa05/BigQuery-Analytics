/**
 * Cloud Function: dataIngestion
 * Type: HTTP Trigger
 * 
 * Receives sale records via HTTP POST and streams them into BigQuery.
 * 
 * Deploy command:
 *   gcloud functions deploy dataIngestion \
 *     --runtime nodejs20 \
 *     --trigger-http \
 *     --allow-unauthenticated \
 *     --region us-central1 \
 *     --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics
 */
const { BigQuery } = require('@google-cloud/bigquery')

const bigquery   = new BigQuery()
const PROJECT_ID = process.env.GCP_PROJECT_ID
const DATASET    = process.env.BQ_DATASET || 'sales_analytics'

/**
 * Validate and sanitize incoming sale record
 */
function validateSale(data) {
  const errors = []
  if (!data.product_id)    errors.push('product_id required')
  if (!data.revenue)       errors.push('revenue required')
  if (!data.category)      errors.push('category required')
  if (errors.length > 0)   throw new Error(errors.join(', '))

  return {
    transaction_id:   data.transaction_id   || `TXN-CF-${Date.now()}`,
    order_date:       data.order_date        || new Date().toISOString(),
    product_id:       String(data.product_id),
    product_name:     data.product_name      || 'Unknown',
    category:         data.category,
    region:           data.region            || 'Unknown',
    country:          data.country           || 'Unknown',
    customer_id:      data.customer_id       || `CUST-${Date.now()}`,
    customer_segment: data.customer_segment  || 'Consumer',
    quantity:         Number(data.quantity)  || 1,
    unit_price:       Number(data.unit_price)|| 0,
    discount:         Number(data.discount)  || 0,
    revenue:          Number(data.revenue),
    cost:             Number(data.cost)      || 0,
    profit:           Number(data.profit)    || (Number(data.revenue) - Number(data.cost || 0)),
    channel:          data.channel           || 'Direct',
    sales_rep:        data.sales_rep         || null,
    ingested_at:      new Date().toISOString()
  }
}

/**
 * HTTP Cloud Function entry point
 */
exports.dataIngestion = async (req, res) => {
  // CORS headers
  res.set('Access-Control-Allow-Origin', '*')
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'POST')
    res.set('Access-Control-Allow-Headers', 'Content-Type')
    return res.status(204).send('')
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const payload = req.body

    // Handle single record or batch
    const records = Array.isArray(payload) ? payload : [payload]
    const validated = records.map(validateSale)

    // Stream insert into BigQuery
    const table = bigquery.dataset(DATASET).table('sales')
    await table.insert(validated)

    console.log(`[dataIngestion] Inserted ${validated.length} records`)

    return res.status(200).json({
      success:  true,
      inserted: validated.length,
      ids:      validated.map(r => r.transaction_id),
      timestamp:new Date().toISOString()
    })
  } catch (err) {
    console.error('[dataIngestion] Error:', err)

    if (err.name === 'PartialFailureError') {
      return res.status(207).json({
        success:        false,
        partial_failure:true,
        errors:         err.errors,
        message:        'Some records failed validation'
      })
    }

    return res.status(500).json({ error: err.message })
  }
}
