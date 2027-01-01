/* How a data room looks: ten papers on a board, each with its fact on the front, and one grid for every store.
   Pure drawing. Everything shown comes from FranBankRoom's one checklist; presses are handled in fran-bank-room.js. */
(function (root) {
'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const Bank = root.FranBankRoom, short = { funding_plan: 'Request', current_financials: 'Books', business_returns: 'Taxes', bank_statements: 'Bank', debt: 'Loans', labor: 'Payroll', entity: 'Company', franchise: 'Franchise', lease: 'Lease', insurance: 'Insurance', other: 'Everything else' };
const B = (act, label, kind = '', arg = '') => `<button type="button" class="bkr-btn ${kind}" data-k="${act}"${arg ? ` data-a="${E(arg)}"` : ''}>${E(label)}</button>`;
const title = (text) => `<h1 tabindex="-1">${E(text)}</h1>`, stores = (n) => `${n} ${n === 1 ? 'store' : 'stores'}`, names = (list) => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
const MARK = { ready: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>', old: 'Old', check: 'Check', missing: 'Missing', skip: 'Not needed', asked: 'Asked' };
const stateOf = (i, asked) => asked && !['ready', 'skip'].includes(i.state) ? 'asked' : i.state, wordOf = (i, asked) => stateOf(i, asked) === 'asked' ? `Asked ${asked.to}, back ${Bank.day(asked.follow).replace(/, \d{4}$/, '')}` : i.label;
const markOf = (i, s) => s !== 'asked' && i.label === 'Incomplete' ? 'Part' : MARK[s];
const strip = (items, asked = {}) => `<span class="rmv-strip" aria-hidden="true">${items.filter((i) => i.state !== 'skip').map((i) => `<i class="${stateOf(i, asked[i.id])}"></i>`).join('')}</span>`;

/* The fact on the front of each paper, drawn the way that paper reads. */
function face(i) {
  if (i.months) return `<span class="rmv-months">${i.months.map((m) => `<span class="${m.have ? 'on' : ''}"><i></i>${E(Bank.monthName(m.key).slice(0, 3))}<span class="rmv-sr">${m.have ? ' saved' : ' missing'}</span></span>`).join('')}</span>`;
  if (i.parts) return `<span class="rmv-parts">${i.parts.map(([n, on]) => `<span class="${on ? 'on' : ''}"><i></i>${E(n)}<span class="rmv-sr">${on ? ', saved' : ', missing'}</span></span>`).join('')}</span>`;
  const top = Math.max(...(i.bars || []).map((b) => b.value || 0), 1), bars = i.bars?.length > 1 ? `<span class="rmv-bars" aria-hidden="true">${i.bars.map((b) => `<i style="height:${Math.max(6, Math.round((b.value || 0) / top * 100))}%"></i>`).join('')}</span>` : '';
  return `${i.fact ? `<strong>${E(i.fact)}</strong>` : ''}${bars}`;
}
function paper(i, asked) {
  const s = stateOf(i, asked), f = face(i);
  return `<li><button type="button" class="rmv-paper ${s}" data-k="item" data-a="${E(i.id)}" data-state="${s}"><span class="rmv-name">${E(i.title)}</span><span class="rmv-face">${f || `<span class="rmv-say">${E(i.detail)}</span>`}</span><span class="rmv-tag">${s === 'ready' ? MARK.ready : ''}${E(wordOf(i, asked))}</span></button></li>`;
}
/** The card that says what to do next. Same shape on a store and on the board. */
const card = (head, text, acts, extra = '') => `<section class="rmv-card"><small>Next</small><h2>${E(head)}</h2><p>${E(text)}</p>${extra}<div class="bkr-acts">${acts}</div></section>`;
function room({ name, list, asked = {}, group = false }) {
  const n = list.items.filter((i) => !['ready', 'skip'].includes(i.state) && !(asked[i.id] && !asked[i.id].due)).sort((a, b) => a.first - b.first)[0], who = list.audience === 'lender' ? 'a lender' : 'a buyer', out = list.items.filter((i) => asked[i.id] && !['ready', 'skip'].includes(i.state) && !asked[i.id].due).length;
  return `${group ? B('everystore', 'All stores', 'plain') : ''}${title(!list.next ? `${name} is ready for ${who}` : `${name} has ${list.ready} of ${list.total} papers ready`)}${strip(list.items, asked)}
    ${n ? card(n.title, n.detail, B('item', n.confirm ? 'Open and check it' : 'Get this one done', 'go', n.id) + B('prepare', 'Package it anyway', '', list.audience)) : out ? card('Waiting on answers', `You asked for ${out === 1 ? 'the last paper' : `the last ${out} papers`}. Each one comes back here on its day.`, B('prepare', 'Package it anyway', '', list.audience)) : card('Package it', `Every paper ${who} usually asks for is here and current.`, B('prepare', `Share with ${who}`, 'go', list.audience))}
    <ul class="rmv-papers" aria-label="Papers">${list.items.map((i) => paper(i, asked[i.id])).join('')}</ul>
    <div class="bkr-acts">${list.audience === 'lender' ? B('audience', 'Show what a buyer asks for', 'plain', 'buyer') : B('audience', 'Show what a lender asks for', 'plain', 'lender')}</div>
    <p class="bkr-quiet">A usual list, not one lender’s rules. Looking here shares nothing.</p>`;
}
const mailto = (r, text) => `mailto:?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent((text ?? r.text).replace(/\n/g, '\r\n'))}`;
/** A message already written. The person sends it from their own email, then says so. */
function letter(r, { text, key, lead = false, asked = null }) {
  return `<section class="rmv-letter"><h2>${asked ? `You asked ${E(asked.to)} on ${E(Bank.day(asked.at))}` : `Ask ${E(r.to)}`}</h2><p>${asked ? (asked.due ? 'It hasn’t shown up yet. Here is the message again.' : `If it hasn’t shown up by ${E(Bank.day(asked.follow))}, it comes back to the top.`) : 'The message is written. It goes from your own email.'}</p>
    <label class="bkr-one bkr-wide">${E(r.subject)}<textarea data-letter="${E(key)}" rows="${Math.min(18, (text ?? r.text).split('\n').length + 1)}">${E(text ?? r.text)}</textarea></label>
    <div class="bkr-acts"><a class="bkr-btn ${lead ? 'go' : ''}" data-k="mail" href="${E(mailto(r, text))}">Open in my email</a>${B('copyletter', 'Copy it', '')}${asked && !asked.due ? B('unask', 'I didn’t send it', '', key) : B('sent', 'I sent it', '', key)}</div></section>`;
}
/** One paper: what it is, whether it is right, and the shortest way to finish it. */
function item({ i, store, here = [], away = [], searched = true, ask = null, asked = null, text, email = false, group = false }) {
  const done = ['ready', 'skip'].includes(i.state), wait = asked && !asked.due, lead = wait ? '' : i.confirm ? 'confirm' : away.length ? 'away' : here.length ? 'here' : ask ? 'ask' : 'add', go = (k) => lead === k && !done ? 'go' : '';
  const file = (f, acts, small) => `<li><span><b>${E(f.name)}</b>${small ? `<small>${E(small)}</small>` : ''}</span><span>${acts}</span></li>`;
  const saved = i.files.length ? `<section><h2>${i.confirm ? 'Open and check' : 'In the room'}</h2><ul class="bkr-list bkr-pair">${i.files.map((f) => file(f, B('open', 'Open', '', f.id))).join('')}</ul></section>` : '';
  const add = i.action.upload ? `<label class="bkr-btn ${go('add')} bkr-file">${i.id === 'bank_statements' ? 'Add statements' : E(i.action.label)}<input type="file" data-upload="${E(i.upload)}"${i.id === 'bank_statements' ? ' multiple' : ''} accept=".pdf,.csv,.xlsx,.txt,.png,.jpg,.jpeg"></label>` : B('route', i.action.label, go('add'), i.action.route);
  return `${B('tab', `Back to ${store}`, 'plain', 'home')}${title(i.title)}<p>${E(i.why)}</p>
    <div class="rmv-fact ${stateOf(i, asked)}"><div class="rmv-face">${face(i)}</div><p><b>${E(wordOf(i, asked))}.</b> ${E(i.detail)}</p></div>
    ${i.confirm ? `${saved}<div class="bkr-acts">${B('right', i.files.length === 1 ? 'This is the right file' : `All ${i.files.length} are right`, go('confirm'))}</div>` : ''}
    ${away.length && !done ? `<section><h2>Found in another store</h2><p>The name says ${E(store)}, but it is saved somewhere else. Open it, then bring a copy here.</p><ul class="bkr-list bkr-pair">${away.map((f, n) => file(f, B('openaway', 'Open', '', f.store_id + ':' + f.id) + B('bring', 'Copy it here', n ? '' : go('away'), f.store_id + ':' + f.id), 'Saved under ' + f.store)).join('')}</ul></section>` : ''}
    ${here.length && !done && !i.confirm ? `<section><h2>Is it one of these?</h2><ul class="bkr-list bkr-pair">${here.slice(0, 4).map((f, n) => file(f, B('open', 'Open', '', f.id) + B('use', 'Use this', n ? '' : go('here'), f.id))).join('')}</ul></section>` : ''}
    ${ask && !done && !i.confirm ? letter(ask, { text, key: i.id, lead: lead === 'ask', asked }) : ''}
    <section>${done || i.confirm ? `<h2>${i.confirm ? 'Not right?' : 'Something newer?'}</h2>` : ask || here.length || away.length ? '<h2>Have it already?</h2>' : ''}<div class="bkr-acts">${add}${i.action.upload && i.id !== 'bank_statements' ? B('pick', 'Use a file already saved', '', i.id) : ''}${email ? B('email', 'Look in my email', '', i.id) : ''}${group && !searched && !done ? B('search', 'Look in my other stores', '', i.id) : ''}</div></section>
    ${i.confirm ? '' : saved}
    ${i.id === 'insurance' ? '' : i.state === 'skip' ? `<div class="bkr-acts">${B('unskip', 'It does apply after all', 'plain', i.id)}</div>` : `<div class="bkr-acts">${B('skip', 'This doesn’t apply to this store', 'plain', i.id)}</div>`}`;
}
/* ---- Every file, on the shelf of the paper it belongs to. One shelf shows at a time, so nothing is a long list. ---- */
function files({ shelves, at, query = '', made = '' }) {
  const all = shelves.reduce((n, s) => n + s.files.length, 0), q = query.toLowerCase(), hit = (f) => (f.title + ' ' + f.name).toLowerCase().includes(q), on = shelves.find((s) => s.id === at) || shelves[0];
  const line = (f) => `<li><button type="button" data-k="open" data-a="${E(f.id)}"><span><b>${E(f.title)}</b>${f.name !== f.title ? `<small>${E(f.name)}</small>` : ''}${f.check ? '<small>Check what this is before you share it.</small>' : ''}</span><em>Open</em></button></li>`, rows = (list) => `<ul class="bkr-list">${list.map(line).join('')}</ul>`;
  const grid = (list, through) => { const g = Bank.accountGrid(list, through);return g.rows.length ? `<div class="rmv-scroll"><table class="rmv-grid"><thead><tr><th scope="col">Account</th>${g.months.map((m) => `<th scope="col">${E(Bank.monthName(m).replace(/ 20/, ' ’'))}</th>`).join('')}</tr></thead><tbody>${g.rows.map((r) => `<tr><th scope="row">${E(r.account ? 'Ending ' + r.account : 'No number saved')}</th>${r.cells.map((f, n) => `<td>${f ? `<button type="button" class="rmv-cell ready" data-k="open" data-a="${E(f.id)}" aria-label="Open ${E(f.title)}">${MARK.ready}</button>` : `<span class="rmv-cell missing" role="img" aria-label="${E(Bank.monthName(g.months[n]))} missing"></span>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${g.loose.length ? rows(g.loose) : ''}` : rows(list); };
  const found = q ? shelves.flatMap((s) => s.files).filter(hit) : [], body = q ? (found.length ? rows(found) : '<p class="bkr-state">No file has that name.</p>') : !on ? '<p class="bkr-state">Files you add show here. They stay private.</p>' : `<section><h2>${E(on.title)}</h2>${on.id === 'bank_statements' ? grid(on.files, on.through) : rows(on.files)}</section>`;
  return `${title(all === 1 ? '1 file saved' : `${all} files saved`)}
    <div class="bkr-acts"><label class="bkr-btn go bkr-file">Add files<input type="file" multiple data-upload="Other" accept=".pdf,.csv,.xlsx,.txt,.png,.jpg,.jpeg"></label>${all ? B('manage', 'Sort or remove files', '') : ''}</div>
    ${all > 8 ? `<label class="bkr-one">Find a file<input type="search" data-find value="${E(query)}" placeholder="Lease, insurance, statement"></label>` : ''}
    ${q || !on ? '' : `<div class="bkr-acts rmv-shelves" role="group" aria-label="Show">${shelves.map((s) => `<button type="button" class="bkr-btn" data-k="shelf" data-a="${E(s.id)}" aria-pressed="${s === on}">${E(short[s.id] || s.title)} <small>${s.files.length}</small></button>`).join('')}</div>`}
    ${body}${q ? '' : made}`;
}
/* ---- The board: every store and every paper in one look. ---- */
const open = (j, asked) => j.stores.filter((s) => !(asked[s.id]?.[j.id] && !asked[s.id][j.id].due));
/** Each job said the way a person would say it. */
const DO = { funding_plan: 'Write what you are asking for', current_financials: 'Get the newest profit and loss, and balance sheet', business_returns: 'Get the tax returns', bank_statements: 'Add the missing bank statements', debt: 'Finish the loan list', labor: 'Bring payroll up to date', entity: 'Get the company papers', franchise: 'Get the signed franchise agreements', lease: 'Settle the leases', insurance: 'Get current insurance' }, LOOK = { current_financials: 'Check the financial packets', entity: 'Check the company papers', franchise: 'Check the franchise agreements', lease: 'Check the leases', insurance: 'Check the insurance' };
const doing = (j) => (j.confirm && LOOK[j.id]) || DO[j.id] || j.title;
function jobText(j, list) { const same = list.every((s) => s.item.detail === list[0].item.detail), who = list.length > 3 ? stores(list.length) : names(list.map((s) => s.name)), last = list.filter((s) => s.last).length;return `${who}. ${same ? list[0].item.detail : j.confirm ? 'Saved, but nobody has opened them yet.' : 'Each store needs something a little different.'}${last ? ` This is the last paper at ${last === list.length && last > 1 ? 'each of them' : stores(last)}.` : ''}`; }
function board({ b, asked = {}, market = null, markets = [] }) {
  const jobs = b.jobs.map((j) => ({ j, list: open(j, asked) })).filter((x) => x.list.length), top = jobs[0], cols = b.rows[0]?.items || [], waiting = b.rows.reduce((n, r) => n + r.items.filter((i) => asked[r.id]?.[i.id] && !asked[r.id][i.id].due && !['ready', 'skip'].includes(i.state)).length, 0);
  const cell = (r, i) => { const a = asked[r.id]?.[i.id], s = stateOf(i, a);return `<td data-label="${E(short[i.id])}"><button type="button" class="rmv-cell ${s}" data-k="cell" data-a="${E(r.id + ':' + i.id)}" data-state="${s}" aria-label="${E(`${r.name}, ${i.title}: ${wordOf(i, a)}. ${i.detail}`)}">${markOf(i, s)}</button></td>`; };
  return `${title(b.full === b.rows.length ? `All ${stores(b.rows.length)} are ready for a lender` : b.full ? `${b.full} of ${stores(b.rows.length)} are ready for a lender` : `${b.ready} of ${b.total} papers are ready across ${stores(b.rows.length)}`)}
    ${b.failed.length ? `<p class="bkr-state old"><b>Not counted:</b> ${E(names(b.failed.map((f) => f.name)))}. ${b.failed.length === 1 ? 'Its records' : 'Their records'} didn’t open. <button type="button" class="bkr-btn plain" data-k="retry">Try again</button></p>` : ''}
    ${top ? card(doing(top.j), jobText(top.j, top.list), B('job', top.list.length > 1 ? `Do it for ${stores(top.list.length)}` : 'Do it now', 'go', top.j.key) + B('several', 'Package stores for a lender')) : card(waiting ? 'Waiting on answers' : 'Package them for a lender', waiting ? `${waiting} ${waiting === 1 ? 'paper has' : 'papers have'} been asked for. Each comes back here on its day.` : 'Every store’s papers are here and current.', B('several', 'Package stores for a lender', waiting ? '' : 'go'))}
    ${markets.length > 1 ? `<div class="bkr-acts" role="group" aria-label="Stores to show">${markets.map((m) => `<button type="button" class="bkr-btn" data-k="place" data-a="${E(m.id)}" aria-pressed="${(market || 'all') === m.id}">${E(m.label)}</button>`).join('')}</div>` : ''}
    <table class="rmv-board"><caption>Press any square to open that paper.</caption><thead><tr><th scope="col">Store</th>${cols.map((i) => `<th scope="col">${E(short[i.id])}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr><th scope="row"><button type="button" data-k="cell" data-a="${E(r.id)}"><b>${E(r.name)}</b><small>${r.ready === r.total ? 'Ready' : `${r.ready} of ${r.total}`}</small></button></th>${r.items.map((i) => cell(r, i)).join('')}</tr>`).join('')}</tbody></table>
    <div class="rmv-two">${jobs.length > 1 ? `<section><h2>After that</h2><ul class="rmv-jobs">${jobs.slice(1).map(({ j, list }) => `<li><button type="button" data-k="job" data-a="${E(j.key)}"><span><b>${E(doing(j))}</b><small>${E(names(list.map((s) => s.name)))}</small></span><em>${stores(list.length)}</em></button></li>`).join('')}</ul></section>` : ''}
    <section><h2>Goes out of date next</h2>${b.soon.length ? `<ul class="rmv-dates">${when(b.soon).map((g) => `<li><time datetime="${E(g.date)}">${E(Bank.day(g.date).replace(/, \d{4}$/, ''))}</time><span><b>${E(g.title)}</b><small>${E(g.stores.length > 3 ? stores(g.stores.length) : names(g.stores))}</small></span></li>`).join('')}</ul>` : '<p class="bkr-quiet">Nothing that is ready runs out in the next 90 days.</p>'}</section></div>
    <p class="bkr-quiet">Ready means saved, current and opened by you. Looking here shares nothing.</p>`;
}
const when = (soon) => { const by = new Map();for (const s of soon) { const k = s.date + s.id;if (!by.has(k)) by.set(k, { date: s.date, title: s.title, stores: [] });by.get(k).stores.push(s.store); }return [...by.values()].slice(0, 8); };
/** One job across its stores: one message covers them all, and each store still opens on its own. */
function job({ j, list, ask, text, asked = {} }) {
  const sent = j.stores.filter((s) => asked[s.id]?.[j.id] && !asked[s.id][j.id].due), rows = (l) => `<ul class="bkr-list">${l.map((s) => `<li><button type="button" data-k="cell" data-a="${E(s.id + ':' + j.id)}"><span><b>${E(s.name)}</b><small>${E(s.item.detail)}</small></span><em class="${s.item.state}">${E(wordOf(s.item, asked[s.id]?.[j.id]))}</em></button></li>`).join('')}</ul>`;
  return `${B('tab', 'Back to all stores', 'plain', 'board')}${title(doing(j))}<p>${E(j.id === 'bank_statements' ? 'Download them from your bank’s website, then add them to each store. You can pick several files at once.' : list.length ? `${stores(list.length)} still ${list.length === 1 ? 'needs' : 'need'} this.` : 'Everyone has been asked.')}</p>${ask && list.length ? letter(ask, { text, key: 'job:' + j.key, lead: true }) : ''}
    ${list.length ? `<section><h2>${ask ? 'Have one already? Open the store and add it' : 'Open each store'}</h2>${rows(list)}</section>` : ''}${sent.length ? `<section><h2>Waiting on an answer</h2>${rows(sent)}</section>` : ''}`;
}
root.FranRoomViews = { room, item, files, board, job, letter, mailto, SHORT: short };
if (typeof module !== 'undefined') module.exports = root.FranRoomViews;
})(globalThis);
