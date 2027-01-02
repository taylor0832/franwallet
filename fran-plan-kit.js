/* What the Plan page and the public /plan page share: the sunrise that grows with every answer, the picture made from it, and the drafted post.
   The picture says that a year is planned and how many questions were answered. It never holds sales, store names or which stores stay open.
   Nothing here posts anything or calls the network. Only the person presses share, in their own app. */
(() => { 'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LINK = 'https://franwallet.com/plan', STOPS = [[255, 236, 179], [255, 186, 108], [250, 126, 104], [214, 82, 134], [136, 74, 178], [82, 66, 170]];
/** The color of one band: morning yellow in the middle, out to the last of the night. */
function shade(i, n) { const t = n < 2 ? 0 : i / (n - 1) * (STOPS.length - 1), a = Math.min(STOPS.length - 2, Math.floor(t)), f = t - a;return `rgb(${STOPS[a].map((c, k) => Math.round(c + (STOPS[a + 1][k] - c) * f)).join(',')})`; }
const reach = (i, n, r) => r * (.26 + .74 * (n < 2 ? 1 : i / (n - 1)));
/** One band for each question. An answered one is lit. `fresh` is the one that was just answered. */
function sunrise(done, n, fresh = -1) {
  const r = 292, bands = [];for (let i = n - 1;i >= 0;i--) { const k = reach(i, n, r).toFixed(1), on = i < done;bands.push(`<path d="M${300 - k} 300A${k} ${k} 0 0 1 ${300 + Number(k)} 300Z" ${on ? `fill="${shade(i, n)}"` : 'fill="#fff" fill-opacity=".28" stroke="#8a7fc0" stroke-opacity=".34" stroke-width="1.5"'}${i === fresh ? ' class="fpk-new"' : ''}/>`); }
  return `<svg class="fpk-sun" viewBox="0 0 600 302" aria-hidden="true" focusable="false">${bands.join('')}</svg>`;
}
const counted = (done, n) => done >= n ? `${n} hard question${n === 1 ? '' : 's'}. ${n === 1 ? 'Answered.' : `${n} answers.`}` : `${done} of ${n} hard questions answered.`;
/** Words on the picture, broken into lines that fit. A word longer than the line is cut. */
function wrap(g, text, width, most) { const out = [];let line = '';for (let w of String(text).trim().split(/\s+/)) { while (g.measureText(w).width > width) w = w.slice(0, -2) + '…';const next = line ? line + ' ' + w : w;if (g.measureText(next).width <= width) line = next;else { out.push(line);line = w; } }if (line) out.push(line);if (out.length > most) { out.length = most;while (g.measureText(out[most - 1] + '…').width > width) out[most - 1] = out[most - 1].slice(0, -1);out[most - 1] += '…'; }return out; }
const FACE = '"DM Sans",system-ui,sans-serif';
/** Draws the picture, 1080 by 1350, the tall size most feeds show whole. */
function draw(canvas, { year, done, n, promise = '', stores = 0 }) {
  const W = canvas.width = 1080, H = canvas.height = 1350, g = canvas.getContext('2d'), ground = 1092, top = g.createLinearGradient(0, 0, 0, ground);top.addColorStop(0, '#1b1747');top.addColorStop(.45, '#3b2b85');top.addColorStop(1, '#7a4bb0');g.fillStyle = top;g.fillRect(0, 0, W, H);
  for (let i = n - 1;i >= 0;i--) { if (i >= done) continue;g.fillStyle = shade(i, n);g.beginPath();g.arc(W / 2, ground, reach(i, n, 596), Math.PI, 0);g.fill(); }
  const low = g.createLinearGradient(0, ground, 0, H);low.addColorStop(0, '#1b1747');low.addColorStop(1, '#2b2163');g.fillStyle = low;g.fillRect(0, ground, W, H - ground);
  g.textBaseline = 'alphabetic';g.fillStyle = '#fff';g.font = `700 158px ${FACE}`;if ('letterSpacing' in g) g.letterSpacing = '-7px';g.fillText(`${year},`, 72, 206);g.fillText('planned.', 72, 350);if ('letterSpacing' in g) g.letterSpacing = '0px';
  if (promise.trim()) { g.font = `500 52px ${FACE}`;g.fillStyle = '#efeafc';wrap(g, promise, 920, 2).forEach((t, i) => g.fillText(t, 76, 436 + i * 64));g.fillStyle = '#fff'; }
  g.font = `600 50px ${FACE}`;g.fillText(counted(done, n), 72, 1188);g.font = `500 36px ${FACE}`;g.fillStyle = '#d9d2f5';g.fillText(`${stores ? `${stores} store${stores === 1 ? '' : 's'}. ` : ''}What’s your hardest one?`, 72, 1242);g.font = `600 32px ${FACE}`;g.fillStyle = '#fff';g.fillText('franwallet.com/plan', 72, 1306);
  g.fillStyle = '#ffd596';g.beginPath();g.arc(984, 1306, 20, Math.PI, 0);g.fill();g.fillRect(954, 1306, 60, 4);return canvas;
}
/** Three drafts to start from. Each one says only what is true of this plan, and asks the reader something. */
function drafts({ year, done, n, owned, promise = '', stores = 0 }) {
  const all = done >= n, q = all ? `${n} hard questions` : `${done} hard questions`, mine = stores ? `my ${stores} store${stores === 1 ? '' : 's'}` : 'my stores', each = owned ? ' Every answer has a name and a date next to it.' : '', p = promise.trim() ? `\n\nMy promise for the year: ${promise.trim()}` : '';
  return [
    `I just finished planning ${year} for ${mine}.\n\n${q[0].toUpperCase() + q.slice(1)}, one at a time, including the ones that are easy to push to next month.${each}${p}\n\nIf you run a franchise: which question are you putting off?\n\nHere’s the short version I’d start with: ${LINK}`,
    `${year}, planned.\n\nNo 40-tab spreadsheet. ${q[0].toUpperCase() + q.slice(1)}, and an honest answer to each.${each}${p}\n\nYour turn: ${LINK}`,
    `Franchise owners, a challenge for this week: answer one hard question about ${year} before Friday.\n\nI just got through ${done} of them.${each}${p}\n\nStart here, then tell me which one was hardest: ${LINK}`,
  ];
}
/** The moment after: the picture, the words, and four ways to take them with you. */
function shareHtml(x, ui, more = '') {
  return `<div class="fpk-share"><div class="fpk-card"><canvas width="1080" height="1350" role="img" aria-label="${E(`A sunrise with the words: ${x.year}, planned. ${counted(x.done, x.n)}${x.promise ? ' ' + x.promise : ''}`)}"></canvas></div>
  <div class="fpk-say"><h1 tabindex="-1">You planned ${x.year}.</h1><p class="fyp-lede">The hard part is done. Know an owner who keeps putting it off? Show them it can be finished.</p>
  <label class="fyp-field"><span>Your promise for the year, if you want it on the picture</span><input name="promise" maxlength="90" autocomplete="off" value="${E(x.promise || '')}" placeholder="Look at every store, every month."></label>${more}
  <label class="fyp-field"><span>Your post. Change anything.</span><textarea name="post" rows="9">${E(ui.post)}</textarea></label>
  <div class="fyp-acts"><button type="button" class="fyp-go" data-c="kit-share">Share it</button><button type="button" class="fyp-alt" data-c="kit-another">Try different words</button></div>
  <div class="fpk-ways"><button type="button" class="fyp-link" data-c="kit-save">Save the picture</button><button type="button" class="fyp-link" data-c="kit-copy">Copy the post</button><button type="button" class="fyp-link" data-c="kit-linkedin">Open LinkedIn</button></div>
  <p class="fpk-told" role="status">${E(ui.told || '')}</p>
  <p class="fyp-soft fpk-safe">The picture never shows your sales, your store names or which stores you keep. Nothing is posted until you post it.</p></div></div>`;
}
/** Runs the share screen inside `host`. `facts` gives the card's contents; `ui` keeps what the person typed. */
function sharing(host, ui, facts) {
  let turn = 0;const post = () => drafts(facts())[turn % 3], canvas = () => host.querySelector('.fpk-card canvas'), tell = (t) => { ui.told = t;const el = host.querySelector('.fpk-told');if (el) el.textContent = t; };
  const paint = async () => { const c = canvas();if (!c?.getContext) return;draw(c, facts());try { await Promise.all(['700 158px', '600 50px', '500 40px'].map((f) => document.fonts.load(`${f} ${FACE}`)));if (c.isConnected) draw(c, facts()); } catch { /* the picture is already drawn in the computer's own typeface */ } };
  const file = () => new Promise((ok, no) => canvas().toBlob((b) => b ? ok(new File([b], `${facts().year}-planned.png`, { type: 'image/png' })) : no(Error('no picture')), 'image/png')), words = () => host.querySelector('[name=post]')?.value ?? ui.post;
  const save = async () => { const f = await file(), a = document.createElement('a');a.href = URL.createObjectURL(f);a.download = f.name;a.click();setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const copy = async () => { try { await navigator.clipboard.writeText(words());return true; } catch { const t = host.querySelector('[name=post]');t?.focus();t?.select();return false; } };
  const ACT = {
    'kit-another': () => { turn++;ui.post = ui.written = post();const t = host.querySelector('[name=post]');if (t) t.value = ui.post;tell(''); },
    'kit-save': async () => { await save();tell('The picture is in your downloads.'); },
    'kit-copy': async () => tell(await copy() ? 'Copied. Paste it wherever you like.' : 'Your browser wouldn’t copy it. The words are selected, so copy them by hand.'),
    'kit-linkedin': async () => { window.open('https://www.linkedin.com/feed/?shareActive=true', '_blank', 'noopener');const ok = await copy();await save();tell(ok ? 'LinkedIn is open. Your post is copied and the picture is in your downloads. Paste, attach, and post when you’re ready.' : 'LinkedIn is open and the picture is in your downloads. Copy the words from the box above.'); },
    'kit-share': async () => { const f = await file(), d = { text: words(), files: [f] };if (navigator.canShare?.(d)) { try { await navigator.share(d);tell('Nice. Come back when January closes.'.replace('January', facts().next || 'the month')); } catch (e) { if (e?.name !== 'AbortError') throw e; }return; }const ok = await copy();await save();tell(ok ? 'Ready to go: your post is copied and the picture is in your downloads. Paste both wherever you post.' : 'The picture is in your downloads. Copy the words from the box above.'); },
  };
  return { start: () => { turn = 0;ui.post = ui.written = post();ui.told = ''; }, paint, act: async (c) => { if (!ACT[c]) return false;try { await ACT[c](); } catch { tell('That didn’t work in this browser. Press Save the picture, and copy the words by hand.'); }return true; },
    /** A changed promise redraws the picture, and the draft too while nobody has edited it. */
    typed: (name, value) => { if (name === 'post') { ui.post = value;return; }const own = ui.post !== ui.written;paint();if (!own) { ui.post = ui.written = post();const t = host.querySelector('[name=post]');if (t) t.value = ui.post; } } };
}
window.FranPlanKit = { sunrise, shade, counted, draw, drafts, shareHtml, sharing, LINK };
})();
