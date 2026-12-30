/* No dropdowns and nothing folded away in the wallet.
   Every menu of choices becomes buttons in plain sight, every list of months or weeks gets "earlier" and "later",
   and every folding section stays open under its own heading.
   The page's own control stays underneath, hidden, and still holds the value, so saving works exactly as before. */
(() => {
'use strict';
const TIME = /\b(19|20)\d{2}\b|^(week|today|yesterday|this|last)\b/i, scope = '#view-wallet, dialog, [role=dialog]';
const text = (o) => (o.label || o.textContent || '').trim();
const kind = (list) => list.length > 4 && list.filter((o) => TIME.test(text(o))).length >= list.length - 1 ? 'steps' : list.length > 16 ? 'find' : 'chips';
const stamp = (o) => { const t = text(o).match(/^[^–(·]*/)[0], q = t.match(/Q([1-4])\D*(\d{4})/i);return q ? Date.UTC(+q[2], q[1] * 3 - 1, 1) : Date.parse(t) || Date.parse(o.value + '-01') || NaN; };
/** True when the first choice is the newest one. */
const newestFirst = (list) => { const a = list[0], z = list.at(-1), d = stamp(a) - stamp(z);if (d) return d > 0;const n = Number(a.value) - Number(z.value);return Number.isNaN(n) ? true : n >= 0; };

function open(select) {
  if (select.dataset.open || select.multiple || !select.closest(scope)) return;
  select.dataset.open = '1';select.classList.add('fo-source');select.tabIndex = -1;select.setAttribute('aria-hidden', 'true');
  const box = document.createElement('div');box.className = 'fo';box.setAttribute('role', 'group');
  const label = select.getAttribute('aria-label') || [...(select.labels || [])].map((l) => [...l.childNodes].filter((n) => n !== select && !n.contains?.(select)).map((n) => n.textContent).join(' ').trim()).join(' ');
  if (label) box.setAttribute('aria-label', label);
  select.after(box);select.closest('label')?.classList.add('fo-label');
  let word = '';
  const pick = (o) => { if (!o || o.disabled || select.disabled || o.value === select.value && o.selected) return;select.value = o.value;for (const e of ['input', 'change']) select.dispatchEvent(new Event(e, { bubbles: true })); };
  const button = (name, o, on) => { const b = document.createElement('button');b.type = 'button';b.className = 'fo-b';b.textContent = name;b.disabled = select.disabled || !o || o.disabled;if (on !== undefined) b.setAttribute('aria-pressed', String(on));b.onclick = (e) => { e.preventDefault();e.stopPropagation();const i = [...box.querySelectorAll('button')].indexOf(b);pick(o);box.querySelectorAll('button')[i]?.focus({ preventScroll: true }); };return b; };
  const paint = () => {
    box.hidden = select.hidden || select.classList.contains('hidden') || select.style.display === 'none';
    const list = [...select.options].filter((o) => !o.hidden && !(o.value === '' && (select.required || /^(choose|select|pick|open)\b/i.test(text(o))))), how = kind(list), now = select.selectedOptions[0];box.dataset.kind = how;
    if (!list.length) { const none = document.createElement('span');none.className = 'fo-now';none.textContent = text(select.options[0] || { textContent: 'None yet' });box.replaceChildren(none);return; }
    if (how === 'steps') {
      const i = list.indexOf(now), step = newestFirst(list) ? 1 : -1, out = document.createElement('span');out.className = 'fo-now';out.setAttribute('aria-live', 'polite');out.textContent = i < 0 ? 'Choose a period' : text(now);
      const back = button('‹', i < 0 ? list[step > 0 ? 0 : list.length - 1] : list[i + step]), on = button('›', i < 0 ? null : list[i - step]);back.setAttribute('aria-label', 'Earlier');on.setAttribute('aria-label', 'Later');box.replaceChildren(back, out, on);return;
    }
    const shown = how === 'find' && word ? list.filter((o) => text(o).toLowerCase().includes(word.toLowerCase())) : list, all = document.createElement('div');all.className = 'fo-all';all.append(...shown.map((o) => button(text(o), o, o === now)));
    if (!shown.length) all.textContent = 'Nothing matches.';
    let find = box.querySelector('input');if (how === 'find' && !find) { find = document.createElement('input');find.type = 'text';find.autocomplete = 'off';find.placeholder = 'Type to find';find.setAttribute('aria-label', 'Find ' + (label || 'a choice'));find.oninput = (e) => { e.stopPropagation();word = find.value;paint(); };find.onchange = (e) => e.stopPropagation(); }
    if (how === 'find' && find.parentNode === box) box.querySelector('.fo-all').replaceWith(all);else box.replaceChildren(...(how === 'find' ? [find] : []), all);
  };
  // The page sometimes sets the value itself. Show that too.
  for (const name of ['value', 'selectedIndex']) { const own = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, name);Object.defineProperty(select, name, { configurable: true, get() { return own.get.call(this); }, set(x) { own.set.call(this, x);paint(); } }); }
  select.addEventListener('change', paint);select.form?.addEventListener('reset', () => setTimeout(paint));
  new MutationObserver(paint).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'class', 'style', 'selected', 'label'] });
  select.addEventListener('focus', () => box.querySelector('[aria-pressed=true],button')?.focus());paint();
}

function unfold(details) {
  if (!details.closest(scope)) return;
  if (!details.open) details.open = true;
  const head = details.querySelector(':scope > summary');if (head && head.tabIndex !== -1) { head.tabIndex = -1;head.setAttribute('role', 'heading');head.setAttribute('aria-level', '3');if (/^show \d+ more/i.test(head.textContent.trim())) head.hidden = true; }
}
// A heading is not a button, except for anything pressable inside it.
document.addEventListener('click', (e) => { const head = e.target.closest?.('summary');if (head && head.closest(scope) && !e.target.closest('button,a,input,label')) e.preventDefault(); }, true);

const sweep = (root) => { if (root.nodeType !== 1) return;if (root.matches('select')) open(root);if (root.matches('details')) unfold(root);root.querySelectorAll('select').forEach(open);root.querySelectorAll('details').forEach(unfold); };
new MutationObserver((all) => { for (const m of all) if (m.type === 'attributes') { if (m.target.matches('details')) unfold(m.target); } else m.addedNodes.forEach(sweep); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
sweep(document.body);window.FranOpen = { kind, newestFirst };
})();
