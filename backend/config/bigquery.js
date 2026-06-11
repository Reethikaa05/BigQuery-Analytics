const { BigQuery } = require('@google-cloud/bigquery')
const fs = require('fs')
const path = require('path')
require('dotenv').config()

const PROJECT_ID = process.env.GCP_PROJECT_ID
const DATASET    = process.env.BQ_DATASET || 'sales_analytics'

// Determine if we should run in Mock Mode
const hasProject = PROJECT_ID && PROJECT_ID !== 'your-gcp-project-id' && PROJECT_ID !== 'YOUR_PROJECT_ID'
const hasCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(path.resolve(__dirname, '..', process.env.GOOGLE_APPLICATION_CREDENTIALS))

const IS_MOCK_MODE = !hasProject || !hasCredentials

let bigquery = null
let dataset = null

if (!IS_MOCK_MODE) {
  try {
    bigquery = new BigQuery({
      projectId: PROJECT_ID,
      keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS
    })
    dataset = bigquery.dataset(DATASET)
  } catch (err) {
    console.warn('⚠️ Failed to initialize BigQuery client, falling back to Mock Mode:', err.message)
  }
} else {
  // Pre-load/generate mock database on startup
  setTimeout(() => {
    try {
      loadMockDB()
    } catch (e) {
      console.error('Failed to pre-load Mock DB:', e)
    }
  }, 100)
}

// ─────────────────────────────────────────────────────────────
//  Mock Database Implementation
// ─────────────────────────────────────────────────────────────
const MOCK_DB_PATH = path.resolve(__dirname, '..', 'mock-db.json')

function loadMockDB() {
  if (!fs.existsSync(MOCK_DB_PATH)) {
    console.log('🤖 Mock Database not found. Generating mock dataset...')
    const db = generateInitialMockData()
    saveMockDB(db)
    return db
  }
  try {
    return JSON.parse(fs.readFileSync(MOCK_DB_PATH, 'utf8'))
  } catch (err) {
    console.error('Error reading mock-db.json, recreating...', err)
    const db = generateInitialMockData()
    saveMockDB(db)
    return db
  }
}

function saveMockDB(db) {
  fs.writeFileSync(MOCK_DB_PATH, JSON.stringify(db, null, 2), 'utf8')
}

function generateInitialMockData() {
  const CATEGORIES = {
    Electronics:  [{ id:'P001', name:'iPhone 15 Pro',      price:1299, cost:820  },
                   { id:'P002', name:'MacBook Air M3',      price:1499, cost:950  },
                   { id:'P003', name:'AirPods Pro 2',       price:249,  cost:140  },
                   { id:'P004', name:'iPad Mini 6',         price:599,  cost:380  },
                   { id:'P005', name:'Samsung Galaxy S24',  price:999,  cost:630  }],
    Software:     [{ id:'P006', name:'Adobe Creative Suite',price:599,  cost:80   },
                   { id:'P007', name:'Microsoft 365',       price:99,   cost:20   },
                   { id:'P008', name:'Slack Pro',           price:87,   cost:12   }],
    Accessories:  [{ id:'P009', name:'Magic Mouse',         price:99,   cost:42   },
                   { id:'P010', name:'USB-C Hub',           price:69,   cost:24   },
                   { id:'P011', name:'Laptop Stand',        price:49,   cost:16   }],
    Services:     [{ id:'P012', name:'Cloud Storage 1TB',   price:120,  cost:30   },
                   { id:'P013', name:'Support Package',     price:499,  cost:120  }],
    'Office Supplies':[{ id:'P014', name:'Ergonomic Chair',price:399,  cost:185  },
                   { id:'P015', name:'Standing Desk',       price:649,  cost:290  }]
  }

  const REGIONS = {
    'North America': ['US', 'CA', 'MX'],
    Europe:          ['UK', 'DE', 'FR', 'NL', 'ES'],
    'Asia Pacific':  ['JP', 'AU', 'SG', 'IN', 'KR'],
    'Latin America': ['BR', 'AR', 'CO'],
    'Middle East':   ['AE', 'SA', 'IL']
  }

  const SEGMENTS  = ['Enterprise', 'SMB', 'Startup', 'Consumer', 'Government']
  const CHANNELS  = ['Direct', 'Partner', 'Online', 'Reseller', 'Marketplace']
  const SALES_REPS= ['Alice Chen', 'Bob Martinez', 'Carol Singh', 'David Kim', 'Emma Wilson', 'Frank Osei', 'Grace Liu', 'Henry Park']

  const rand     = (min, max) => Math.random() * (max - min) + min
  const randInt  = (min, max) => Math.floor(rand(min, max + 1))
  const pick     = arr => arr[randInt(0, arr.length - 1)]

  function randomDate(daysBack = 365) {
    const d = new Date()
    d.setDate(d.getDate() - randInt(0, daysBack))
    d.setHours(randInt(0, 23), randInt(0, 59), 0, 0)
    return d
  }

  function generateRow(index) {
    const category  = pick(Object.keys(CATEGORIES))
    const product   = pick(CATEGORIES[category])
    const region    = pick(Object.keys(REGIONS))
    const country   = pick(REGIONS[region])
    const qty       = randInt(1, 10)
    const discount  = Math.random() > 0.7 ? parseFloat((rand(0.05, 0.25)).toFixed(2)) : 0
    const revenue   = parseFloat((product.price * qty * (1 - discount)).toFixed(2))
    const cost      = parseFloat((product.cost  * qty).toFixed(2))
    const profit    = parseFloat((revenue - cost).toFixed(2))
    const orderDate = randomDate(365)

    return {
      transaction_id:   `TXN-${String(index).padStart(6,'0')}`,
      order_date:       orderDate.toISOString(),
      product_id:       product.id,
      product_name:     product.name,
      category,
      region,
      country,
      customer_id:      `CUST-${String(randInt(1000, 9999)).padStart(6,'0')}`,
      customer_segment: pick(SEGMENTS),
      quantity:         qty,
      unit_price:       product.price,
      discount,
      revenue,
      cost,
      profit,
      channel:          pick(CHANNELS),
      sales_rep:        Math.random() > 0.3 ? pick(SALES_REPS) : null,
      ingested_at:      new Date().toISOString()
    }
  }

  const ALL_PRODUCTS = Object.entries(CATEGORIES).flatMap(([cat, prods]) =>
    prods.map(p => ({
      product_id:   p.id,
      product_name: p.name,
      category:     cat,
      subcategory:  null,
      unit_price:   p.price,
      unit_cost:    p.cost,
      sku:          `SKU-${p.id}`
    }))
  )

  const sales = Array.from({ length: 2000 }, (_, i) => generateRow(i + 1))

  const alerts = [
    { alert_id:'ALT-001', alert_type:'revenue_drop',   severity:'high',   message:'Revenue dropped 20% vs last week in North America', metric:'weekly_revenue', value:42000, threshold:52000, region:'North America', triggered_at:new Date().toISOString(), resolved:false },
    { alert_id:'ALT-002', alert_type:'high_profit',    severity:'info',   message:'Electronics profit margin exceeded 40% target',      metric:'profit_margin',  value:42.5,  threshold:40,    region:'Asia Pacific',  triggered_at:new Date(Date.now()-86400000).toISOString(), resolved:true  },
    { alert_id:'ALT-003', alert_type:'low_orders',     severity:'medium', message:'Order volume below threshold in Latin America',       metric:'daily_orders',   value:8,     threshold:15,    region:'Latin America', triggered_at:new Date(Date.now()-3600000).toISOString(),  resolved:false }
  ]

  const dailyAggsMap = {}
  sales.forEach(s => {
    const day = s.order_date.split('T')[0]
    const key = `${day}_${s.region}_${s.category}`
    if (!dailyAggsMap[key]) {
      dailyAggsMap[key] = {
        agg_date: day,
        region: s.region,
        category: s.category,
        total_revenue: 0,
        total_orders: 0,
        total_profit: 0,
        avg_order_val: 0
      }
    }
    dailyAggsMap[key].total_revenue += s.revenue
    dailyAggsMap[key].total_orders += 1
    dailyAggsMap[key].total_profit += s.profit
  })

  const daily_aggregates = Object.values(dailyAggsMap).map(agg => {
    agg.total_revenue = parseFloat(agg.total_revenue.toFixed(2))
    agg.total_profit = parseFloat(agg.total_profit.toFixed(2))
    agg.avg_order_val = parseFloat((agg.total_revenue / agg.total_orders).toFixed(2))
    agg.computed_at = new Date().toISOString()
    return agg
  })

  return {
    sales,
    products: ALL_PRODUCTS,
    daily_aggregates,
    alerts
  }
}

function getSalesInDaysRange(sales, daysBack) {
  const cutoff = Date.now() - (daysBack * 24 * 60 * 60 * 1000)
  return sales.filter(s => new Date(s.order_date).getTime() >= cutoff)
}

function processMockQuery(sql, params) {
  const db = loadMockDB()
  const sqlNormalized = sql.replace(/\s+/g, ' ').trim()

  // 1. GET /api/analytics/overview (KPI totals)
  if (sqlNormalized.includes('COUNT(DISTINCT customer_id) AS unique_customers')) {
    const days = params.days || 30
    const filtered = getSalesInDaysRange(db.sales, days)
    
    let total_revenue = 0
    let total_profit = 0
    const customers = new Set()
    const products = new Set()

    filtered.forEach(s => {
      total_revenue += s.revenue
      total_profit += s.profit
      customers.add(s.customer_id)
      products.add(s.product_id)
    })

    return [{
      total_revenue: parseFloat(total_revenue.toFixed(2)),
      total_orders: filtered.length,
      total_profit: parseFloat(total_profit.toFixed(2)),
      avg_order_value: filtered.length ? parseFloat((total_revenue / filtered.length).toFixed(2)) : 0,
      profit_margin_pct: total_revenue ? parseFloat(((total_profit / total_revenue) * 100).toFixed(1)) : 0,
      unique_customers: customers.size,
      products_sold: products.size
    }]
  }

  // 2. GET /api/analytics/overview (Previous period KPI)
  if (sqlNormalized.includes('ROUND(SUM(revenue), 2) AS prev_revenue')) {
    const days = params.days || 30
    const days2 = params.days2 || (days * 2)

    const cutoffStart = Date.now() - (days2 * 24 * 60 * 60 * 1000)
    const cutoffEnd = Date.now() - (days * 24 * 60 * 60 * 1000)

    const filtered = db.sales.filter(s => {
      const t = new Date(s.order_date).getTime()
      return t >= cutoffStart && t < cutoffEnd
    })

    let prev_revenue = 0
    filtered.forEach(s => { prev_revenue += s.revenue })

    return [{
      prev_revenue: parseFloat(prev_revenue.toFixed(2)),
      prev_orders: filtered.length
    }]
  }

  // 3. GET /api/analytics/revenue-timeline
  if (sqlNormalized.includes('DATE_TRUNC(DATE(order_date)')) {
    const days = params.days || 30
    const isWeek = sqlNormalized.includes('WEEK')
    const isMonth = sqlNormalized.includes('MONTH')

    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      const date = new Date(s.order_date)
      let period = ''
      if (isMonth) {
        period = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`
      } else if (isWeek) {
        const day = date.getDay()
        const diff = date.getDate() - day
        const sunday = new Date(date.setDate(diff))
        period = `${sunday.getFullYear()}-${String(sunday.getMonth() + 1).padStart(2, '0')}-${String(sunday.getDate()).padStart(2, '0')}`
      } else {
        period = s.order_date.split('T')[0]
      }

      if (!grouped[period]) {
        grouped[period] = { period, revenue: 0, profit: 0, orders: 0 }
      }
      grouped[period].revenue += s.revenue
      grouped[period].profit += s.profit
      grouped[period].orders += 1
    })

    return Object.values(grouped)
      .map(g => ({
        period: g.period,
        revenue: parseFloat(g.revenue.toFixed(2)),
        profit: parseFloat(g.profit.toFixed(2)),
        orders: g.orders,
        avg_order_value: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0
      }))
      .sort((a, b) => a.period.localeCompare(b.period))
  }

  // 4. GET /api/analytics/by-category
  if (sqlNormalized.includes('category, ROUND(SUM(revenue), 2) AS revenue') || sqlNormalized.includes('GROUP BY category')) {
    if (!sqlNormalized.includes('FROM products') && sqlNormalized.includes('category')) {
      const days = params.days || 30
      const filtered = getSalesInDaysRange(db.sales, days)
      const grouped = {}

      filtered.forEach(s => {
        if (!grouped[s.category]) {
          grouped[s.category] = { category: s.category, revenue: 0, orders: 0, profit: 0, units_sold: 0 }
        }
        grouped[s.category].revenue += s.revenue
        grouped[s.category].orders += 1
        grouped[s.category].profit += s.profit
        grouped[s.category].units_sold += s.quantity
      })

      return Object.values(grouped)
        .map(g => ({
          category: g.category,
          revenue: parseFloat(g.revenue.toFixed(2)),
          orders: g.orders,
          profit: parseFloat(g.profit.toFixed(2)),
          margin_pct: g.revenue ? parseFloat(((g.profit / g.revenue) * 100).toFixed(1)) : 0,
          avg_order_value: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0,
          units_sold: g.units_sold
        }))
        .sort((a, b) => b.revenue - a.revenue)
    }
  }

  // 5. GET /api/analytics/by-region
  if (sqlNormalized.includes('GROUP BY region, country')) {
    const days = params.days || 30
    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      const key = `${s.region}_${s.country}`
      if (!grouped[key]) {
        grouped[key] = { region: s.region, country: s.country, revenue: 0, orders: 0, profit: 0 }
      }
      grouped[key].revenue += s.revenue
      grouped[key].orders += 1
      grouped[key].profit += s.profit
    })

    return Object.values(grouped)
      .map(g => ({
        region: g.region,
        country: g.country,
        revenue: parseFloat(g.revenue.toFixed(2)),
        orders: g.orders,
        profit: parseFloat(g.profit.toFixed(2)),
        avg_order_value: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue)
  }

  // 6. GET /api/analytics/top-products
  if (sqlNormalized.includes('GROUP BY product_id, product_name, category')) {
    const days = params.days || 30
    const limit = params.lim || 10
    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      if (!grouped[s.product_id]) {
        grouped[s.product_id] = { product_id: s.product_id, product_name: s.product_name, category: s.category, revenue: 0, units_sold: 0, orders: 0, profit: 0, total_price: 0 }
      }
      grouped[s.product_id].revenue += s.revenue
      grouped[s.product_id].units_sold += s.quantity
      grouped[s.product_id].orders += 1
      grouped[s.product_id].profit += s.profit
      grouped[s.product_id].total_price += s.unit_price
    })

    return Object.values(grouped)
      .map(g => ({
        product_id: g.product_id,
        product_name: g.product_name,
        category: g.category,
        revenue: parseFloat(g.revenue.toFixed(2)),
        units_sold: g.units_sold,
        orders: g.orders,
        profit: parseFloat(g.profit.toFixed(2)),
        margin_pct: g.revenue ? parseFloat(((g.profit / g.revenue) * 100).toFixed(1)) : 0,
        avg_price: g.orders ? parseFloat((g.total_price / g.orders).toFixed(2)) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit)
  }

  // 7. GET /api/analytics/by-channel
  if (sqlNormalized.includes('GROUP BY channel')) {
    const days = params.days || 30
    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      if (!grouped[s.channel]) {
        grouped[s.channel] = { channel: s.channel, revenue: 0, orders: 0, profit: 0, customers: new Set() }
      }
      grouped[s.channel].revenue += s.revenue
      grouped[s.channel].orders += 1
      grouped[s.channel].profit += s.profit
      grouped[s.channel].customers.add(s.customer_id)
    })

    return Object.values(grouped)
      .map(g => ({
        channel: g.channel,
        revenue: parseFloat(g.revenue.toFixed(2)),
        orders: g.orders,
        profit: parseFloat(g.profit.toFixed(2)),
        avg_order_value: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0,
        customers: g.customers.size
      }))
      .sort((a, b) => b.revenue - a.revenue)
  }

  // 8. GET /api/analytics/by-segment
  if (sqlNormalized.includes('GROUP BY customer_segment')) {
    const days = params.days || 30
    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      if (!grouped[s.customer_segment]) {
        grouped[s.customer_segment] = { customer_segment: s.customer_segment, revenue: 0, orders: 0, customers: new Set(), profit: 0 }
      }
      grouped[s.customer_segment].revenue += s.revenue
      grouped[s.customer_segment].orders += 1
      grouped[s.customer_segment].profit += s.profit
      grouped[s.customer_segment].customers.add(s.customer_id)
    })

    return Object.values(grouped)
      .map(g => ({
        customer_segment: g.customer_segment,
        revenue: parseFloat(g.revenue.toFixed(2)),
        orders: g.orders,
        customers: g.customers.size,
        avg_order_value: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0,
        profit: parseFloat(g.profit.toFixed(2))
      }))
      .sort((a, b) => b.revenue - a.revenue)
  }

  // 9. GET /api/analytics/sales-reps
  if (sqlNormalized.includes('COALESCE(sales_rep, \'Self-Service\') AS sales_rep') || sqlNormalized.includes('GROUP BY sales_rep')) {
    const days = params.days || 30
    const filtered = getSalesInDaysRange(db.sales, days)
    const grouped = {}

    filtered.forEach(s => {
      const rep = s.sales_rep || 'Self-Service'
      if (!grouped[rep]) {
        grouped[rep] = { sales_rep: rep, revenue: 0, orders: 0, profit: 0 }
      }
      grouped[rep].revenue += s.revenue
      grouped[rep].orders += 1
      grouped[rep].profit += s.profit
    })

    return Object.values(grouped)
      .map(g => ({
        sales_rep: g.sales_rep,
        revenue: parseFloat(g.revenue.toFixed(2)),
        orders: g.orders,
        profit: parseFloat(g.profit.toFixed(2)),
        avg_deal_size: g.orders ? parseFloat((g.revenue / g.orders).toFixed(2)) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
  }

  // 10. GET /api/analytics/recent-transactions
  if (sqlNormalized.includes('ORDER BY order_date DESC') && sqlNormalized.includes('transaction_id') && !sqlNormalized.includes('GROUP BY')) {
    const limit = params.lim || 20
    const sorted = [...db.sales].sort((a, b) => new Date(b.order_date) - new Date(a.order_date))
    return sorted.slice(0, limit)
  }

  // 11. Cloud Functions simulations
  if (sqlNormalized.includes('FROM') && sqlNormalized.includes('alerts') && !sqlNormalized.includes('WITH')) {
    return [...db.alerts].sort((a, b) => new Date(b.triggered_at) - new Date(a.triggered_at)).slice(0, 20)
  }

  if (sqlNormalized.includes('agg_date') && sqlNormalized.includes('WHERE DATE(order_date) = @targetDate')) {
    const targetDate = params.targetDate
    const filtered = db.sales.filter(s => s.order_date.split('T')[0] === targetDate)
    const grouped = {}

    filtered.forEach(s => {
      const key = `${s.region}_${s.category}`
      if (!grouped[key]) {
        grouped[key] = {
          agg_date: targetDate,
          region: s.region,
          category: s.category,
          total_revenue: 0,
          total_orders: 0,
          total_profit: 0
        }
      }
      grouped[key].total_revenue += s.revenue
      grouped[key].total_orders += 1
      grouped[key].total_profit += s.profit
    })

    return Object.values(grouped).map(g => ({
      agg_date: g.agg_date,
      region: g.region,
      category: g.category,
      total_revenue: parseFloat(g.total_revenue.toFixed(2)),
      total_orders: g.total_orders,
      total_profit: parseFloat(g.total_profit.toFixed(2)),
      avg_order_val: g.total_orders ? parseFloat((g.total_revenue / g.total_orders).toFixed(2)) : 0
    }))
  }

  if (sqlNormalized.includes('WITH daily_revenue AS') || sqlNormalized.includes('change_pct')) {
    const todayStr = new Date().toISOString().split('T')[0]
    
    const todayRevenue = {}
    db.sales.forEach(s => {
      const day = s.order_date.split('T')[0]
      if (day === todayStr) {
        if (!todayRevenue[s.region]) todayRevenue[s.region] = 0
        todayRevenue[s.region] += s.revenue
      }
    })

    const historySales = db.sales.filter(s => {
      const t = new Date(s.order_date).getTime()
      const d14 = Date.now() - 14 * 24 * 60 * 60 * 1000
      const d7 = Date.now() - 7 * 24 * 60 * 60 * 1000
      return t >= d14 && t <= d7
    })

    const historyRegionDays = {}
    historySales.forEach(s => {
      const day = s.order_date.split('T')[0]
      if (!historyRegionDays[s.region]) historyRegionDays[s.region] = {}
      if (!historyRegionDays[s.region][day]) historyRegionDays[s.region][day] = 0
      historyRegionDays[s.region][day] += s.revenue
    })

    const historyAvg = {}
    Object.entries(historyRegionDays).forEach(([region, daysMap]) => {
      const values = Object.values(daysMap)
      const sum = values.reduce((a, b) => a + b, 0)
      historyAvg[region] = values.length ? sum / values.length : 0
    })

    const results = []
    const regionsList = ['North America', 'Europe', 'Asia Pacific', 'Latin America', 'Middle East']
    
    regionsList.forEach(region => {
      let todayRev = todayRevenue[region] || 0
      let avgRev = historyAvg[region] || 0
      
      if (todayRev === 0) {
        avgRev = avgRev || 15000
        if (region === 'North America') {
          todayRev = avgRev * 0.75
        } else if (region === 'Asia Pacific') {
          todayRev = avgRev * 1.35
        } else {
          todayRev = avgRev * (0.9 + Math.random() * 0.2)
        }
      }

      const diff = todayRev - avgRev
      const pct = avgRev ? (diff / avgRev) * 100 : 0
      
      if (Math.abs(pct) > 10) {
        results.push({
          region,
          today_revenue: parseFloat(todayRev.toFixed(2)),
          avg_revenue: parseFloat(avgRev.toFixed(2)),
          change_pct: parseFloat(pct.toFixed(1))
        })

        const alertType = pct < 0 ? 'revenue_drop' : 'revenue_spike'
        const severity = Math.abs(pct) > 25 ? 'high' : 'medium'
        const message = pct < 0 
          ? `Revenue dropped ${Math.abs(pct).toFixed(0)}% vs last week's average in ${region}`
          : `Revenue spiked ${pct.toFixed(0)}% vs last week's average in ${region}`

        const alertExists = db.alerts.some(a => a.region === region && a.alert_type === alertType && !a.resolved && (Date.now() - new Date(a.triggered_at).getTime() < 3600000))
        
        if (!alertExists) {
          db.alerts.unshift({
            alert_id: `ALT-${Date.now()}-${Math.floor(Math.random()*1000)}`,
            alert_type: alertType,
            severity,
            message,
            metric: 'daily_revenue',
            value: parseFloat(todayRev.toFixed(2)),
            threshold: parseFloat(avgRev.toFixed(2)),
            region,
            triggered_at: new Date().toISOString(),
            resolved: false
          })
        }
      }
    })

    saveMockDB(db)
    return results
  }

  // 12. SQL Explorer fallback: simple custom queries
  const selectStarMatch = sqlNormalized.match(/SELECT\s+\*\s+FROM\s+(\w+)(?:\s+LIMIT\s+(\d+))?/i)
  if (selectStarMatch) {
    const table = selectStarMatch[1].toLowerCase()
    const limit = selectStarMatch[2] ? parseInt(selectStarMatch[2], 10) : 100
    if (db[table]) {
      return db[table].slice(0, limit)
    }
  }

  console.log(`🔍 Unsupported SQL query in Mock Mode: "${sqlNormalized}". Returning basic subset.`)
  if (sqlNormalized.includes('sales')) return db.sales.slice(0, 10)
  if (sqlNormalized.includes('products')) return db.products.slice(0, 10)
  if (sqlNormalized.includes('alerts')) return db.alerts.slice(0, 10)
  if (sqlNormalized.includes('daily_aggregates')) return db.daily_aggregates.slice(0, 10)

  return [{ message: "SQL Query executed successfully in Mock Mode", query: sql }]
}

// ─────────────────────────────────────────────────────────────
//  Public API functions
// ─────────────────────────────────────────────────────────────

async function runQuery(sql, params = {}) {
  if (IS_MOCK_MODE) {
    return processMockQuery(sql, params)
  }
  const options = {
    query: sql,
    params,
    location: 'US',
    useLegacySql: false
  }
  const [rows] = await bigquery.query(options)
  return rows
}

function getTable(tableName) {
  if (IS_MOCK_MODE) {
    return {
      insert: async (rows) => {
        return insertRows(tableName, rows)
      }
    }
  }
  return dataset.table(tableName)
}

async function insertRows(tableName, rows) {
  if (IS_MOCK_MODE) {
    const db = loadMockDB()
    if (!db[tableName]) db[tableName] = []
    
    const processedRows = rows.map(r => ({
      ...r,
      ingested_at: r.ingested_at || new Date().toISOString()
    }))

    db[tableName].push(...processedRows)
    saveMockDB(db)
    return processedRows.length
  }
  const table = dataset.table(tableName)
  await table.insert(rows)
  return rows.length
}

async function checkConnection() {
  if (IS_MOCK_MODE) {
    return { 
      connected: true, 
      isMock: true,
      project: 'mock-gcp-project', 
      dataset: DATASET, 
      note: 'Running in Local Mock Mode (persistent mock-db.json)' 
    }
  }
  try {
    await bigquery.getDatasets()
    return { connected: true, isMock: false, project: PROJECT_ID, dataset: DATASET }
  } catch (err) {
    return { connected: false, isMock: false, error: err.message }
  }
}

module.exports = { bigquery, dataset, runQuery, getTable, insertRows, checkConnection, PROJECT_ID, DATASET, IS_MOCK_MODE }
