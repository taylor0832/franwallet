// Data room: the right files are offered, uncertain ones wait for the owner, and open months are never shown as finished.
// Synthetic names and amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const context = vm.createContext({URL, Intl, Date, Map, Set, JSON, console});
for (const f of ['fran-core.js', 'fran-wallet-model.js', 'fran-room-presentation.js', 'fran-room-builder.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), context);
const {FranRoomIndex: Room, FranRoomPresentation: Presentation, FranWalletModel: Model, FranCore: Core} = context;

let n = 0;
const doc = (name, category, document_type, extra = {}) => ({id: 'd' + ++n, kind: 'document', updated_at: '2026-12-01T00:00:00Z', data: {name, category, document_type, ...extra}});
const place = (...args) => { const m = Room.build({records: [doc(...args)]}, {}); return {row: m.rows[0], lender: Room.draftFiles(m, 'lender').length === 1, buyer: Room.draftFiles(m, 'buyer').length === 1}; };

test('insurance policies are offered whatever the file is called', () => {
  for (const [name, type] of [['Sample 1 BOP.pdf', 'insurance_policy'], ['Sample 1 WC.pdf', 'insurance_policy'], ['Sample 1 CA.pdf', 'insurance_policy'], ['Sample Store Inc-Renewal.pdf', 'insurance_policy_historical'], ['Sample 1 BOP.pdf', undefined]]) {
    const p = place(name, 'Legal & insurance', type);
    assert.equal(p.row.section, 'insurance', name); assert.ok(p.lender && p.buyer, name);
  }
});
test('saved document type decides the section for the categories in use', () => {
  const cases = [
    ['EIN confirmation.PNG', 'Entity & ownership', 'ein_letter', 'entity'], ['Notice 123.pdf', 'Entity & ownership', 'ein_letter', 'entity'],
    ['Signed buyout.pdf', 'Entity & ownership', 'ownership_transfer', 'entity'], ['Scan 4.heic', 'Entity documents', 'occupancy_certificate', 'franchise'],
    ['Commencement memorandum.pdf', 'Lease & premises', 'lease', 'franchise'], ['Construction plans.pdf', 'Lease & premises', 'premises_plan', 'franchise'],
    ['Delivery Letter.pdf', 'Lease', 'lease_document', 'franchise'], ['Signed consent.pdf', 'Franchise records', 'franchise_transfer_consent', 'franchise'],
    ['Commitment Letter.pdf', 'Financing & debt', 'loan_document', 'debt'], ['Roster — Sample.xlsx', 'Debt evidence', undefined, 'debt'],
    ['Exemption.jpg', 'Tax & compliance', 'tax_document', 'insurance'], ['City 2025.pdf', 'Legal & insurance', 'business_license', 'insurance'],
  ];
  for (const [name, category, type, section] of cases) assert.equal(place(name, category, type).row.section, section, name);
});
test('real company papers filed as a general entity document are offered', () => {
  for (const name of ['Sample DBA.pdf', 'Sample DBA 2025.pdf', 'DBA Filing - Updated.pdf', 'Certificate of Good Standing Foreign LLC.pdf', 'FBN Statement.pdf', 'Registration Confirmation.pdf', 'Sample Articles of Incorporation.pdf', 'Company Operating Agreement P1.pdf', 'RESOLUTION OF OWNERSHIP.docx']) {
    const p = place(name, 'Entity & ownership', 'entity_document'); assert.equal(p.row.section, 'entity', name); assert.ok(p.lender, name);
  }
});
test('the import guess "Legal & insurance" covers legal papers too, so it does not hold back an operating agreement', () => {
  assert.equal(place('Operating agreement.pdf', 'Entity & ownership', 'entity_document', {source_path: 'Companies/Operating agreement.pdf', ingestion: {suggested_category: 'Legal & insurance'}}).row.section, 'entity');
});
test('an unclear entity file waits for review instead of being offered as a company paper', () => {
  const cases = [['Sample 1.pdf', {}], ['New Dec (14).pdf', {}], ['Sample Store Llc.pdf', {}], ['Sample 1 Llc Dba Sample Cookies.pdf', {}],
    ['Articles of Organization.pdf', {source_path: 'Store Policies/Articles of Organization.pdf'}]];
  for (const [name, extra] of cases) {
    const p = place(name, 'Entity & ownership', 'entity_document', extra);
    assert.equal(p.row.section, 'other', name); assert.equal(p.row.needs_review, true, name); assert.ok(!p.lender && !p.buyer, name);
    assert.notEqual(Presentation.classify(doc(name, 'Entity & ownership', 'entity_document', extra).data), 'entity', name + ' for recipients');
  }
});
test('payroll, personal and banking files stay out', () => {
  for (const args of [['Export 2025.xlsx', 'Payroll summary', 'payroll_export'], ['Week 12.xlsx', 'Payroll', 'schedule_export'], ['Journal Q3.csv', 'Payroll', 'payroll_journal'], ['Week 12.xlsx', 'Payroll', undefined], ['Payroll 2025.pdf', 'Lease & premises', undefined], ['Personal Guaranty.pdf', 'Debt & lending', 'loan_document'], ['Driver Auto-2022.pdf', 'Legal & insurance', 'insurance_policy_historical'], ['Daily sales.csv', 'Sales reports', undefined], ['ACH form.pdf', 'Finance & banking', 'financial_document'], ['Store Banking Form.pdf', 'Debt & lending', 'loan_document']]) assert.equal(place(...args).lender, false, args[0]);
  const bank = place('Bank statement 2026-10 1234.pdf', 'Financial statements'); assert.equal(bank.row.section, 'banking'); assert.ok(bank.lender && !bank.buyer);
  assert.equal(place('Bank statement 2026-10.pdf', 'Debt & lending').buyer, false);
});
test('a file the owner picks by hand is still shared', () => {
  const d = doc('Sample 1.pdf', 'Entity & ownership', 'entity_document');
  assert.deepEqual([...Presentation.selected({wallet: {name: 'Sample'}, records: [d]}, {records: []}, {document_ids: [d.id]}).documents].map(x => x.id), [d.id]);
});

const books = (months, last) => [{company: 'Sample', last_synced: '2020-04-01', snapshot: {
  monthly: {months, income: [100, 100, 110, 1], cogs: [40, 40, 45, 0], gross_profit: [60, 60, 65, 1], expenses: [30, 30, 35, 40], net_operating_income: [30, 30, 30, -39], net_income: [30, 28, 29, -39]},
  pl_detail: {months, rows: [{kind: 'account', depth: 1, name: '4010 Storefront Revenue', values: [90, 90, 99, last]}]}}}];
const ended = ['Dec 2019', 'Jan 2020', 'Feb 2020', 'Mar 2020'];

test('prepared history marks a month whose sales are not posted', () => {
  const report = Room.reportRows({books: books(ended, null)}, {}).find(r => r.id === 'financials');
  assert.equal(report.rows[2][0], 'Feb 2020'); assert.equal(report.rows[3][0], 'Mar 2020 · Not complete');
  assert.match(report.note, /Not complete/); assert.match(report.note, /sales post at month end/i);
});
test('prepared history marks the current month and says nothing when every month is complete', () => {
  const now = new Date(), label = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][now.getUTCMonth()] + ' ' + now.getUTCFullYear();
  assert.match(Room.reportRows({books: books([...ended.slice(0, 3), label], 90)}, {})[0].rows[3][0], /Not complete$/);
  const done = Room.reportRows({books: books(ended, 90)}, {})[0];
  assert.ok(done.rows.every(r => !/Not complete/.test(r[0]))); assert.doesNotMatch(done.note, /sales post at month end/i);
});
test('a recipient does not see a month whose sales are not posted', () => {
  const p = Presentation.selected({wallet: {name: 'Sample'}, records: [], books: books(ended, null)}, {records: []}, {include_financials: true});
  assert.deepEqual([...p.points].map(x => x.key), ['2019-12', '2020-01', '2020-02']);
});
test('the wallet value estimate leaves out a month whose sales are not posted', () => {
  assert.equal(Core.valuationFromBooks(books(ended, null)).period_end, '2020-02-29');
  assert.equal(Core.valuationFromBooks(books(ended, 90)).period_end, '2020-03-31');
});
test('open months are listed by label for the pages that draw their own tables', () => {
  assert.deepEqual([...Model.openMonths(books(ended, null))], ['Mar 2020']);
  assert.deepEqual([...Model.openMonths(books(ended, 90))], []); assert.deepEqual([...Model.openMonths([])], []);
});
