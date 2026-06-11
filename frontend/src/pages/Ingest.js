import { useState } from 'react'
import { ingestSale } from '../services/api'
import toast from 'react-hot-toast'

const CATEGORIES = ['Electronics','Software','Accessories','Services','Office Supplies']
const REGIONS    = ['North America','Europe','Asia Pacific','Latin America','Middle East']
const SEGMENTS   = ['Enterprise','SMB','Startup','Consumer','Government']
const CHANNELS   = ['Direct','Partner','Online','Reseller','Marketplace']
const PRODUCTS   = {
  Electronics:     [{ id:'P001', name:'iPhone 15 Pro', price:1299, cost:820 },{ id:'P003', name:'AirPods Pro 2', price:249, cost:140 }],
  Software:        [{ id:'P006', name:'Adobe Creative Suite', price:599, cost:80 },{ id:'P007', name:'Microsoft 365', price:99, cost:20 }],
  Accessories:     [{ id:'P009', name:'Magic Mouse', price:99, cost:42 },{ id:'P010', name:'USB-C Hub', price:69, cost:24 }],
  Services:        [{ id:'P012', name:'Cloud Storage 1TB', price:120, cost:30 }],
  'Office Supplies':[{ id:'P014', name:'Ergonomic Chair', price:399, cost:185 }]
}
const COUNTRIES = { 'North America':['US','CA','MX'], Europe:['UK','DE','FR'], 'Asia Pacific':['JP','AU','SG'], 'Latin America':['BR','AR'], 'Middle East':['AE','SA'] }

const blank = { category:'Electronics', product_id:'P001', product_name:'iPhone 15 Pro', region:'North America', country:'US', customer_segment:'Enterprise', quantity:1, unit_price:1299, discount:0, channel:'Direct', sales_rep:'' }

export default function IngestPage() {
  const [form,    setForm]    = useState(blank)
  const [loading, setLoading] = useState(false)
  const [result,  setResult]  = useState(null)
  const [history, setHistory] = useState([])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const handleCategoryChange = (cat) => {
    const prods = PRODUCTS[cat] || []
    const prod  = prods[0] || { id: '', name: '', price: 0, cost: 0 }
    const countries = COUNTRIES[form.region] || ['US']
    setForm(f => ({
      ...f, category: cat,
      product_id: prod.id, product_name: prod.name,
      unit_price: prod.price, country: countries[0]
    }))
  }

  const handleProductChange = (prodId) => {
    const prods = PRODUCTS[form.category] || []
    const prod  = prods.find(p => p.id === prodId) || {}
    setForm(f => ({ ...f, product_id: prodId, product_name: prod.name || '', unit_price: prod.price || 0 }))
  }

  const handleRegionChange = (region) => {
    const countries = COUNTRIES[region] || ['US']
    setForm(f => ({ ...f, region, country: countries[0] }))
  }

  // Compute derived fields
  const revenue = parseFloat(((form.unit_price * form.quantity) * (1 - (form.discount / 100))).toFixed(2))
  const cost    = parseFloat(((PRODUCTS[form.category]?.find(p => p.id === form.product_id)?.cost || 0) * form.quantity).toFixed(2))
  const profit  = parseFloat((revenue - cost).toFixed(2))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = { ...form, quantity: Number(form.quantity), unit_price: Number(form.unit_price), discount: Number(form.discount) / 100, revenue, cost, profit }
      const res = await ingestSale(payload)
      setResult(res)
      setHistory(h => [{ ...payload, id: res.record?.transaction_id, at: new Date().toLocaleTimeString() }, ...h.slice(0, 9)])
      toast.success(`✅ Sale ingested! ID: ${res.record?.transaction_id || res.ids?.[0]}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className='page'>
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>📥 Data Ingestion</h2>
        <p style={{ fontSize: 13, color: 'var(--text2)' }}>
          Calls the <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--blue2)', background: 'var(--bg3)', padding: '1px 5px', borderRadius: 3 }}>dataIngestion</code> Cloud Function → BigQuery Streaming Insert
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 16 }}>
        {/* Form */}
        <div className='card' style={{ padding: 24 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>New Sale Record</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text3)', fontWeight: 400 }}>→ POST /api/functions/ingest → Cloud Function → BigQuery</span>
          </div>
          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              {/* Category */}
              <div style={{ marginBottom: 0 }}>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Category</label>
                <select className='input' value={form.category} onChange={e => handleCategoryChange(e.target.value)}>
                  {CATEGORIES.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              {/* Product */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Product</label>
                <select className='input' value={form.product_id} onChange={e => handleProductChange(e.target.value)}>
                  {(PRODUCTS[form.category] || []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              {/* Region */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Region</label>
                <select className='input' value={form.region} onChange={e => handleRegionChange(e.target.value)}>
                  {REGIONS.map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
              {/* Country */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Country</label>
                <select className='input' value={form.country} onChange={e => set('country', e.target.value)}>
                  {(COUNTRIES[form.region] || []).map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
              {/* Quantity */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Quantity</label>
                <input className='input' type='number' min='1' max='100' value={form.quantity} onChange={e => set('quantity', e.target.value)} />
              </div>
              {/* Discount */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Discount %</label>
                <input className='input' type='number' min='0' max='50' value={form.discount} onChange={e => set('discount', e.target.value)} />
              </div>
              {/* Segment */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Customer Segment</label>
                <select className='input' value={form.customer_segment} onChange={e => set('customer_segment', e.target.value)}>
                  {SEGMENTS.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              {/* Channel */}
              <div>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--text3)', marginBottom: 5 }}>Channel</label>
                <select className='input' value={form.channel} onChange={e => set('channel', e.target.value)}>
                  {CHANNELS.map(c => <option key={c}>{c}</option>)}
                </select>
              </div>
            </div>

            {/* Computed Preview */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, margin: '18px 0', padding: '14px 16px', background: 'var(--bg3)', borderRadius: 6, border: '1px solid var(--border)' }}>
              {[
                { label: 'Revenue',  value: `$${revenue.toLocaleString()}`, color: 'var(--blue2)' },
                { label: 'Cost',     value: `$${cost.toLocaleString()}`,    color: 'var(--yellow)' },
                { label: 'Profit',   value: `$${profit.toLocaleString()}`,  color: profit > 0 ? 'var(--green2)' : 'var(--red2)' },
              ].map(item => (
                <div key={item.label} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 10, color: 'var(--text3)', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{item.label}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 600, color: item.color }}>{item.value}</div>
                </div>
              ))}
            </div>

            <button type='submit' className='btn btn-blue' style={{ width: '100%', justifyContent: 'center', padding: 11 }} disabled={loading}>
              {loading ? (
                <><div className='spinner' style={{ width: 14, height: 14, borderWidth: 2 }} /> Ingesting via Cloud Function…</>
              ) : (
                '📤 Ingest Sale Record → BigQuery'
              )}
            </button>
          </form>
        </div>

        {/* Sidebar: result + history */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Latest Result */}
          {result && (
            <div className='card' style={{ padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--green2)', marginBottom: 10 }}>✅ Last Insert Result</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                {[
                  ['Source',    result.source === 'cloud_function' ? '☁️ Cloud Function' : '🗄 Direct BQ'],
                  ['Inserted',  result.inserted || 1],
                  ['TX ID',     result.record?.transaction_id || result.ids?.[0] || '—'],
                  ['Timestamp', result.record?.ingested_at?.slice(11,19) || '—'],
                ].map(([k, v]) => (
                  <div key={k} style={{ background: 'var(--bg3)', borderRadius: 4, padding: '7px 10px' }}>
                    <div style={{ fontSize: 9, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 2 }}>{k}</div>
                    <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text)', wordBreak: 'break-all' }}>{String(v)}</div>
                  </div>
                ))}
              </div>
              {result.note && <div style={{ fontSize: 10, color: 'var(--text3)', fontStyle: 'italic' }}>{result.note}</div>}
            </div>
          )}

          {/* History */}
          {history.length > 0 && (
            <div className='card' style={{ padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', marginBottom: 10 }}>Session History ({history.length})</div>
              {history.map((h, i) => (
                <div key={i} style={{ padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: 11 }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--blue2)', marginBottom: 2 }}>{h.id}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text2)' }}>
                    <span>{h.product_name} × {h.quantity}</span>
                    <span style={{ color: 'var(--green2)' }}>${(h.revenue || 0).toLocaleString()}</span>
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text3)' }}>{h.region} · {h.at}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
