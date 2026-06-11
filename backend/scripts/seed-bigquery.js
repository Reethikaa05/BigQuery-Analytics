/**
 * BigQuery Seed Script
 * Inserts 2000 realistic sales records via streaming inserts
 *
 * Run: node scripts/seed-bigquery.js
 */
require('dotenv').config()
const { bigquery, DATASET } = require('../config/bigquery')

// ── Reference Data ────────────────────────────────────────────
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

// Also seed products reference table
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

async function seed() {
  console.log('\n🌱 Seeding BigQuery Sales Analytics...\n')
  const dataset = bigquery.dataset(DATASET)

  // ── Seed products table ──────────────────────────────────────
  try {
    const prodTable = dataset.table('products')
    await prodTable.insert(ALL_PRODUCTS)
    console.log(`✅ Inserted ${ALL_PRODUCTS.length} products`)
  } catch (err) {
    if (err.name === 'PartialFailureError') {
      console.log(`✅ Products: some already exist (ok)`)
    } else {
      console.warn('  Products warning:', err.message)
    }
  }

  // ── Seed sales in batches of 200 ─────────────────────────────
  const TOTAL    = 2000
  const BATCH_SZ = 200
  let   inserted = 0

  const salesTable = dataset.table('sales')

  for (let i = 0; i < TOTAL; i += BATCH_SZ) {
    const batch = Array.from({ length: Math.min(BATCH_SZ, TOTAL - i) }, (_, j) => generateRow(i + j + 1))
    try {
      await salesTable.insert(batch)
      inserted += batch.length
      process.stdout.write(`  📦 Inserting... ${inserted}/${TOTAL}\r`)
      await new Promise(r => setTimeout(r, 200)) // respect streaming quota
    } catch (err) {
      if (err.name === 'PartialFailureError') {
        console.warn(`\n  ⚠  Partial failure in batch ${i}–${i+BATCH_SZ}`)
      } else {
        throw err
      }
    }
  }

  console.log(`\n✅ Inserted ${inserted} sales records`)

  // ── Seed alerts table ─────────────────────────────────────────
  const alertsTable = dataset.table('alerts')
  const sampleAlerts = [
    { alert_id:'ALT-001', alert_type:'revenue_drop',   severity:'high',   message:'Revenue dropped 20% vs last week in North America', metric:'weekly_revenue', value:42000, threshold:52000, region:'North America', triggered_at:new Date().toISOString(), resolved:false },
    { alert_id:'ALT-002', alert_type:'high_profit',    severity:'info',   message:'Electronics profit margin exceeded 40% target',      metric:'profit_margin',  value:42.5,  threshold:40,    region:'Asia Pacific',  triggered_at:new Date(Date.now()-86400000).toISOString(), resolved:true  },
    { alert_id:'ALT-003', alert_type:'low_orders',     severity:'medium', message:'Order volume below threshold in Latin America',       metric:'daily_orders',   value:8,     threshold:15,    region:'Latin America', triggered_at:new Date(Date.now()-3600000).toISOString(),  resolved:false }
  ]
  try {
    await alertsTable.insert(sampleAlerts)
    console.log(`✅ Inserted ${sampleAlerts.length} alert records`)
  } catch (err) {
    console.warn('  Alerts warning:', err.message)
  }

  console.log('\n🎉 Seed complete!')
  console.log(`   📊 Sales records: ${inserted}`)
  console.log(`   📦 Products:      ${ALL_PRODUCTS.length}`)
  console.log('\n⚠  Note: BigQuery streaming inserts have ~1-2 min delay before queryable')
  console.log('🚀 Start server: npm run dev\n')
}

seed().catch(err => {
  console.error('Seed failed:', err.message)
  process.exit(1)
})
