# BigQuery Analytics + Cloud Functions Demo

A full-stack analytics dashboard using **Google BigQuery** as the data warehouse and **3 Google Cloud Functions** for data processing, aggregation and alerting.

---

## 🏗 Architecture

```
React Frontend
     ↓ axios
Node.js Express API
     ↓ @google-cloud/bigquery
Google BigQuery (sales_analytics dataset)
     ↑ ↓
Cloud Functions (3 functions)
  ├── dataIngestion    → HTTP trigger → streaming insert
  ├── salesAggregator  → HTTP + Cloud Scheduler → daily aggregates
  └── alertTrigger     → Pub/Sub + HTTP → anomaly detection
```

---

## 🔧 GCP Setup (Step by Step)

### 1. Create GCP Project
```bash
gcloud projects create bigquery-demo-YOUR_NAME
gcloud config set project bigquery-demo-YOUR_NAME
```

### 2. Enable APIs
```bash
gcloud services enable bigquery.googleapis.com
gcloud services enable cloudfunctions.googleapis.com
gcloud services enable cloudscheduler.googleapis.com
gcloud services enable pubsub.googleapis.com
```

### 3. Create Service Account
```bash
# Create SA
gcloud iam service-accounts create bigquery-demo \
  --display-name="BigQuery Demo Service Account"

# Grant BigQuery Admin
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member="serviceAccount:bigquery-demo@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/bigquery.admin"

# Download credentials JSON
gcloud iam service-accounts keys create ./backend/credentials.json \
  --iam-account=bigquery-demo@YOUR_PROJECT_ID.iam.gserviceaccount.com
```

### 4. Configure Environment
```bash
cd backend
cp .env.example .env
# Edit .env and set:
#   GCP_PROJECT_ID=your-project-id
#   GOOGLE_APPLICATION_CREDENTIALS=./credentials.json
```

### 5. Install & Setup
```bash
npm run install:all
npm run setup    # Creates dataset + 4 tables in BigQuery
npm run seed     # Inserts 2000 sales records
```

### 6. Run the App
```bash
npm run dev
```
- Frontend → **http://localhost:3000**
- Backend  → **http://localhost:5000**

---

## ☁️ Deploy Cloud Functions

### Function 1 — Data Ingestion (HTTP)
```bash
cd cloud-functions/data-ingestion
npm install
gcloud functions deploy dataIngestion \
  --runtime nodejs20 \
  --trigger-http \
  --allow-unauthenticated \
  --region us-central1 \
  --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics
```

### Function 2 — Sales Aggregator (HTTP + Scheduled)
```bash
cd cloud-functions/sales-aggregator
npm install
gcloud functions deploy salesAggregator \
  --runtime nodejs20 \
  --trigger-http \
  --allow-unauthenticated \
  --region us-central1 \
  --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics

# Schedule to run daily at 1am UTC:
gcloud scheduler jobs create http sales-daily-aggregator \
  --schedule="0 1 * * *" \
  --uri="https://us-central1-YOUR_PROJECT.cloudfunctions.net/salesAggregator" \
  --message-body='{"date":"AUTO"}' \
  --time-zone="UTC"
```

### Function 3 — Alert Trigger (Pub/Sub)
```bash
# Create Pub/Sub topic
gcloud pubsub topics create sales-alerts

cd cloud-functions/alert-trigger
npm install
gcloud functions deploy alertTrigger \
  --runtime nodejs20 \
  --trigger-topic sales-alerts \
  --region us-central1 \
  --set-env-vars GCP_PROJECT_ID=YOUR_PROJECT,BQ_DATASET=sales_analytics

# Test: publish a message
gcloud pubsub topics publish sales-alerts --message='{"check":"all"}'
```

### Update backend .env with deployed URLs
```env
CF_SALES_AGGREGATOR_URL=https://us-central1-YOUR_PROJECT.cloudfunctions.net/salesAggregator
CF_DATA_INGESTION_URL=https://us-central1-YOUR_PROJECT.cloudfunctions.net/dataIngestion
CF_ALERT_TRIGGER_URL=https://us-central1-YOUR_PROJECT.cloudfunctions.net/alertTrigger
```

---

## 📊 BigQuery Tables

| Table | Description | Partitioned | Clustered |
|---|---|---|---|
| `sales` | Raw transactions (2000 rows seeded) | By `order_date` (DAY) | `category`, `region` |
| `products` | Product reference data (15 products) | — | — |
| `daily_aggregates` | Pre-aggregated daily summaries | — | — |
| `alerts` | Alert log from Cloud Function | — | — |

---

## 🔌 API Endpoints

| Method | Route | BigQuery Query |
|--------|-------|---------------|
| GET | `/api/analytics/overview` | SUM(revenue), COUNT(*), AVG(revenue) with period comparison |
| GET | `/api/analytics/revenue-timeline` | DATE_TRUNC + SUM(revenue) GROUP BY period |
| GET | `/api/analytics/by-category` | GROUP BY category ORDER BY revenue DESC |
| GET | `/api/analytics/by-region` | GROUP BY region, country |
| GET | `/api/analytics/top-products` | GROUP BY product ORDER BY revenue DESC |
| GET | `/api/analytics/by-channel` | GROUP BY channel |
| GET | `/api/analytics/by-segment` | GROUP BY customer_segment |
| GET | `/api/analytics/sales-reps` | GROUP BY sales_rep |
| GET | `/api/analytics/recent-transactions` | ORDER BY order_date DESC LIMIT N |
| POST | `/api/analytics/custom-query` | Run any SELECT query |
| POST | `/api/functions/ingest` | Streaming insert → sales table |
| POST | `/api/functions/aggregate` | Triggers salesAggregator CF |
| POST | `/api/functions/check-alerts` | Triggers alertTrigger CF |
| GET | `/api/functions/alerts` | SELECT * FROM alerts |

---

## 📁 Project Structure

```
bigquery-demo/
├── backend/
│   ├── config/
│   │   └── bigquery.js         # BigQuery client + helpers
│   ├── routes/
│   │   ├── analytics.js        # All BigQuery SQL query routes
│   │   └── functions.js        # Cloud Functions proxy routes
│   ├── scripts/
│   │   ├── setup-bigquery.js   # Creates dataset + tables
│   │   └── seed-bigquery.js    # Seeds 2000 sales records
│   ├── server.js
│   └── .env.example
│
├── cloud-functions/
│   ├── data-ingestion/
│   │   └── index.js            # HTTP → BigQuery streaming insert
│   ├── sales-aggregator/
│   │   └── index.js            # HTTP/Scheduled → daily aggregates
│   └── alert-trigger/
│       └── index.js            # Pub/Sub → anomaly detection + alert log
│
├── frontend/src/
│   ├── components/
│   │   ├── layout/Sidebar.js   # GCP-themed sidebar with BQ status
│   │   └── charts/ChartHelpers.js
│   ├── pages/
│   │   ├── Overview.js         # KPIs + timeline + channel + transactions
│   │   ├── Revenue.js          # Revenue deep-dive + granularity control
│   │   ├── Products.js         # Product performance table + chart
│   │   ├── Geography.js        # Region + country + segments + sales reps
│   │   ├── Functions.js        # Cloud Functions hub + trigger + alerts
│   │   ├── Ingest.js           # Live data ingestion form
│   │   └── Query.js            # SQL Explorer with CSV export
│   ├── services/api.js
│   ├── hooks/useAsync.js
│   └── styles/globals.css
│
└── README.md
```

---

## 💡 BigQuery Features Demonstrated

| Feature | Where Used |
|---|---|
| **Partitioned Tables** | `sales` table partitioned by `order_date` for query cost optimization |
| **Clustered Tables** | `sales` clustered by `category, region` for filter performance |
| **DATE_TRUNC** | Revenue timeline with DAY/WEEK/MONTH granularity |
| **Parameterized Queries** | All queries use `@params` to prevent SQL injection |
| **Window Functions** | Period-over-period comparison (prev 30 days vs current) |
| **Streaming Insert API** | dataIngestion Cloud Function uses streaming insert |
| **Standard SQL** | All queries use Standard SQL (not Legacy) |
| **Aggregations** | SUM, COUNT, AVG, COUNT DISTINCT, nested GROUP BY |
| **TIMESTAMP functions** | TIMESTAMP_SUB, CURRENT_TIMESTAMP for date filtering |
| **Text Index / LIKE** | Custom query explorer with pattern matching |
