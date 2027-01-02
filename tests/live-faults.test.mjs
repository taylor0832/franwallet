// Faults found by looking at the live wallet, each held here so it can't come back. Made-up stores and files only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const cutFrom = (code, from, to) => { const i = code.indexOf(from), j = code.indexOf(to, i); assert.ok(i >= 0 && j > i, 'found ' + from); return code.slice(i, j); };
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const workspace = read('fran-workspace.js'), concierge = read('fran-concierge.js'), health = read('fran-health.js'), portfolio = read('fran-portfolio.js'), ledger = read('fran-spend-ledger.js'), experience = read('fran-wallet-experience.js'), css = read('fran-bank-room.css');

// ---------- Settings ----------
test('on All stores the team box is emptied and hidden, so no Add or Remove button is left without a store', () => {
  const all = cutFrom(workspace, "if(!ME||!WALLET_ID||WALLET_ID==='all'){", 'return;}');
  assert.match(all, /t\.hidden=true;t\.replaceChildren\(\)/);
  assert.match(all, /querySelectorAll\('\.wallet-team-drawer'\)\.forEach\(b=>\{b\.hidden=true;\}\)/, 'its Settings section goes too');
});
test('the team box names its store, and its buttons refuse to act once another store is open', () => {
  assert.match(workspace, /<h2>Team at '\+E\(state\.wallet\.name\)\+'<\/h2>/);
  assert.match(workspace, /const here=\(\)=>\{if\(WALLET_ID!==wallet\)throw Error\(/);
  for (const act of ["await api('grant_team',{email});", "await api('send_team_invite',", "await api('revoke_reviewer',"]) assert.ok(workspace.includes('here();' + act), act);
});
test('Settings has no folded section and no dropdown', () => {
  for (const [name, code] of [['fran-health.js', health]]) { assert.ok(!code.includes('<details'), name + ' folds nothing'); assert.ok(!code.includes('<select'), name + ' has no dropdown'); }
  assert.ok(!/drawer\(team,/.test(concierge), 'Team & access is not put in a fold');
  assert.ok(!experience.includes("createElement('details');statements.id"), 'Statements is not a fold');
});
const files = new Function(`const E=s=>String(s??''),labels={};const isDayOnly=()=>true,dayWords=v=>v;${cutFrom(health, 'const MON=', 'const tag=s=>')}return {fileTitle,fileRead,fileState,fileTag,fileRows};`)();
test('a saved file reads as what it is, not as a file name and a page fraction', () => {
  assert.equal(files.fileTitle('Bank statement 2030-09 1234.pdf'), 'Bank statement, Sep 2030, account ending 1234');
  assert.equal(files.fileTitle('Sample_Store_lease.pdf'), 'Sample Store lease');
  assert.equal(files.fileRead({ pages: 40, readable_pages: 40 }), '40 pages, all readable');
  assert.equal(files.fileRead({ pages: 12, readable_pages: 11 }), '11 of 12 pages readable');
  assert.equal(files.fileRead({ pages: 1, readable_pages: 1 }), '1 page, readable');
  assert.equal(files.fileRead({ pages: 0 }), 'Not read yet');
});
test('no file says "Awaiting review": a file Fran can read says Readable', () => {
  assert.equal(text(files.fileTag({ state: 'awaiting_review' })), 'Readable');
  assert.equal(text(files.fileTag({ state: 'incomplete' })), 'Some pages unreadable');
  assert.ok(!/Awaiting review|Partly read/.test(health));
});
test('the same QuickBooks snapshot saved many times shows once', () => {
  const snap = (d) => ({ id: d, name: `Connected financial snapshot ${d}.txt`, category: 'Financial statements', state: 'awaiting_review', pages: 1, readable_pages: 1 });
  const rows = files.fileRows([snap('2030-01-02'), { id: 'a', name: 'Sample lease.pdf' }, snap('2030-01-09'), snap('2030-01-05')]);
  assert.equal(rows.length, 2);assert.equal(rows[0].group, 3);assert.equal(rows[0].id, '2030-01-09', 'the newest one opens');
  assert.equal(files.fileRows([snap('2030-01-02'), { id: 'a', name: 'x.pdf' }]).length, 2, 'a single snapshot is just a file');
});
test('payroll is given one date in Connected sources, and a bank link counts its accounts in plain words', () => {
  assert.ok(!health.includes('Latest reported date'));assert.ok(!health.includes('imported entries'));assert.ok(!health.includes('selected accounts'));
  assert.match(health, /'Pay runs through '\+E\(dayWords\(runs\.last_success_at\)\)/);
});

// ---------- Dashboard and Finance ----------
const spend = new Function(`const live=rows=>rows.filter(r=>!r.error&&r.summary);const ${cutFrom(portfolio, 'billOn=rows=>', '\n// Closed books')}return noSpend;`)();
const store = (n, bill) => ({ wallet: { id: 's' + n, name: 'Sample Store ' + n }, summary: { bill } });
test('BILL connected with nothing spent yet says so, and never says to connect BILL', () => {
  const rows = [...Array(3)].map((_, i) => store(i, { connected: true })).concat(store(3, null));
  assert.equal(spend(rows, 'Jan').note, 'No card spend in January yet. BILL is connected at 3 of 4 stores.');
  assert.deepEqual(spend(rows, 'January'), { value: 'None yet', note: 'No card spend in January yet. BILL is connected at 3 of 4 stores.' });
  assert.equal(spend([store(1, { connected: true }), store(2, { connected: true })], 'January').note, 'No card spend in January yet. BILL is connected at all 2 stores.');
  assert.deepEqual(spend([store(1, null)], 'January'), { value: 'Not connected', note: 'Connect BILL in a store’s Finance to see card spend.' });
  assert.ok(!portfolio.includes("'Not yet',note:spend.count"));
});
test('a recent-payments read cancelled by a store refresh is asked again', () => {
  assert.match(ledger, /const owed=loading&&!!state\?\.wallet&&state\.wallet\.id===e\.detail\?\.wallet\?\.id;epoch\+\+/);
  assert.match(ledger, /if\(!\$\('fran-spend-ledger'\)\.hidden\|\|owed\)load\(\);\}\);/);
});
const { statementTitle: title, statementLines } = new Function(`const E=s=>String(s??''),icon=()=>'',button=(l,a)=>'<button '+a+'>'+l+'</button>';${cutFrom(experience, 'function statementParts(d){', '\nfunction statementFiles(){')}return {statementTitle,statementLines};`)();
test('a statement is titled by its month and account, and Finance drops the leftover wording', () => {
  assert.equal(title({ data: { name: 'Bank statement 2030-11 4321.pdf' } }), 'Nov 2030 statement · account ending 4321');
  assert.equal(title({ data: { name: 'Sample_card_statement_2030-03.pdf' } }), 'Mar 2030 card statement');
  assert.equal(title({ data: { name: 'Sample statement.pdf' } }), 'Sample statement');
  for (const old of ['Not checked yet', 'Last updated: ', 'As of the last update']) assert.ok(!experience.includes(old), old);
});

test('every statement list uses month-and-account names, one line per month and account, and a second file stays reachable', () => {
  const f = (id, name, data = {}) => ({ id, data: { name, ...data } });
  assert.equal(title(f('a', 'Samplebank-bank-statement-2030-09-30-ab12cd.pdf', { account_mask: '4321' })), 'Sep 2030 statement · account ending 4321');
  assert.equal(title(f('a', 'Samplebank-bank-statement-x9.pdf', { statement_period: '2030-08', account_mask: '4321' })), 'Aug 2030 statement · account ending 4321');
  const lines = statementLines([f('1', 'Samplebank-bank-statement-2030-08-aa.pdf', { account_mask: '4321' }), f('2', 'Samplebank-bank-statement-2030-09-aa.pdf', { account_mask: '4321' }), f('3', 'Bank statement 2030-09 4321.pdf'), f('4', 'Bank statement 2030-09 8765.pdf')]);
  assert.deepEqual(lines.map((x) => x.title), ['Sep 2030 statement · account ending 4321', 'Sep 2030 statement · account ending 4321 · file 2', 'Sep 2030 statement · account ending 8765', 'Aug 2030 statement · account ending 4321']);
  assert.equal(lines.length, 4, 'no file is dropped');
  assert.deepEqual(lines.filter((x) => !x.extra).map((x) => x.title).filter((v, i, a) => a.indexOf(v) !== i), [], 'the card has each month and account once');
  assert.match(experience, /const newest=statementLines\(files\)\.filter\(x=>!x\.extra\)\.slice\(0,4\);/);
  assert.ok(!/(newest|files)\.map\(sourceButton\)/.test(experience), 'no statement list shows a file name');
});
test('Settings keeps one Team & access section however many stores are opened', () => {
  const all = [], node = (cls) => { const n = { cls, children: [], parentElement: null, hidden: false, classList: { contains: (c) => n.cls === c }, before(b) { b.parentElement = n.parentElement;if (!all.includes(b)) all.push(b); }, append(c) { if (c.parentElement) c.parentElement.children = c.parentElement.children.filter((k) => k !== c);c.parentElement = n;n.children.push(c); }, remove() { all.splice(all.indexOf(n), 1); } };return n; };
  const page = node('page'), team = node('team');page.append(team);
  const section = new Function('document', `${cutFrom(concierge, 'function teamSection(team){', '\nfunction settle(){')}return teamSection;`)({ querySelectorAll: () => all.filter((n) => n.cls === 'wallet-team-drawer'), createElement: () => node('wallet-team-drawer') });
  const first = section(team);assert.equal(all.length, 1);
  for (let i = 0; i < 3; i++) { page.append(team);assert.equal(section(team), first, 'the same section is reused');assert.equal(all.length, 1, 'no empty box is left behind'); }
  team.hidden = true;assert.equal(section(team).hidden, true);
});

test('Company & deadlines and Payroll show saved-paper progress, finished updates and the role mix as plain sections', () => {
  for (const [cls, heading] of [['wallet-source-progress', '<h4>'], ['wallet-history wallet-history-done', '<h3>Finished and older updates'], ['wallet-role-section', '<h4>Scheduled role mix</h4>']]) {
    assert.ok(experience.includes(`<section class="${cls}">${heading}`), cls + ' is a section with a heading');
    assert.ok(!new RegExp(`<details[^>]*class="${cls.split(' ')[0]}["\\s]`).test(experience), cls + ' never folds');
  }
  assert.ok(!experience.includes('<summary>Scheduled role mix'), 'the role mix is not behind a summary');
  assert.ok(experience.includes(`(done.length?'<section class="wallet-history wallet-history-done">`), 'with nothing finished, the section is left out');
  assert.ok(experience.includes(`(data.roles.length?'<section class="wallet-role-section">`), 'with no roles scheduled, the role mix is left out');
  assert.ok(!/Awaiting review/.test(cutFrom(experience, 'function sourceProgressView(service){', '\n')), 'saved-paper progress uses the same words as Settings');
});

test('a page with a first card has one main button: the help, empty-labor and Gusto buttons are quiet beside it', () => {
  const css = read('fran-store-first.css'), rule = css.split('\n').find((l) => l.startsWith('.page.fsf-on :is(.wallet-provider-card'));
  assert.ok(rule, 'the rule is there');
  for (const part of ['.wallet-provider-card .wallet-button.primary', '.wallet-labor-awaiting .btn-primary', '#connect-gusto']) assert.ok(rule.includes(part), part);
  assert.match(rule, /background:#fff;color:#0a3d3d;border:1px solid #c9d6d3/);
});

test('a new owner’s Payroll asks to connect payroll once: the setup card stays and the Not connected card goes', () => {
  assert.ok(read('fran-store-first.css').includes('#page-payroll.hub-hero-on .fsf-card:has([data-payroll-connect]){display:none}'));
  assert.match(read('fran-store-first.js'), /act: 'Connect payroll', go: \{ attr: 'data-payroll-connect' \}/, 'the card that goes is the one whose button connects payroll');
  assert.match(read('fran-hub.js'), /page\.classList\.add\('hub-hero-on'\)/);
});

// ---------- Payroll ----------
test('Payroll lists each store once, furthest over its goal first', () => {
  assert.ok(!portfolio.includes("head('Payroll cost by store')"), 'the second store list is gone');
  assert.ok(!/\+laborStoreTable\(rows\)/.test(portfolio), 'and so is the three-month list');
  const ratios = { a: 24, b: 33, c: 41, d: null, e: 30 }, goals = [{ wallet_id: 'a', metric: 'booked_labor_percent', target: 25 }, { wallet_id: 'b', metric: 'booked_labor_percent', target: 25 }, { wallet_id: 'c', metric: 'booked_labor_percent', target: 38 }];
  const build = new Function('ratios', 'goals', `const E=s=>String(s??''),today=()=>'2030-03-15',goalList=()=>goals,commonGoal=()=>null,noBooks=()=>false,pct=v=>v+'%',M=v=>v==null?'—':'$'+v,N=v=>String(v??'—');
   const current=()=>({mode:'month',label:'February 2030',start:'2030-02-01'});
   const P={range:(m,o)=>({label:['February 2030','January 2030','December 2029'][-o-1],start:'m'+o}),bookedLabor:([row],m)=>({ratio:m.start==='m-2'?ratios[row.wallet.id]:null}),payroll:()=>({cost:100,hours:10}),schedule:()=>({hours:12}),format:d=>d};
   const status=(v,g)=>g==null?['neutral','No goal set']:v<=g+.05?['good','On target']:['warn','Above goal'],chip=(t,x)=>'['+x+']',bar=()=>'',td=(v,s='')=>'<td>'+v+' '+s+'</td>';
   const table=(rows,cols,body)=>rows.map(r=>'<tr>'+r.wallet.id+':'+(r.error?'':body(r.summary,r.wallet))+'</tr>').join('')+'<i>'+cols.join('|')+'</i>';
   ${cutFrom(portfolio, 'function payrollStores(rows){', '\nfunction laborStoreTable(rows){')}return payrollStores;`)(ratios, goals);
  const out = build(['a', 'b', 'c', 'd', 'e'].map((id) => ({ wallet: { id, name: 'Sample ' + id }, summary: {} })));
  assert.deepEqual([...out.matchAll(/<tr>(\w):/g)].map((m) => m[1]), ['b', 'c', 'e', 'a', 'd'], 'over goal by most, then no goal, then on target, then no closed month');
  assert.match(text(out), /January, last closed/);assert.match(text(out), /Cost and hours are for February 2030\./);
  assert.match(text(out), /February has no % yet because its books are not closed\./);
});
test('the first Payroll card says why an older month leads', () => {
  assert.match(portfolio, /const behind=pick!==months\[0\]\?/);
  assert.match(portfolio, /is not closed yet, so its hours and cost below have no % beside them\./);
});

// ---------- Capital calls ----------
const win = {};
vm.runInContext(read('fran-capital.js'), vm.createContext({ window: win, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl, AbortSignal, setTimeout, clearTimeout }));
test('a group that is not a store is never offered as a store to set up', () => {
  const { storesOnly } = win.FranCapital.core, wallets = [{ id: 's1', wallet_type: 'location' }, { id: 's2', wallet_type: 'location' }, { id: 'h1', wallet_type: 'holding' }];
  const view = { bills: [], companies: [{ id: 'g1', name: 'Sample Group', stores: [{ id: 'g1', name: 'Sample Group' }] }, { id: 's1', name: 'Sample Store One', stores: [{ id: 's1' }] }, { id: 'h1', name: 'Sample Holdings Inc.', stores: [{ id: 's2' }, { id: 'h1' }] }] };
  const out = JSON.parse(JSON.stringify(storesOnly(view, wallets)));
  assert.deepEqual(out.companies.map((c) => [c.id, c.stores.map((s) => s.id)]), [['s1', ['s1']], ['h1', ['s2']]]);
  assert.equal(storesOnly(view, []).companies.length, 3, 'with no list of wallets yet, nothing is judged');
  assert.equal(storesOnly(view, wallets, (id) => id === 's2').companies[1].stores[0].shut, true, 'a closed store is marked, so it is not counted as being checked');
});
test('a company name that ends in a period keeps just the one', () => {
  const { stop } = win.FranCapital.core;
  assert.equal(stop('Sample Holdings Inc.'), 'Sample Holdings Inc.');assert.equal(stop('Lakeview'), 'Lakeview.');
  assert.ok(!/name\)\)\}\. /.test(read('fran-capital.js')));
});

// ---------- Papers ----------
test('the all-stores papers board never sets ten headings in a space too narrow for them', () => {
  assert.match(css, /@media\(min-width:761px\) and \(max-width:1040px\)\{#bank-room \.rmv-board,#bank-room \.rmv-board tbody\{display:block\}/);
  assert.match(css, /@media\(min-width:1041px\) and \(max-width:1240px\)\{[^@]*thead th:not\(:first-child\)\{font-size:12px\}/);
});

// List A, found by the independent grader on the live site. Made-up data only.
test('no page picks a period, a month or an account owner from a dropdown', () => {
  const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /<select|<option|<details/);
  assert.match(code, /data-period-step="-1" aria-label="Earlier period"/);assert.match(code, /data-pf-month="'\+x\+'" aria-pressed=/);assert.match(code, /data-connect-owner=/);
});
test('Data rooms reads payroll dates before it draws the board, and remembers which stores are open', () => {
  const code = readFileSync(new URL('../fran-bank-room.js', import.meta.url), 'utf8');
  assert.match(code, /await openStores\(mark\.stores\);await payAll\(mark\.stores\);/);
  assert.doesNotMatch(code, /ui\.status/);assert.match(code, /WALLETS, storeStatus \|\| \{\}\)/);
});
test('one store’s card spend reads the same in every table, and never as a bare $0', () => {
  const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
  const cell = new Function('M', 'return ' + code.slice(code.indexOf('spendCell='), code.indexOf(',billOn=')).replace('spendCell=', ''))((n) => '$' + n);
  assert.deepEqual(cell({ bill: { connected: true } }, { amount: 0 }, 'January'), ['None yet', 'BILL connected · no spend in January yet']);
  assert.deepEqual(cell({ bill: { connected: true } }, null, 'January'), ['None yet', 'BILL connected · no spend in January yet']);
  assert.deepEqual(cell({ bill: { connected: true } }, { amount: 412 }, 'January'), ['$412', 'BILL']);
  assert.deepEqual(cell({}, null, 'January'), ['Not connected', 'No BILL connection']);
  assert.equal(code.split('spendCell(').length - 1, 3);
});
test('a bill’s notes sit in a labelled box, and the Dashboard never calls a past date the next deadline', () => {
  const desk = readFileSync(new URL('../fran-desk.js', import.meta.url), 'utf8'), x = readFileSync(new URL('../fran-wallet-experience.js', import.meta.url), 'utf8');
  assert.match(desk, /<b>Notes saved on this bill<\/b>/);assert.equal(desk.split('savedNotes(').length - 1, 2);
  assert.match(x, /label:due\.days<0\?'Deadline passed':'Next deadline'/);
});
test('Marketplace names teams, not people; Community is off the menu; one-store pages say which store', () => {
  const shop = readFileSync(new URL('../fran-service-commerce.js', import.meta.url), 'utf8'), routines = readFileSync(new URL('../fran-routines.js', import.meta.url), 'utf8'), ask = readFileSync(new URL('../fran-ask.js', import.meta.url), 'utf8');
  assert.doesNotMatch(shop, /Brad|Zach|Flo \/|Jared|Dallin/);assert.match(shop, /data-page="community" hidden>/);
  assert.match(shop, /WALLET_ID==='all'\)\{pickStore\(host\);return;\}if\(!state\)return;/);assert.match(routines, /These routines are for <b>/);
  assert.match(routines, /key: 'missed', label: 'Missed'/);assert.doesNotMatch(routines, /while we finish setup/);
  assert.doesNotMatch(ask, /LOCATION WALLET|Continue setup<\/p>/);
});
test('Capital calls starts the store figures beside the company list', () => {
  const code = readFileSync(new URL('../fran-capital.js', import.meta.url), 'utf8');
  assert.ok(code.indexOf('const ahead = api.checkAll ? readAll() : null') < code.indexOf('const v = await api.view()'));
});
test('Routines never leaves another store’s list on screen while it reads this one', () => {
  const code = readFileSync(new URL('../fran-routines.js', import.meta.url), 'utf8');
  assert.match(code, /if \(container\.dataset\.frtKey !== view\.key\) \{ container\.replaceChildren\(\)/);
});

// The grader's second list: the last folds and dropdowns on owner pages. Made-up data only.
test('Routines, Ask, one-store Accounting and Get help fold nothing and offer no dropdown', () => {
  const r = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const f of ['fran-routines.js', 'fran-ask.js', 'fran-wallet-experience.js', 'fran-portfolio.js', 'fran-conversations.js']) assert.doesNotMatch(r(f), /<details|<select|<summary|createElement\('details'\)/, f);
  assert.match(r('fran-routines.js'), /<section class="frt-new" id="frt-new"/);assert.match(r('fran-routines.js'), /input type="radio" name="/);
  assert.match(r('fran-wallet-experience.js'), /monthStep\('Reporting month',all,last\.key\)/);
  assert.doesNotMatch(r('fran-concierge.js'), /Browse provider websites/);
});
test('the older Gusto box is a plain section that starts hidden', () => {
  const page = readFileSync(new URL('../wallet.html', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /Existing Gusto connections/);assert.match(page, /<select id="qbo-anchor"[^>]* hidden><\/select><span class="wallet-month-step" id="qbo-anchor-step"/);assert.match(page, /<section class="payroll-gusto" hidden><div class="card" id="card-payroll">/);
});
test('an empty all-stores Payroll card says what to connect, not a dash', () => {
  const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
  assert.match(code, /\['Connect Gusto','Open a store’s Payroll and connect Gusto to see this\.'\]/);
  assert.match(code, /metric\('Labor cost',a\.count\?M\(a\.total\):payGap\[0\]/);assert.match(code, /metric\('Scheduled hours',s\.count\?N\(s\.total\):schedGap\[0\]/);
});

// The grader's third list: what an owner could still reach. Made-up data only.
test('spend ledger, company setup, valuation, daily sales, billing and My team fold nothing and offer no dropdown', () => {
  const r = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const spend = r('fran-spend-ledger.js');
  assert.doesNotMatch(spend, /name="spend-(kind|account|sort)"|<details/);assert.match(spend, /pick\('spend-kind','Source'/);
  const life = r('fran-lifecycle.js');
  assert.doesNotMatch(life, /<select|id="life-entity-record" class="life-entity-record" \$\{/);assert.match(life, /<section id="life-entity-record"/);assert.match(life, /<fieldset class="life-pick">/);
  const value = r('fran-workspace.js');
  assert.doesNotMatch(value, /<details class="value-(assumptions|methodology)"/);
  for (const n of ['method', 'multiple', 'period_basis']) assert.match(value, new RegExp('<select name="' + n + '" hidden>'));
  assert.doesNotMatch(r('fran-concierge.js'), /<details id="sales-(import|history)"/);
  assert.doesNotMatch(r('fran-billing.js'), /<details|<summary/);
  assert.doesNotMatch(r('fran-ecosystem.js'), /eco-team-select|<select/);
});
test('the Gusto card no longer says direct sync is unavailable', () => {
  assert.doesNotMatch(readFileSync(new URL('../wallet.html', import.meta.url), 'utf8'), /direct sync is unavailable/);
});
