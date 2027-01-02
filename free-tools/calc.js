// Arithmetic for every calculator. No page code here, so each one can be tested on its own.
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const pct = (n, d = 1) => (+n.toFixed(d)).toLocaleString('en-US') + '%';
const num = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d });
const DAY = 864e5;
const parseDay = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])) : null; };
const addDays = (d, n) => new Date(+d + n * DAY);
const iso = d => d.toISOString().slice(0, 10);
const day = (d, year = true) => d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
const today = () => { const t = new Date(); return new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())); };
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const loanPayment = (amount, rate, years) => { const n = years * 12, r = rate / 1200; return r ? amount * r / (1 - (1 + r) ** -n) : amount / n; };

const calc = {
  breakEven(v) {
    const fixed = v.rent + v.salaries + v.loan + v.other;
    const variable = v.cogs + v.labor + v.royalty + v.ad + v.card;
    const keep = 1 - variable / 100;
    if (keep <= 0) return { value: 'No break-even', say: `These costs take ${pct(variable)} of every sale, so nothing is left for rent and salaries. More sales would not fix this. Start with the largest percentage.`, bad: true, rows: [] };
    const be = fixed / keep, goal = (fixed + v.goal) / keep, days = v.days * 52 / 12, now = v.sales * keep - fixed;
    return {
      value: usd(be / days) + ' a day', raw: be,
      say: `You cover your costs at ${usd(be)} a month. At today’s ${usd(v.sales)}, the store ${now >= 0 ? 'clears' : 'falls short by'} ${usd(Math.abs(now))} a month.`,
      bad: now < 0,
      bars: [['Break-even', be, usd(be)], ['Sales now', v.sales, usd(v.sales)], ['To reach your goal', goal, usd(goal)]],
      rows: [['Costs that don’t move with sales', usd(fixed)], ['Kept from each $1 of sales', '$' + keep.toFixed(2)], [`Sales a day for ${usd(v.goal)} a month`, usd(goal / days)]],
    };
  },
  laborHours(v) {
    const sales = v.sales, total = sales.reduce((a, b) => a + b, 0), open = sales.filter(x => x > 0).length;
    const budget = total * v.target / 100 - v.salaried, rate = v.wage * (1 + v.load / 100);
    if (!total || !rate) return { value: 'Add sales and a wage', say: 'Hours come from the sales you expect and what an hour costs you.', bad: true, rows: [] };
    const hours = Math.max(0, budget / rate), least = v.min * open;
    let plan;
    if (least >= hours) plan = sales.map(s => s > 0 ? v.min : 0);
    else {
      const held = new Set();
      for (;;) {
        const left = hours - held.size * v.min, base = sales.reduce((a, s, i) => a + (held.has(i) ? 0 : s), 0);
        plan = sales.map((s, i) => s <= 0 ? 0 : held.has(i) ? v.min : left * s / base);
        const low = plan.findIndex((h, i) => sales[i] > 0 && !held.has(i) && h < v.min - 1e-9);
        if (low < 0) break;
        held.add(low);
      }
      plan = plan.map(h => Math.max(h > 0 ? v.min : 0, Math.floor((h + 1e-9) * 2) / 2));
    }
    const used = plan.reduce((a, b) => a + b, 0), cost = used * rate + v.salaried, short = least > hours;
    return {
      value: num(used, 1) + ' hours', raw: used, plan, bad: short,
      say: short ? `Your minimum cover needs ${num(least, 1)} hours, but ${pct(v.target)} of these sales pays for ${num(hours, 1)}. At minimum cover, labor runs ${pct(cost / total * 100)}.`
        : `Schedule up to ${num(used, 1)} hours this week and labor stays at ${pct(cost / total * 100)} of ${usd(total)}.`,
      bars: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => [d, plan[i], sales[i] > 0 ? num(plan[i], 1) + ' hrs' : 'Closed']),
      rows: [['Cost of one hour, with payroll taxes', '$' + rate.toFixed(2)], ['Labor cost for the week', usd(cost)], ['Sales needed for minimum cover', v.target ? usd((least * rate + v.salaried) / (v.target / 100)) : 'n/a']],
    };
  },
  royaltyCheck(v) {
    const bases = { gross: [v.gross, 'gross sales'], disc: [v.gross - v.discounts, 'sales after discounts'], net: [v.gross - v.discounts - v.refunds, 'sales after discounts and refunds'] };
    const [base, name] = bases[v.base];
    const due = [base * v.royalty / 100, base * v.ad / 100, v.fees], paid = [v.paidRoyalty, v.paidAd, v.paidFees];
    const diff = paid.reduce((a, b) => a + b, 0) - due.reduce((a, b) => a + b, 0), off = Math.abs(diff) >= 1;
    let why = '';
    if (Math.abs(paid[0] - due[0]) >= 1) {
      const hit = Object.keys(bases).find(k => k !== v.base && Math.abs(bases[k][0] * v.royalty / 100 - paid[0]) < 1);
      if (hit) why = ` The royalty matches ${pct(v.royalty, 2)} of ${bases[hit][1]}, so they may have used a different sales figure.`;
      else if (due[0] && Math.abs(paid[0] - 2 * due[0]) < 1) why = ' The royalty is exactly double, which can mean two drafts.';
      else if (base) why = ` The royalty paid works out to ${pct(paid[0] / base * 100, 2)} of ${name}.`;
    }
    const line = (n, i) => [n, usd(due[i]), usd(paid[i]), (paid[i] - due[i] > 0.5 ? '+' : '') + usd(paid[i] - due[i])];
    return {
      value: !off ? 'It matches' : usd(Math.abs(diff)) + (diff > 0 ? ' too much' : ' too little'), raw: diff, bad: off,
      say: (!off ? 'What was drafted matches your agreement’s rates and sales base.' : `You were drafted ${usd(paid.reduce((a, b) => a + b, 0))}. The rates you entered come to ${usd(due.reduce((a, b) => a + b, 0))}.`) + why,
      table: { head: ['Fee', 'Expected', 'Drafted', 'Difference'], body: [line('Royalty', 0), line('Ad fund', 1), line('Fixed fees', 2)] }, rows: [],
      letter: !off ? '' : `Hi,\n\nCould you help me check this period’s fee draft? Using ${name} of ${usd(base)}, I get ${usd(due[0])} for the royalty, ${usd(due[1])} for the ad fund and ${usd(due[2])} in fixed fees. The drafts were ${usd(paid[0])}, ${usd(paid[1])} and ${usd(paid[2])}, a total difference of ${usd(Math.abs(diff))}.\n\nCould you send me the sales figure and rates used?\n\nThank you`,
    };
  },
  cash13(v) {
    const start = parseDay(v.start), pay = parseDay(v.payDate), once = parseDay(v.onceDate);
    const daily = v.sales / 7 * (1 - v.cost / 100);
    let bal = v.opening, low = { bal: Infinity };
    const weeks = [];
    const due = (d, dom) => { const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); return d.getUTCDate() === Math.min(dom, last); };
    for (let i = 0; i < 91; i++) {
      const d = addDays(start, i), bills = [];
      if (i % 7 === 0) weeks.push({ from: d, low: Infinity });
      bal += daily;
      if (pay && d >= pay && Math.round((d - pay) / DAY) % +v.payEvery === 0) { bal -= v.payroll; bills.push('payroll'); }
      if (v.rent && due(d, v.rentDay)) { bal -= v.rent; bills.push('rent'); }
      if (v.loan && due(d, v.loanDay)) { bal -= v.loan; bills.push('the loan payment'); }
      if (v.other && due(d, v.otherDay)) { bal -= v.other; bills.push('other monthly bills'); }
      if (v.once && once && +once === +d) { bal -= v.once; bills.push('the one-time cost'); }
      const w = weeks[weeks.length - 1]; w.low = Math.min(w.low, bal); w.end = bal;
      if (bal < low.bal) low = { bal, d, bills };
    }
    const gap = v.cushion - low.bal;
    return {
      value: usd(low.bal) + ' at the lowest', raw: low.bal, end: bal, lowDay: iso(low.d), bad: gap > 0,
      say: `Your lowest point is ${day(low.d)}${low.bills.length ? ', the day of ' + low.bills.join(' and ') : ''}. ` + (gap > 0 ? `That is ${usd(gap)} under your ${usd(v.cushion)} cushion.` : `That stays above your ${usd(v.cushion)} cushion.`),
      cols: weeks.map(w => [w.from.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }), w.low, w.low < v.cushion]), colsLabel: 'Lowest balance in each week, by the date the week starts',
      rows: [['Balance after 13 weeks', usd(bal)], ['Change over 13 weeks', usd(bal - v.opening)]],
    };
  },
  payback(v) {
    const share = 1 - (v.cogs + v.labor + v.royalty + v.ad + v.other) / 100, fixed = (v.rent + v.tech) * 12;
    const at = s => s * share - fixed, p = at(v.sales);
    return {
      value: p > 0 ? num(v.invest / p, 1) + ' years' : 'No payback', raw: p, bad: p <= 0,
      say: p > 0 ? `At ${usd(v.sales)} a year the store keeps about ${usd(p)} before loan payments, your own pay and income tax.` : `At ${usd(v.sales)} a year the store loses about ${usd(-p)} before loan payments, your own pay and income tax.`,
      bars: [80, 90, 100, 110].map(k => [k === 100 ? 'Sales as entered' : k < 100 ? `${100 - k}% lower` : `${k - 100}% higher`, Math.max(0, at(v.sales * k / 100)), usd(at(v.sales * k / 100))]), barsLabel: 'Kept each year if sales come in',
      rows: [['Royalty, ad fund and tech fees a year', usd(v.sales * (v.royalty + v.ad) / 100 + v.tech * 12)], ['Sales needed to break even', share > 0 ? usd(fixed / share) + ' a year' : 'None at these costs'], ['Kept each year as a share of the investment', v.invest ? pct(p / v.invest * 100) : 'n/a']],
    };
  },
  loanCover(v) {
    const m = loanPayment(v.amount, v.rate, v.years), year = m * 12 + v.debt * 12, free = v.cash - v.pay, r = year ? free / year : Infinity;
    const m2 = loanPayment(v.amount, v.rate + 2, v.years), r2 = free / (m2 * 12 + v.debt * 12);
    const room = Math.max(0, (free / v.target / 12 - v.debt)) / loanPayment(1, v.rate, v.years), ok = r >= v.target;
    return {
      value: r.toFixed(2) + ' times', raw: r, payment: m, room, bad: !ok,
      say: `The payment is ${usd(m)} a month. After your own pay, the store has $${r.toFixed(2)} for every $1 of loan payments, ${ok ? 'at or above' : 'below'} the ${v.target.toFixed(2)} you set.`,
      bars: [['Cash after your pay', Math.max(0, free), usd(free)], ['All loan payments', year, usd(year)], [`Needed for ${v.target.toFixed(2)} times`, year * v.target, usd(year * v.target)]], barsLabel: 'Each year',
      rows: [[`Largest loan at ${v.target.toFixed(2)} times`, usd(room)], ['Coverage if the rate is 2 points higher', r2.toFixed(2) + ' times'], ['Total interest over the loan', usd(m * v.years * 12 - v.amount)]],
    };
  },
  royaltyForecast(v) {
    let units = v.units, auv = v.auv; const out = [];
    for (let y = 1; y <= 5; y++) {
      const closed = units * v.close / 100, stay = units - closed;
      const sales = auv * (stay + closed / 2 + v.open / 2 * v.ramp / 100);
      units = stay + v.open;
      out.push({ y, units, closed, royalty: sales * v.royalty / 100, fees: v.open * v.fee });
      auv *= 1 + v.growth / 100;
    }
    const last = out[4], sum = out.reduce((a, o) => a + o.royalty, 0);
    return {
      value: usd(last.royalty) + ' a year', raw: last.royalty, out,
      say: `That is royalty income in year 5, from about ${num(last.units)} open locations. Over five years royalties total ${usd(sum)}.`,
      cols: out.map(o => ['Year ' + o.y, o.royalty, false]), colsLabel: 'Royalty income by year',
      table: { head: ['Year', 'Open at year end', 'Royalties', 'Franchise fees'], body: out.map(o => ['Year ' + o.y, num(o.units), usd(o.royalty), usd(o.fees)]) },
      rows: [['Locations lost over five years', num(out.reduce((a, o) => a + o.closed, 0))], ['Year 5 royalties if none closed', usd(v.close ? calc.royaltyForecast({ ...v, close: 0 }).raw : last.royalty)]],
    };
  },
  fddDates(v) {
    const fdd = parseDay(v.fdd), chg = parseDay(v.changed), plan = parseDay(v.sign), fye = parseDay(v.fye);
    const a = addDays(fdd, 15), b = chg ? addDays(chg, 8) : null, first = b && b > a ? b : a, early = plan && plan < first;
    const update = addDays(fye, 120), stale = plan && plan > update && fdd <= update;
    const q = [3, 6, 9].map(k => new Date(Date.UTC(fye.getUTCFullYear(), fye.getUTCMonth() + 1 + k, 0)));
    return {
      value: day(first), raw: iso(first), update: iso(update), bad: !!(early || stale),
      say: (plan ? early ? `Your planned date, ${day(plan)}, is ${Math.round((first - plan) / DAY)} ${Math.round((first - plan) / DAY) === 1 ? 'day' : 'days'} too early under the federal rule.` : `Your planned date, ${day(plan)}, is on or after the first day the federal rule allows.` : 'This is the first day they can sign or pay under the federal rule.') + (stale ? ` It also falls after your annual update is due, so check whether they need the new FDD first.` : ''),
      rows: [['First day after the 14-day wait', day(a)], ...(b ? [['First day after the 7-day wait', day(b)]] : []), ['Annual FDD update due by', day(update)], ['Quarters ending before the next year end', q.map(d => d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })).join(', ')]],
    };
  },
  unitStats(v) {
    const list = [], skipped = [];
    v.list.split(/\n/).forEach(l => { if (!l.trim()) return; const m = l.match(/\d[\d,]*(?:\.\d+)?/g); const n = m && +m[m.length - 1].replace(/,/g, ''); n > 0 ? list.push(n) : skipped.push(l.trim()); });
    if (list.length < 2) return { value: 'Add at least two', say: 'Paste one location’s sales on each line.', bad: true, rows: [] };
    const s = [...list].sort((a, b) => b - a), avg = mean(s), med = median(s), k = Math.max(1, Math.round(s.length / 4));
    const above = s.filter(x => x >= avg).length, aboveM = s.filter(x => x >= med).length, lo = s[s.length - 1], hi = s[0], step = (hi - lo) / 5 || 1;
    const bins = [0, 1, 2, 3, 4].map(i => [lo + i * step, lo + (i + 1) * step, 0]); s.forEach(x => bins[Math.min(4, Math.floor((x - lo) / step))][2]++);
    const kfmt = x => '$' + num(x / 1000) + 'k';
    return {
      value: usd(med) + ' median', raw: med, avg, above,
      say: `The average is ${usd(avg)}. ${above} of ${s.length} locations (${pct(above / s.length * 100, 0)}) reached or beat it.` + (avg > med * 1.05 ? ' A few strong locations pull the average up, so the median is the fairer picture.' : ''),
      bars: hi === lo ? undefined : bins.map(b => [`${kfmt(b[0])} to ${kfmt(b[1])}`, b[2], b[2] + (b[2] === 1 ? ' location' : ' locations')]), barsLabel: 'How many locations fall in each range',
      rows: [['Locations counted', String(s.length)], ['Reached or beat the median', `${aboveM} (${pct(aboveM / s.length * 100, 0)})`], ['Highest', usd(hi)], ['Lowest', usd(lo)], [`Average of the top ${k}`, usd(mean(s.slice(0, k)))], [`Average of the bottom ${k}`, usd(mean(s.slice(-k)))]],
      note: skipped.length ? `Skipped ${skipped.length} ${skipped.length === 1 ? 'line' : 'lines'} with no number: ${skipped.slice(0, 3).join('; ')}` : '',
    };
  },
  item20(v) {
    const g = v.grid, issues = [], rate = [], names = ['Year 1', 'Year 2', 'Year 3'];
    names.forEach((n, y) => {
      const [st, op, te, nr, re, ce, end] = g.map(r => r[y]), want = st + op - te - nr - re - ce;
      if (want !== end) issues.push(`${n}: the changes give ${num(want)} at year end, but you entered ${num(end)}.`);
      if (y && g[6][y - 1] !== st) issues.push(`${n} starts with ${num(st)}, but ${names[y - 1].toLowerCase()} ended with ${num(g[6][y - 1])}.`);
      rate.push(st ? (te + nr + re + ce) / st * 100 : 0);
    });
    const lost = [0, 1, 2].reduce((a, y) => a + g[2][y] + g[3][y] + g[4][y] + g[5][y], 0);
    return {
      value: issues.length ? issues.length + (issues.length === 1 ? ' mismatch' : ' mismatches') : 'It adds up', raw: issues.length, rate, bad: !!issues.length,
      say: issues.length ? issues.join(' ') : 'Each year’s changes reach the ending count, and each year starts where the last one ended.',
      bars: names.map((n, y) => [n, rate[y], pct(rate[y])]), barsLabel: 'Locations that left the system, as a share of the year’s start',
      rows: [['Left over three years', num(lost)], ['Transferred to a new owner', num(g[7].reduce((a, b) => a + b, 0))], ['Net change over three years', num(g[6][2] - g[0][0])]],
    };
  },
  funnel(v) {
    const steps = [['Deals signed', 1], ['Discovery days', v.sign], ['Applications', v.disc], ['First calls', v.app], ['Leads', v.call]];
    let n = v.goal; const need = [];
    for (const [name, p] of steps) { if (name !== 'Deals signed') n = p ? n / (p / 100) : Infinity; need.push([name, n]); }
    if (!isFinite(n)) return { value: 'Check your rates', say: 'A step with 0% means no lead can ever reach signing.', bad: true, rows: [] };
    const leads = Math.ceil(n - 1e-9), ads = leads * v.cpl, all = ads + v.team + v.broker * v.goal, per = all / v.goal, left = per - v.fee;
    return {
      value: num(leads) + ' leads', raw: leads, per, bad: false,
      say: `To sign ${num(v.goal)}, plan to spend ${usd(all)}, or ${usd(per)} for each signing. ` + (left <= 0 ? 'The franchise fee covers it.' : v.royalty ? `After the franchise fee, it takes about ${num(left / v.royalty * 12, 1)} months of royalties to earn back.` : `The franchise fee leaves ${usd(left)} uncovered.`),
      bars: need.reverse().map(([k, x]) => [k, x, num(Math.ceil(x - 1e-9))]), barsLabel: 'Needed at each step',
      rows: [['Spent on leads', usd(ads)], ['Leads needed a month', num(Math.ceil(leads / 12))], ['One more point on lead-to-call saves', usd(ads - Math.ceil(v.goal / ((v.call + 1) / 100 * v.app / 100 * v.disc / 100 * v.sign / 100) - 1e-9) * v.cpl)]],
    };
  },
  network(v) {
    const cells = l => { if (l.includes('\t')) return l.split('\t').map(x => x.trim()); const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { o.push(c.trim()); c = ''; } else c += ch; } o.push(c.trim()); return o; };
    const val = x => { const t = String(x ?? '').replace(/[$,%\s]/g, ''); return t === '' || isNaN(t) ? null : +t; };
    const list = [], skipped = [];
    v.list.split('\n').forEach((l, i) => {
      if (!l.trim()) return; const c = cells(l), [now, was, labor, seen] = c.slice(1, 5).map(val);
      if (now === null || was === null || !was || c.length > 5) { if (i) skipped.push(l.trim()); return; }
      const change = (now / was - 1) * 100, why = [];
      if (change < -v.drop) why.push('Sales are down ' + pct(-change));
      if (labor !== null && labor > v.labor) why.push('Labor is ' + num(labor - v.labor, 1) + ' points over target');
      if (seen !== null && seen > v.visit) why.push('No visit in ' + num(seen) + ' days');
      list.push({ name: c[0], now, change, labor, seen, why });
    });
    if (!list.length) return { value: 'Add a location', say: 'Use one line for each: name, sales, the same period last year, labor %, days since the last visit.', bad: true, rows: [] };
    list.sort((a, b) => b.why.length - a.why.length || a.change - b.change);
    const need = list.filter(x => x.why.length), growth = median(list.map(x => x.change));
    return {
      value: need.length ? 'Call ' + list[0].name + ' first' : 'No location flagged', raw: list, bad: false,
      say: need.length ? `${need.length} of ${list.length} locations ${need.length === 1 ? 'needs' : 'need'} a look. ${list[0].name}: ${list[0].why.join('. ')}.` : `All ${list.length} locations are inside the limits you set.`,
      table: { stack: true, head: ['Location', 'Sales change', 'Labor', 'Days since visit', 'Why'], body: list.map(x => [x.name, (x.change > 0 ? '+' : '') + pct(x.change), x.labor === null ? 'Not given' : pct(x.labor), x.seen === null ? 'Not given' : num(x.seen), x.why.join('. ') || 'Inside your limits']) },
      rows: [['Middle location’s sales change', (growth > 0 ? '+' : '') + pct(growth)], ['Sales this period, all locations', usd(list.reduce((a, x) => a + x.now, 0))]],
      note: skipped.length ? `Skipped ${skipped.length} ${skipped.length === 1 ? 'line' : 'lines'} that couldn’t be read. Put quotes around numbers with commas, or paste straight from a spreadsheet: ${skipped.slice(0, 2).join('; ')}` : '',
    };
  },
};
export { calc, usd, loanPayment, parseDay, addDays, iso, today };
