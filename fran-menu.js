/* A short menu. The pages people use every day stay in it; everything else is one press away on "All pages",
   where each one says what it is for. Nothing is removed, and a page opened from there works as before. */
(() => {
'use strict';
const DAILY = ['now', 'yearplan', 'home', 'email', 'today', 'invoices', 'capital', 'dashboard', 'banking', 'payroll', 'settings'], MOST = 9;
const ABOUT = {
  ask: 'Ask a question about one wallet.', books: 'Sales, costs and profit from QuickBooks.', insurance: 'Policies, renewal dates and certificates.',
  company: 'Company details, filings and deadlines.', documents: 'Share records with a bank, partner or buyer.', routines: 'Jobs Fran runs for you on a schedule.',
  services: 'Write to the FranWallet team.', marketplace: 'Bookkeeping, payroll, insurance and other help.', community: 'Other owners and events.',
  now: 'What needs you today.', today: 'Your email, tasks and the day’s brief.', email: 'Business email and shared to-dos.', invoices: 'Bills to pay, and who has them.', capital: 'When a store needs money from its owners.', dashboard: 'Cash, sales and labor in one view.', banking: 'Balances and payments.', payroll: 'Labor cost and next week’s hours.',
  admin: 'For the FranWallet team.', people: 'Who can see your stores, and what they see.', plan: 'Opening costs, sales and the first year.', connectors: 'Banks, QuickBooks, payroll and schedules.' };
/* Where each page sits in the menu. Within a group the pages keep the order their own files gave them. */
const GROUPS = [['', ['now', 'yearplan', 'home', 'stores', 'today', 'email', 'ask', 'dashboard']], ['Money', ['banking', 'invoices', 'capital', 'books', 'payroll']], ['Business', ['company', 'insurance', 'documents', 'plan']], ['More', []]], LAST = GROUPS.length - 1;
const groupOf = (key) => { const at = GROUPS.findIndex(([, keys]) => keys.includes(key));return at < 0 ? LAST : at; };
const nameOf = (b) => ([...b.childNodes].map((n) => n.textContent.trim()).find((t) => /[a-z]{3}/i.test(t)) || b.textContent.trim());
const keyOf = (b) => b.id === 'fran-hub-nav' ? 'connectors' : b.id === 'bp-nav' ? 'plan' : b.dataset.page || '';
/** Which items stay. A short menu, such as a limited login's, is left alone. */
const split = (items, only) => only ? { keep: items.filter((i) => only.includes(i.key)), more: items.filter((i) => !only.includes(i.key)) } : items.length <= MOST ? { keep: items, more: [] } : { keep: items.filter((i) => DAILY.includes(i.key)), more: items.filter((i) => !DAILY.includes(i.key)) };

function attach() {
  const side = document.querySelector('#view-wallet .sidebar'), main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!side || !main || !nav) return;
  const page = document.createElement('div');page.className = 'page';page.id = 'page-all';main.append(page);
  const all = document.createElement('button');all.type = 'button';all.className = 'nav-item release-nav';all.dataset.page = 'all';all.textContent = 'All pages';all.hidden = true;all.onclick = () => { switchTab('all');paint();main.scrollTop = 0; };
  let more = [], busy = false;
  // Hidden by this file, not by the page: an item the page itself hides is not offered on "All pages" either.
  const items = () => [...side.querySelectorAll('.nav-item')].filter((b) => { if (b === all) return false;b.classList.remove('fm-away');return b.offsetParent !== null; }).map((b) => ({ b, key: keyOf(b), name: nameOf(b) }));
  const E = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const paint = () => { page.innerHTML = `<div class="fm"><h1 tabindex="-1">All pages</h1><ul>${more.map((i, n) => `<li><button type="button" data-n="${n}"><b>${E(i.name)}</b><span>${E(ABOUT[i.key] || '')}</span></button></li>`).join('')}</ul></div>`; };
  page.onclick = (e) => { const b = e.target.closest('[data-n]');if (b) more[+b.dataset.n]?.b.click(); };
  const labels = GROUPS.map(([name]) => { if (!name) return null;const p = document.createElement('p');p.className = 'fm-group';p.textContent = name;return p; });
  /* Moves the menu's own children into group order, and only when the order is wrong, so a focused item is never disturbed for nothing. */
  const group = () => {
    const kids = [...nav.children].filter((n) => !labels.includes(n)), key = (n) => { const b = n.matches('.nav-item') ? n : n.querySelector('.nav-item');return b ? keyOf(b) : ''; }, seen = (n) => n.offsetParent !== null;
    const sets = GROUPS.map((_, g) => kids.filter((n) => groupOf(key(n)) === g)), grouped = kids.filter(seen).length > 5;
    const want = sets.flatMap((set, g) => grouped && labels[g] && set.some(seen) ? [labels[g], ...set] : set);
    for (const p of labels) if (p && !want.includes(p)) p.remove();
    if (want.length === nav.children.length && want.every((n, i) => nav.children[i] === n)) return;
    const had = document.activeElement;want.forEach((n, i) => { if (nav.children[i] !== n) nav.insertBefore(n, nav.children[i] || null); });if (had && nav.contains(had) && had !== document.activeElement) had.focus({ preventScroll: true });
  };
  const sort = () => {
    if (busy || nav.hidden || nav.offsetParent === null) return;busy = true;
    const s = split(items(), window.FranGuide?.menu?.());more = s.more;for (const i of more) i.b.classList.add('fm-away');
    all.hidden = !more.length;const last = nav.querySelector('[data-page=settings]');if (last ? all.nextElementSibling !== last : !all.isConnected) last ? last.before(all) : nav.append(all);
    group();const here = page.classList.contains('active') || more.some((i) => i.b.classList.contains('active'));all.classList.toggle('active', here);all.setAttribute('aria-current', here ? 'page' : 'false');
    if (page.classList.contains('active')) paint();
    watch.takeRecords();busy = false;
  };
  let wait = 0;const soon = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0;sort(); }); }, watch = new MutationObserver(soon);
  watch.observe(side, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  addEventListener('resize', soon);addEventListener('fran:home', soon);soon();
}
window.FranMenu = { split, groupOf, GROUPS, DAILY, ABOUT };if (typeof document !== 'undefined' && document.querySelector) attach();
})();
