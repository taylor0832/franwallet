// Builds one page that runs the real data room screens on six made-up stores, with no sign-in and no network.
//   node scripts/data-room-demo.mjs out.html
// Invented names and amounts only. Nothing pressed here leaves the page.
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
export const DAY = '2027-01-01';
const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'], LABEL = { '2026-06': 'Jun 2026', '2026-07': 'Jul 2026', '2026-08': 'Aug 2026', '2026-09': 'Sep 2026', '2026-10': 'Oct 2026', '2026-11': 'Nov 2026' };
export function demoStores() {
  let n = 0;const doc = (name, document_type, extra = {}) => ({ id: 'd' + ++n, kind: 'document', created_at: '2026-12-02T00:00:00Z', updated_at: '2026-12-02T00:00:00Z', data: { name, document_type, ...extra } });
  const make = (id, name, state, base, o = {}) => {
    const months = o.months || MONTHS.slice(0, 5), co = o.company || `${name} Cookies LLC`, mask = String(4100 + id.length * 7 + base % 90);
    const docs = [...months.map((m) => doc(`Statement checking ${mask} ${m}.pdf`, 'bank_statement', { statement_period: m, account_mask: mask })),
      ...(o.packet === false ? [] : [doc(`CoverPanda published ${o.packet || 'September 2026'} financial packet — Cookies — ${name}.pdf`, 'financial_report', { category: 'Debt evidence' })]),
      ...(o.tax ? [doc(`${o.tax} business tax return ${name}.pdf`, 'tax_return', { tax_year: o.tax })] : []),
      ...(o.entity || ['a', 'o']).map((k) => k === 'a' ? doc(`Articles of Organization ${co}.pdf`, 'articles_of_organization') : doc(`Operating Agreement ${co}.pdf`, 'operating_agreement')),
      ...(o.franchise === false ? [] : [doc(`Franchise agreement ${name} signed.pdf`, 'franchise_agreement', { expiration_date: o.franchise || '2033-05-31' })]),
      ...(o.stray ? [doc(o.stray, 'franchise_agreement')] : []),
      doc(`Lease ${name}.pdf`, 'lease', { expiration_date: o.lease || '2031-04-30', ...(o.moved ? { current_tenancy_status: 'awaiting_assignment_review' } : {}) }),
      doc(`Workers comp policy ${name}.pdf`, 'insurance_policy', { effective: '2026-02-14', expiration: o.cover || '2027-08-01' }), doc(`Business policy ${name}.pdf`, 'insurance_certificate', { effective: '2026-06-01', expiration: '2027-06-01' })];
    const loans = o.loans || [['Sample Bank', base * 3.1]], records = [...docs, ...loans.map(([lender, balance, more], i) => ({ id: `${id}-l${i}`, kind: 'debt', data: { lender, balance: Math.round(balance), payment: 2100, maturity: '2031-09-01', as_of: '2026-11-30', ...more } })), { id: id + '-p', kind: 'payroll', data: { date: '2026-12-18', period_start: '2026-12-05', period_end: '2026-12-18', gross: base * .18, taxes: base * .02 } }];
    const income = MONTHS.map((_, i) => Math.round(base * (1 + [0, .04, -.03, .02, .06, .11][i])));
    const of = (t) => docs.filter((d) => t.includes(d.data.document_type)).map((d) => d.id), ok = o.checked || [], ev = (key, types) => ok.includes(key) ? [{ id: id + key, kind: 'readiness_evidence', record_key: key, data: { status: 'attached', document_ids: of(types), next_review: '2027-12-01' } }] : [];
    const full = `Sweet — ${name}, ${state}`; // the way the wallet names a store: brand, place and state
    return { wallet: { id, name: full, state, wallet_type: 'location' }, location: { wallet: { id, name: full, wallet_type: 'location' }, records, rooms: [], banks: [{ institution: 'Sample Bank', last_synced: DAY, accounts: [{ name: 'Checking', mask, type: 'depository', subtype: 'checking', current: base * .4, available: base * .4 }] }], books: [{ company: co, snapshot: { monthly: { months: MONTHS.map((m) => LABEL[m]), income, cogs: income.map((x) => x * .5), gross_profit: income.map((x) => x * .5), net_operating_income: income.map((x) => x * .09) } } }] },
      life: { records: [{ id: id + 'e', kind: 'entity', data: { name: co, entity_type: 'LLC' } }, ...(o.request ? [{ id: id + 'f', kind: 'financing', data: { amount: o.request, purpose: 'new ovens' } }] : []), ...ev('franchise', ['franchise_agreement']), ...ev('lease', ['lease']), ...ev('insurance', ['insurance_policy', 'insurance_certificate']), ...ev('entity', ['articles_of_organization', 'operating_agreement'])] } };
  };
  const every = ['franchise', 'lease', 'insurance', 'entity'];
  return [
    make('lakeview', 'Lakeview', 'OH', 84000, { months: MONTHS, tax: 2025, checked: every, request: 60000, cover: '2027-02-14' }),
    make('northside', 'Northside', 'OH', 71000, { tax: 2025, checked: every }),
    make('harbor', 'Harbor', 'OH', 52000, { tax: 2023, checked: ['lease', 'insurance'], franchise: false, entity: ['a'] }),
    make('mill-creek', 'Mill Creek', 'IN', 63000, { tax: 2023, checked: ['lease', 'franchise'], stray: 'Franchise agreement Harbor signed 2023.pdf', loans: [['Sample Bank', 120000], ['Oven Leasing Co', 18400, { maturity: null }]] }),
    make('orchard', 'Orchard', 'IN', 47000, { tax: 2023, checked: ['insurance'], franchise: false, moved: true }),
    make('summit', 'Summit', 'IN', 58000, { checked: every, entity: ['a'], packet: 'June 2026' }),
  ];
}
function shim(stores, DAY) {
  const real = Date;class Fixed extends real { constructor(...a) { a.length ? super(...a) : super(DAY + 'T17:00:00Z'); } static now() { return new real(DAY + 'T17:00:00Z').getTime(); } }window.Date = Fixed;
  const db = Object.fromEntries(stores.map((s) => [s.wallet.id, s]));let seq = 0;Object.assign(window, { WALLETS: stores.map((s) => s.wallet), WALLET_ID: 'all', ME: { id: 'demo' }, SUPABASE_URL: '', SUPABASE_ANON_KEY: '', requireLocationPro: async () => true });
  try { localStorage.getItem('x'); } catch { const m = {};Object.defineProperty(window, 'localStorage', { value: { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } } }); }
  window.escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  window.sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'demo' } } }) }, storage: { from: () => ({ uploadToSignedUrl: async () => ({}) }) } };
  const ok = (d) => ({ ok: true, json: async () => structuredClone(d), blob: async () => new Blob(['A made-up file.']) });
  window.fetch = async (url, init) => { const fn = String(url).split('/').at(-1), b = JSON.parse(init.body), s = db[b.wallet_id];await new Promise((r) => setTimeout(r, 60));
    if (b.action === 'store_status') return ok({ stores: [] });if (fn === 'location' && b.action === 'load') return ok(s.location);if (fn === 'lifecycle' && b.action === 'load') return ok(s.life);if (fn === 'billing') return ok({ pro: true });
    if (b.action === 'upload_url') return ok({ path: 'x', token: 'x' });if (b.action === 'finish_upload') { const t = /franchise/i.test(b.name) ? 'franchise_agreement' : /return/i.test(b.name) ? 'tax_return' : /statement/i.test(b.name) ? 'bank_statement' : '';s.location.records.push({ id: 'n' + ++seq, kind: 'document', created_at: DAY, updated_at: DAY, data: { name: b.name, category: b.category, ...(t ? { document_type: t } : {}) } });return ok({}); }
    if (b.action === 'readiness_evidence') { s.life.records = s.life.records.filter((r) => r.kind !== 'readiness_evidence' || r.record_key !== b.requirement).concat({ id: 'v' + ++seq, kind: 'readiness_evidence', record_key: b.requirement, data: { ...b.data, next_review: '2027-12-01' } });return ok({}); }
    if (b.action === 'readiness_reset') { s.life.records = s.life.records.filter((r) => r.record_key !== b.requirement);return ok({}); }
    if (b.action === 'publish') { const id = 'r' + ++seq;s.location.rooms.push({ id, title: b.title, access_mode: b.access_mode, recipient_emails: b.recipient_emails, created_at: DAY, expires_at: new real(real.parse(DAY) + b.days * 864e5).toISOString() });return ok({ url: 'https://example.test/room/' + id, room_id: id }); }
    if (b.action === 'revoke') { s.location.rooms.find((r) => r.id === b.id).revoked = true;return ok({}); }return ok({ events: [] }); };
  const fire = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
  window.refreshLocation = () => setTimeout(() => { const s = db[window.WALLET_ID];if (!s) return fire('fran:location', null);const location = structuredClone(s.location), life = structuredClone(s.life);fire('fran:location', location);fire('fran:readiness', { location, life }); }, 60);
  window.setActiveWallet = (id) => { window.WALLET_ID = id;fire('fran:location', null);window.refreshLocation(); };
  const tell = (t) => { const p = document.getElementById('demo-note');p.textContent = t;clearTimeout(tell.t);tell.t = setTimeout(() => { p.textContent = ''; }, 5000); };
  window.switchTab = (r) => { if (!['documents', 'dataroom', 'readiness'].includes(r)) return tell('In your own wallet, this opens that page.');document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + r)); };
  window.addEventListener('fran:open-document', () => tell('In your own wallet, this opens the file.'));
}
/* The stand-in for the wallet around the screens: its name, and the same page places. */
const STYLE = `:root{color-scheme:light}body{margin:0;background:#fff;color:#12292b;font:400 16px/1.5 'DM Sans',system-ui,sans-serif}.demo-head{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;justify-content:space-between;padding:14px clamp(16px,4vw,48px);border-bottom:1px solid #e1e7e9}.demo-head b{font:700 22px Fraunces,Georgia,serif;color:#0a3d3d}.demo-head span{color:#4a6062;font-size:15px}.page{display:none;padding:18px clamp(16px,4vw,48px)}.page.active{display:block}#demo-note{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#12292b;color:#fff;border-radius:12px;padding:12px 18px;max-width:86vw}#demo-note:empty{display:none}`;
export function page() {
  const files = ['fran-core.js', 'fran-wallet-model.js', 'fran-readiness-core.js', 'fran-room-presentation.js', 'fran-room-builder.js', 'fran-bank-room-core.js', 'fran-room-views.js', 'fran-bank-room.js'], safe = (s) => s.replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Data rooms, made-up stores</title><meta name="claude:search" content="A clickable copy of the FranWallet data room screens with six made-up stores. A board shows which of ten lender papers each store has, and each store opens as ten tiles. Press squares, copy files over, write requests and prepare a package. Nothing is sent."><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Fraunces:wght@700&display=swap"><style>${STYLE}${read('fran-room-presentation.css')}${read('fran-bank-room.css')}</style></head><body><header class="demo-head"><b>FranWallet</b><span>Made-up stores. Nothing here is real or sent.</span></header><main id="view-wallet"><div class="main">${['documents', 'dataroom', 'readiness'].map((p) => `<div class="page" id="page-${p}"><div class="main-hdr"><h1>Data room</h1></div></div>`).join('')}</div></main><p id="demo-note" role="status"></p>
<script>(${safe(shim.toString())})(${safe(JSON.stringify(demoStores()))},${JSON.stringify(DAY)});</script>${files.map((f) => `<script>${safe(read(f))}</script>`).join('\n')}<script>switchTab('documents');</script></body></html>`;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').at(-1))) fs.writeFileSync(process.argv[2] || 'data-room-demo.html', page());
