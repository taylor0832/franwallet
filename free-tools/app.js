// Makes one free-tool page interactive. What people type is kept in this browser and is never sent anywhere.
import { find, merged, form, work, result, plain, urlOf } from './view.js';
import { TOOLS } from './tools.js';
import { SKILLS, LISTS, skillFile, listFile } from './library.js';
const $ = s => document.querySelector(s), root = $('[data-tool]'), KEY = 'franwallet-toolkit-1';
let store = {};
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === 'object' && !Array.isArray(s)) store = s; } catch { }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { } };
const live = document.createElement('div'); live.id = 'ft-live'; live.setAttribute('role', 'status'); document.body.append(live);
const say = t => { live.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => live.textContent = '', 2600); };
const copy = async (text, done) => { try { await navigator.clipboard.writeText(text); say(done); } catch { say('Copy was blocked. Select the text and copy it.'); } };
// Always the clean public address: no numbers, and no referral code picked up on the way here.
async function share(title, path) {
  const url = 'https://franwallet.com' + path;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(url, 'Link copied');
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do=share-side]'); if (!b) return;
  copy(b.dataset.text, 'Message copied');
});
const item = root && find(root.dataset.tool);

if (TOOLS.includes(item)) {
  let now;
  const draw = () => {
    const raw = merged(item, store[item.id]); now = work(item, raw);
    document.querySelectorAll('.ft-f').forEach(d => { const e = now.bad[d.dataset.k] || ''; d.classList.toggle('bad', !!e); d.querySelector('.ft-err').textContent = e; d.querySelectorAll('input,textarea').forEach(i => i.setAttribute('aria-invalid', !!e)); });
    $('#res').classList.toggle('warn', !!now.r.bad); $('#res').innerHTML = result(item, now); $('#peek b').textContent = now.r.value;
  };
  const fill = () => { $('#form').innerHTML = form(item, merged(item, store[item.id])); draw(); };
  fill();
  $('#form').addEventListener('submit', e => e.preventDefault());
  $('#form').addEventListener('input', e => {
    const s = store[item.id] = merged(item, store[item.id]), [, k, i, j] = (e.target.type === 'radio' ? e.target.name : e.target.id).split('-');
    if (j !== undefined) s[k][i][j] = e.target.value; else if (i !== undefined) s[k][i] = e.target.value; else s[k] = e.target.value;
    keep(); draw();
  });
  $('#res').addEventListener('click', e => {
    const d = e.target.closest('[data-do]')?.dataset.do;
    if (d === 'copy') copy(plain(item, now.r), 'Result copied');
    if (d === 'letter') copy(now.r.letter, 'Note copied');
    if (d === 'share') share(item.name, urlOf(item.id));
    if (d === 'reset') { delete store[item.id]; keep(); fill(); say('Example numbers are back'); }
  });
  const peek = $('#peek');
  peek.addEventListener('click', e => { e.preventDefault(); $('#res').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); });
  // The bar is for when the result is still further down the page. It goes as soon as the result reaches it.
  new IntersectionObserver(([x]) => { peek.hidden = x.isIntersecting || x.boundingClientRect.top < 0; }, { rootMargin: '0px 0px -60px 0px' }).observe($('#res'));
}

if (SKILLS.includes(item)) root.addEventListener('click', e => {
  const d = e.target.closest('[data-do]')?.dataset.do;
  if (d === 'skill') copy(skillFile(item), 'Skill copied');
  if (d === 'share') share(item.name, urlOf(item.id));
});

if (LISTS.includes(item)) {
  const total = item.groups.reduce((a, g) => a + g[1].length, 0), boxes = [...root.querySelectorAll('.ft-tick input')];
  const name = i => i.nextElementSibling.textContent;
  let done = new Set(Array.isArray(store[item.id]) ? store[item.id] : []);
  const draw = () => { boxes.forEach(i => i.checked = done.has(name(i))); const n = boxes.filter(i => i.checked).length; $('#count').textContent = `${n} of ${total} done`; $('.ft-prog u').style.width = n / total * 100 + '%'; };
  draw();
  root.addEventListener('change', e => { e.target.checked ? done.add(name(e.target)) : done.delete(name(e.target)); store[item.id] = [...done]; keep(); draw(); });
  root.addEventListener('click', e => {
    const d = e.target.closest('[data-do]')?.dataset.do;
    if (d === 'list') copy(listFile(item).replace(/- \[ \] (.+)/g, (m, x) => done.has(x) ? '- [x] ' + x : m), 'Checklist copied');
    if (d === 'clear') { done = new Set(); delete store[item.id]; keep(); draw(); say('Ticks cleared'); }
    if (d === 'share') share(item.name, urlOf(item.id));
  });
}
