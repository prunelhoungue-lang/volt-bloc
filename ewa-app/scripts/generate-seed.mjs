// Génère supabase/seed.sql à partir de src/lib/demo-data.json
// Utilisation : npm run seed
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const data = JSON.parse(readFileSync(new URL('../src/lib/demo-data.json', import.meta.url), 'utf8'))
const uuid = (id) => {
  const h = createHash('md5').update(`ewa:${id}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}
const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const j = (v) => `${q(JSON.stringify(v))}::jsonb`

const out = ['-- Généré par scripts/generate-seed.mjs : ne pas modifier à la main.', 'begin;']
for (const s of data.salons) {
  const sid = uuid(s.id)
  out.push(`insert into salons (id, slug, name, city, district, address, phone, description, deposit_percent, cover_seed, status) values (${q(sid)}, ${q(s.slug)}, ${q(s.name)}, ${q(s.city)}, ${q(s.district)}, ${q(s.address)}, ${q(s.phone)}, ${j(s.description)}, ${s.depositPercent}, ${s.coverSeed}, 'active');`)
  for (const h of s.hours)
    out.push(`insert into opening_hours (salon_id, weekday, opens, closes) values (${q(sid)}, ${h.weekday}, ${q(h.opens)}, ${q(h.closes)});`)
  s.services.forEach((x, i) =>
    out.push(`insert into services (id, salon_id, category, name, duration_min, price_xof, sort) values (${q(uuid(x.id))}, ${q(sid)}, ${q(x.category)}, ${j(x.name)}, ${x.durationMin}, ${x.priceXof}, ${i});`))
  s.stylists.forEach((x, i) => {
    out.push(`insert into stylists (id, salon_id, name, specialty, sort) values (${q(uuid(x.id))}, ${q(sid)}, ${q(x.name)}, ${j(x.specialty)}, ${i});`)
    for (const sv of x.serviceIds)
      out.push(`insert into stylist_services (stylist_id, service_id) values (${q(uuid(x.id))}, ${q(uuid(sv))});`)
  })
}
out.push('commit;', '')
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), out.join('\n'))
console.log(`supabase/seed.sql : ${data.salons.length} salons`)
