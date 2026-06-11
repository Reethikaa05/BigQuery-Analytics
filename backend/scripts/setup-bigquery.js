/**
 * BigQuery Setup Script
 * Creates dataset + all tables with proper schemas
 *
 * Run: node scripts/setup-bigquery.js
 */
require('dotenv').config()
const { bigquery, PROJECT_ID, DATASET } = require('../config/bigquery')

const TABLES = {
  // ── Sales transactions ──────────────────────────────────────
  sales: {
    schema: [
      { name: 'transaction_id',  type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'order_date',      type: 'TIMESTAMP', mode: 'REQUIRED'  },
      { name: 'product_id',      type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'product_name',    type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'category',        type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'region',          type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'country',         type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'customer_id',     type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'customer_segment',type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'quantity',        type: 'INTEGER',   mode: 'REQUIRED'  },
      { name: 'unit_price',      type: 'FLOAT',     mode: 'REQUIRED'  },
      { name: 'discount',        type: 'FLOAT',     mode: 'NULLABLE'  },
      { name: 'revenue',         type: 'FLOAT',     mode: 'REQUIRED'  },
      { name: 'cost',            type: 'FLOAT',     mode: 'REQUIRED'  },
      { name: 'profit',          type: 'FLOAT',     mode: 'REQUIRED'  },
      { name: 'channel',         type: 'STRING',    mode: 'REQUIRED'  },
      { name: 'sales_rep',       type: 'STRING',    mode: 'NULLABLE'  },
      { name: 'ingested_at',     type: 'TIMESTAMP', mode: 'REQUIRED'  }
    ],
    partitioning: { type: 'DAY', field: 'order_date' },
    clustering:   ['category', 'region']
  },

  // ── Products reference ───────────────────────────────────────
  products: {
    schema: [
      { name: 'product_id',   type: 'STRING',  mode: 'REQUIRED' },
      { name: 'product_name', type: 'STRING',  mode: 'REQUIRED' },
      { name: 'category',     type: 'STRING',  mode: 'REQUIRED' },
      { name: 'subcategory',  type: 'STRING',  mode: 'NULLABLE' },
      { name: 'unit_price',   type: 'float',   mode: 'REQUIRED' },
      { name: 'unit_cost',    type: 'FLOAT',   mode: 'REQUIRED' },
      { name: 'sku',          type: 'STRING',  mode: 'NULLABLE' }
    ]
  },

  // ── Daily aggregates (populated by Cloud Function) ───────────
  daily_aggregates: {
    schema: [
      { name: 'agg_date',      type: 'DATE',    mode: 'REQUIRED' },
      { name: 'region',        type: 'STRING',  mode: 'REQUIRED' },
      { name: 'category',      type: 'STRING',  mode: 'REQUIRED' },
      { name: 'total_revenue', type: 'FLOAT',   mode: 'REQUIRED' },
      { name: 'total_orders',  type: 'INTEGER', mode: 'REQUIRED' },
      { name: 'total_profit',  type: 'FLOAT',   mode: 'REQUIRED' },
      { name: 'avg_order_val', type: 'FLOAT',   mode: 'REQUIRED' },
      { name: 'computed_at',   type: 'TIMESTAMP',mode:'REQUIRED' }
    ]
  },

  // ── Alerts log (written by Cloud Function) ───────────────────
  alerts: {
    schema: [
      { name: 'alert_id',    type: 'STRING',    mode: 'REQUIRED' },
      { name: 'alert_type',  type: 'STRING',    mode: 'REQUIRED' },
      { name: 'severity',    type: 'STRING',    mode: 'REQUIRED' },
      { name: 'message',     type: 'STRING',    mode: 'REQUIRED' },
      { name: 'metric',      type: 'STRING',    mode: 'NULLABLE' },
      { name: 'value',       type: 'FLOAT',     mode: 'NULLABLE' },
      { name: 'threshold',   type: 'FLOAT',     mode: 'NULLABLE' },
      { name: 'region',      type: 'STRING',    mode: 'NULLABLE' },
      { name: 'triggered_at',type: 'TIMESTAMP', mode: 'REQUIRED' },
      { name: 'resolved',    type: 'BOOLEAN',   mode: 'REQUIRED' }
    ]
  }
}

async function setup() {
  console.log(`\n🔧 Setting up BigQuery for project: ${PROJECT_ID}`)
  console.log(`   Dataset: ${DATASET}\n`)

  // Create dataset
  try {
    const [datasetObj] = await bigquery.createDataset(DATASET, {
      location: 'US',
      description: 'Sales Analytics Demo Dataset'
    })
    console.log(`✅ Created dataset: ${DATASET}`)
  } catch (err) {
    if (err.code === 409) {
      console.log(`ℹ  Dataset already exists: ${DATASET}`)
    } else {
      throw err
    }
  }

  const dataset = bigquery.dataset(DATASET)

  // Create tables
  for (const [tableName, config] of Object.entries(TABLES)) {
    try {
      const options = {
        schema: config.schema,
        description: `${tableName} table`,
      }

      if (config.partitioning) {
        options.timePartitioning = {
          type: config.partitioning.type,
          field: config.partitioning.field
        }
      }
      if (config.clustering) {
        options.clustering = { fields: config.clustering }
      }

      await dataset.createTable(tableName, options)
      console.log(`✅ Created table: ${DATASET}.${tableName}`)
    } catch (err) {
      if (err.code === 409) {
        console.log(`ℹ  Table already exists: ${tableName}`)
      } else {
        console.error(`❌ Error creating ${tableName}:`, err.message)
      }
    }
  }

  console.log('\n🎉 BigQuery setup complete!')
  console.log('\nNext step → seed data:')
  console.log('  node scripts/seed-bigquery.js\n')
}

setup().catch(err => {
  console.error('Setup failed:', err.message)
  process.exit(1)
})
