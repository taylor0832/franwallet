// Turns a tool, its numbers and its result into HTML. No page access here: the site build and the browser both use it.
import { usd, parseDay } from './calc.js';
import { TOOLS, FN } from './tools.js';
import { SKILLS, LISTS } from './library.js';
export const all = [...TOOLS, ...SKILLS, ...LISTS], find = id => all.find(x => x.id === id);
export const SIDE = { zee: 'franchisees', zor: 'franchisors' };
export const urlOf = id => `/free-tools/${id}/`;
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const flat = t => t.fields.flatMap(g => g.slice(1));
export const starting = t => Object.fromEntries(flat(t).map(x => [x.key, JSON.parse(JSON.stringify(x.def))]));
/** Saved numbers over the example. Anything saved in a shape the tool no longer uses is ignored. */
export function merged(t, saved) {
  const shape = v => Array.isArray(v) ? v.map(shape) : v !== null && typeof v === 'object' ? 'no' : 0, out = starting(t);
  if (saved && typeof saved === 'object') for (const x of flat(t)) {
    const v = saved[x.key];
    if (v === undefined || v === null || JSON.stringify(shape(v)) !== JSON.stringify(shape(out[x.key]))) continue;
    if (x.type === 'pick' && !x.options.some(o => o[0] === v)) continue;
    out[x.key] = v;
  }
  return out;
}
/** Date examples move with today, so those pages are filled in by the browser, not by the build. */
export const usesToday = t => flat(t).some(x => x.type === 'date');

export const rows = list => `<ul class="ft-rows">${list.map(x => `<li><a href="${urlOf(x.id)}"><b>${esc(x.name)}</b><span>${esc(x.does)}</span></a></li>`).join('')}</ul>`;

const show = (x, v) => x.type === 'money' && typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v);
const box = (x, id, v, label) => `<span class="ft-in">${x.type === 'money' ? '<i>$</i>' : ''}<input id="${id}" inputmode="${x.neg ? 'text' : 'decimal'}" autocomplete="off" value="${esc(show(x, v))}"${label ? ` aria-label="${esc(label)}"` : ''} aria-describedby="e-${x.key}">${x.type === 'pct' ? '<i>%</i>' : ''}</span>`;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function field(x, v) {
  const id = 'f-' + x.key, err = `<div class="ft-err" id="e-${x.key}"></div>`, wrap = (cls, inner) => `<div class="ft-f ${cls}" data-k="${x.key}">${inner}${err}</div>`;
  if (x.type === 'week') return wrap('full', `<span>${esc(x.label)}</span><div class="ft-week">${DAYS.map((d, i) => `<label for="${id}-${i}">${d}${box({ ...x, type: 'money' }, `${id}-${i}`, v[i])}</label>`).join('')}</div>`);
  if (x.type === 'grid') return wrap('full', `<span>${esc(x.label)}</span><table class="ft-grid"><thead><tr><td></td>${x.cols.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${x.rowNames.map((r, i) => `<tr><th scope="row">${r}</th>${x.cols.map((c, j) => `<td>${box({ key: x.key }, `${id}-${i}-${j}`, v[i][j], `${r}, ${c}`)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  if (x.type === 'pick') return wrap('full', `<div role="radiogroup" aria-label="${esc(x.label)}"><span>${esc(x.label)}</span><div class="ft-pick">${x.options.map(([k, l]) => `<label><input type="radio" name="${id}" value="${k}"${k === v ? ' checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></div>`);
  const label = `<label for="${id}">${esc(x.label)}</label>`;
  if (x.type === 'list') return wrap('full', `${label}<span class="ft-in"><textarea id="${id}" rows="${x.rows}" spellcheck="false" aria-describedby="e-${x.key}">${esc(v)}</textarea></span>`);
  if (x.type === 'date') return wrap('date', `${label}<span class="ft-in"><input type="date" id="${id}" value="${esc(v)}" aria-describedby="e-${x.key}"></span>`);
  return wrap('', label + box(x, id, v));
}
export const form = (t, raw) => t.fields.map(([h, ...xs]) => `<fieldset><legend>${esc(h)}</legend>${xs.map(x => field(x, raw[x.key])).join('')}</fieldset>`).join('');

function number(raw, x) {
  const s = String(raw).replace(/[$,%\s]/g, '');
  if (s === '') return x.min ? { e: `Use ${x.min} or more.` } : { v: 0 };
  const n = Number(s);
  if (!isFinite(n)) return { e: 'Use a number here, like 1200.' };
  const lo = x.neg ? -1e12 : x.min ?? 0, hi = x.max ?? (x.type === 'pct' ? 100 : 1e12);
  if (n < lo) return { e: lo === 0 ? 'Use zero or more.' : `Use ${lo} or more.` };
  if (n > hi) return { e: `Use ${hi.toLocaleString('en-US')} or less.` };
  return { v: n };
}
export function read(t, raw) {
  const v = {}, bad = {};
  flat(t).forEach(x => {
    const r = raw[x.key]; let e;
    const one = y => { const o = number(y, x); if (o.e) e = o.e; return o.v; };
    if (x.type === 'week') v[x.key] = r.map(one);
    else if (x.type === 'grid') v[x.key] = r.map(a => a.map(y => { const n = one(y); if (n % 1) e = 'Use whole locations.'; return n; }));
    else if (x.type === 'date') { v[x.key] = r; if (r ? !parseDay(r) : x.need) e = 'Choose a date.'; }
    else if (x.type === 'list' || x.type === 'pick') v[x.key] = r;
    else v[x.key] = one(r);
    if (e) bad[x.key] = e;
  });
  return { v, bad };
}
export function work(t, raw) {
  const { v, bad } = read(t, raw), broken = Object.keys(bad);
  return { v, bad, r: broken.length ? { value: 'One fix needed', say: `Check “${flat(t).find(x => x.key === broken[0]).label}.”`, bad: true, rows: [], broken: true } : FN(t)(v) };
}

const bars = r => { const top = Math.max(...r.bars.map(b => b[1]), 1e-9); return `<div>${r.barsLabel ? `<p class="ft-cap">${esc(r.barsLabel)}</p>` : ''}<div class="ft-bars">${r.bars.map(b => `<span>${esc(b[0])}</span><u style="width:${(Math.max(0, b[1]) / top * 100).toFixed(1)}%"></u><em>${esc(b[2])}</em>`).join('')}</div></div>`; };
function cols(r, line) {
  const hi = Math.max(0, line || 0, ...r.cols.map(c => c[1])), lo = Math.min(0, ...r.cols.map(c => c[1])), span = hi - lo || 1, y = n => ((n - lo) / span * 100).toFixed(1);
  const few = r.cols.length < 7, low = r.cols.some(c => c[2]);
  return `<figure><figcaption class="ft-cap">${esc(r.colsLabel)}</figcaption><div class="ft-cols" role="img" aria-label="${esc(r.cols.map(c => c[0] + ' ' + usd(c[1])).join(', '))}">${r.cols.map(c => `<div title="${esc(c[0] + ': ' + usd(c[1]))}"><u class="${c[2] ? 'lo' : ''}" style="bottom:${y(Math.min(0, c[1]))}%;height:${Math.max(.8, Math.abs(c[1]) / span * 100).toFixed(1)}%"></u></div>`).join('')}${line ? `<hr style="bottom:${y(line)}%">` : ''}</div>
<div class="ft-ticks">${(few ? r.cols : [r.cols[0], r.cols[6], r.cols[12]]).map(c => `<span>${esc(c[0])}</span>`).join('')}</div>${line ? `<p class="ft-key">The dashed line is your ${usd(line)} cushion.${low ? ' Orange weeks drop below it.' : ''}</p>` : ''}</figure>`;
}
const table = t => `<table class="ft-tbl${t.stack ? ' stack' : ''}"><thead><tr>${t.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.body.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(t.head[i])}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
export function result(t, { v, r }) {
  return `<div class="ft-ans"><strong>${esc(r.value)}</strong><p>${esc(r.say)}</p>${r.broken ? '' : `<div class="ft-acts"><button class="go" type="button" data-do="copy">Copy result</button>${r.letter ? '<button type="button" data-do="letter">Copy note</button>' : ''}<button type="button" data-do="share">Share this tool</button></div><p class="ft-safe">Sharing sends the link only, never your numbers.</p>`}</div><div class="ft-det">${r.cols ? cols(r, v.cushion) : ''}${r.bars ? bars(r) : ''}${r.table ? table(r.table) : ''}${r.rows.length ? `<dl>${r.rows.map(x => `<div><dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd></div>`).join('')}</dl>` : ''}${r.note ? `<p>${esc(r.note)}</p>` : ''}${r.letter ? `<div><p class="ft-cap">A note you can send your franchisor</p><p class="ft-letter">${esc(r.letter)}</p></div>` : ''}<div class="ft-acts"><button type="button" data-do="reset">Reset to example</button></div></div>`;
}
export const plain = (t, r) => [`${t.name}: ${r.value}`, r.say, '', ...(r.table ? [r.table.head.join('\t'), ...r.table.body.map(b => b.join('\t')), ''] : []), ...(r.bars || []).map(b => `${b[0]}: ${b[2]}`), ...(r.cols && !r.table ? r.cols.map(c => `${c[0]}: ${usd(c[1])}`) : []), ...(r.rows || []).map(x => `${x[0]}: ${x[1]}`), '', `Worked out at https://franwallet.com${urlOf(t.id)}`].join('\n').replace(/\n{3,}/g, '\n\n') + '\n';

export const md = s => { let out = '', open = false; const line = l => esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); s.split('\n').forEach(l => { const li = l.startsWith('- '); if (!li && open) { out += '</ul>'; open = false; } if (li) { if (!open) { out += '<ul>'; open = true; } out += `<li>${line(l.slice(2))}</li>`; } else if (l.startsWith('## ')) out += `<h3>${line(l.slice(3))}</h3>`; else if (l.trim()) out += `<p>${line(l)}</p>`; }); return out + (open ? '</ul>' : ''); };
