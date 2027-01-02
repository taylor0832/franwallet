import { calc, today, addDays, iso } from './calc.js';
// What each calculator asks for. Types: money, pct, num, date, pick (buttons), list (pasted lines), week (seven days), grid (three years).
// Every starting number is made up. Dates are set relative to today so the example always makes sense.
const T0 = today(), ahead = n => iso(addDays(T0, n));
const lastYearEnd = `${T0.getUTCFullYear() - 1}-12-31`;
const f = (key, label, type, def, extra = {}) => ({ key, label, type, def, ...extra });

const TOOLS = [
  { id: 'break-even', side: 'zee', name: 'Break-even sales', does: 'The sales a day your store needs before it makes money.',
    fields: [
      ['Costs that stay the same each month', f('rent', 'Rent and common charges', 'money', 6500), f('salaries', 'Salaried staff', 'money', 5200), f('loan', 'Loan payments', 'money', 3100), f('other', 'Insurance, utilities, everything else', 'money', 4200)],
      ['Costs that rise with sales', f('cogs', 'Food or goods', 'pct', 28), f('labor', 'Hourly labor', 'pct', 24), f('royalty', 'Royalty', 'pct', 8), f('ad', 'Ad fund', 'pct', 2), f('card', 'Card and delivery fees', 'pct', 3)],
      ['Your store', f('sales', 'Sales in a normal month', 'money', 62000), f('goal', 'Profit you want each month', 'money', 6000), f('days', 'Days open each week', 'num', 6, { min: 1, max: 7 })]],
    how: 'Costs that stay the same, divided by the part of each sale left after the percentage costs. Loan payments are included because you need the cash to make them, even though the principal is not an expense on your P&L.',
    next: ['labor-hours', 'cash-13'] },
  { id: 'labor-hours', side: 'zee', fn: 'laborHours', name: 'Weekly labor hours', does: 'How many hours to schedule each day for the sales you expect.',
    fields: [
      ['Sales you expect', f('sales', 'Enter 0 for a day you’re closed', 'week', [1400, 1500, 1700, 2100, 3200, 3900, 0])],
      ['Your labor', f('target', 'Labor target', 'pct', 25), f('wage', 'Average hourly wage', 'money', 13.5), f('load', 'Payroll taxes and workers’ comp on top', 'pct', 10), f('salaried', 'Salaried pay a week, if your target counts it', 'money', 0), f('min', 'Fewest staff hours you can open with', 'num', 26, { max: 500 })]],
    how: 'Sales times your target, less salaried pay, divided by the full cost of an hour. Hours follow each day’s sales, no open day drops below your minimum, and the plan rounds down to the half hour.',
    next: ['break-even', 'manager-meeting'] },
  { id: 'royalty-check', side: 'zee', fn: 'royaltyCheck', name: 'Royalty draft check', does: 'Whether you were charged what your agreement says.',
    fields: [
      ['Sales for the period, before sales tax', f('gross', 'Gross sales', 'money', 68400), f('discounts', 'Discounts and coupons', 'money', 2900), f('refunds', 'Refunds', 'money', 600)],
      ['What your agreement says', f('base', 'Fees are charged on', 'pick', 'net', { options: [['net', 'Sales after discounts and refunds'], ['disc', 'Sales after discounts'], ['gross', 'Gross sales']] }), f('royalty', 'Royalty', 'pct', 8), f('ad', 'Ad fund', 'pct', 2), f('fees', 'Technology and other fixed fees', 'money', 350)],
      ['What was drafted', f('paidRoyalty', 'Royalty', 'money', 5472), f('paidAd', 'Ad fund', 'money', 1368), f('paidFees', 'Fixed fees', 'money', 350)]],
    how: 'The rates in your agreement, applied to the sales figure it names, compared with the drafts. When the royalty is off, the check tries the other sales figures to see if one explains it. Make sure the draft covers the same dates as your sales.',
    next: ['cash-13', 'read-pl'] },
  { id: 'cash-13', side: 'zee', fn: 'cash13', name: '13-week cash forecast', does: 'The day your account runs lowest, while you can still act.',
    fields: [
      ['Today', f('start', 'Start date', 'date', ahead(0), { need: 1 }), f('opening', 'Bank balance', 'money', 9800, { neg: 1 }), f('cushion', 'Least you want in the account', 'money', 5000)],
      ['Every week', f('sales', 'Sales deposited', 'money', 13500), f('cost', 'Goods, royalties and card fees', 'pct', 41)],
      ['Payroll', f('payroll', 'Each payroll, with taxes', 'money', 8200), f('payDate', 'Next payroll', 'date', ahead(5), { need: 1 }), f('payEvery', 'How often', 'pick', '14', { options: [['14', 'Every two weeks'], ['7', 'Every week']] })],
      ['Every month', f('rent', 'Rent', 'money', 6500), f('rentDay', 'Rent leaves on day', 'num', 1, { min: 1, max: 31 }), f('loan', 'Loan payment', 'money', 3100), f('loanDay', 'Loan leaves on day', 'num', 15, { min: 1, max: 31 }), f('other', 'Other monthly bills', 'money', 2600), f('otherDay', 'Other bills leave on day', 'num', 20, { min: 1, max: 31 })],
      ['One-time cost', f('once', 'Repair, equipment or tax bill', 'money', 4500), f('onceDate', 'Leaves on', 'date', ahead(40))]],
    how: 'Each of the next 91 days, starting from your balance. Sales arrive evenly through the week and the percentage costs leave as you sell. Bills leave on their dates. Weekends and bank holidays can move a real payment by a day or two.',
    next: ['weekly-cash', 'royalty-check'] },
  { id: 'payback', side: 'zee', name: 'Franchise payback', does: 'How long a new location could take to earn back what you put in.',
    fields: [
      ['From the FDD', f('invest', 'Total investment (Item 7, use the high end)', 'money', 420000), f('sales', 'Yearly sales (Item 19, use the median)', 'money', 780000), f('royalty', 'Royalty (Item 6)', 'pct', 8), f('ad', 'Ad fund (Item 6)', 'pct', 2), f('tech', 'Technology fees a month (Item 6)', 'money', 450)],
      ['Ask current owners', f('cogs', 'Food or goods', 'pct', 28), f('labor', 'All labor, with a manager', 'pct', 27), f('other', 'Everything else', 'pct', 9), f('rent', 'Rent and common charges a month', 'money', 7800)]],
    how: 'Sales, less the percentage costs, rent and fees, divided into the investment. It assumes a full year at these sales. A new store usually takes time to get there, and labor rarely falls as fast as sales, so treat the lower bars as the hopeful version of a slow year.',
    next: ['loan-cover', 'fdd-questions'] },
  { id: 'loan-cover', side: 'zee', fn: 'loanCover', name: 'Loan payment and coverage', does: 'Whether the store can carry the loan and still pay you.',
    fields: [
      ['The loan', f('amount', 'Amount', 'money', 300000), f('rate', 'Interest rate', 'pct', 10.5), f('years', 'Years to repay', 'num', 10, { min: 1, max: 40 })],
      ['The store', f('cash', 'Yearly cash before loans and your pay', 'money', 103800, { neg: 1 }), f('pay', 'What you need to live on each year', 'money', 45000), f('debt', 'Other loan payments a month', 'money', 0)],
      ['The lender', f('target', 'Coverage they ask for', 'num', 1.25, { min: 0.5, max: 5 })]],
    how: 'A standard fixed payment, then yearly cash after your pay divided by a year of loan payments. Lenders call this debt service coverage. 1.25 is a common starting point, not a rule, so ask yours for the figure and for how they count owner pay.',
    next: ['payback', 'loan-package'] },

  { id: 'royalty-forecast', side: 'zor', fn: 'royaltyForecast', name: 'Royalty forecast', does: 'Five years of royalty income from openings, closures and sales.',
    fields: [
      ['Your system today', f('units', 'Open franchised locations', 'num', 24, { max: 50000 }), f('auv', 'Average yearly sales per location', 'money', 720000), f('royalty', 'Royalty', 'pct', 6)],
      ['Each year', f('open', 'New locations', 'num', 6, { max: 5000 }), f('close', 'Locations that close', 'pct', 4), f('growth', 'Sales growth', 'pct', 2, { neg: 1 }), f('ramp', 'A new location’s first-year sales, against average', 'pct', 75, { max: 200 }), f('fee', 'Franchise fee', 'money', 40000)]],
    how: 'Openings and closures are counted as happening mid-year. New locations sell at the share you set for their first partial year, then at the average. Averages can produce part of a location, so counts are rounded.',
    next: ['signing-cost', 'network-check'] },
  { id: 'fdd-dates', side: 'zor', fn: 'fddDates', name: 'FDD date check', does: 'The first day a candidate can sign or pay you.',
    fields: [
      ['This candidate', f('fdd', 'Received the current FDD', 'date', ahead(-6), { need: 1 }), f('changed', 'Received an agreement you changed, if any', 'date', ''), f('sign', 'Planned signing or payment', 'date', ahead(6))],
      ['Your FDD', f('fye', 'Fiscal year end covered by your latest FDD update', 'date', lastYearEnd, { need: 1 })]],
    how: 'The federal rule asks for 14 calendar days with the FDD before any signing or payment, so the first allowed day is the fifteenth after delivery. If you make a material change to the agreement on your own, the candidate gets 7 calendar days with it. Your FDD must be revised within 120 days of fiscal year end, with updates after each quarter for material changes. Some states have their own registration and delivery rules, which this does not check. Confirm dates with your franchise attorney.',
    links: [['FTC Franchise Rule compliance guide', 'https://www.ftc.gov/system/files/documents/plain-language/bus70-franchise-rule-compliance-guide.pdf'], ['The rule itself, 16 CFR Part 436', 'https://www.govinfo.gov/content/pkg/CFR-2011-title16-vol1/pdf/CFR-2011-title16-vol1-part436.pdf']],
    next: ['message-check', 'first-90'] },
  { id: 'unit-sales', side: 'zor', fn: 'unitStats', name: 'Location sales summary', does: 'Median, average and spread, ready for an Item 19 conversation.',
    fields: [['Yearly sales', f('list', 'One location per line. Names are fine, the last number on the line is used.', 'list', ['Boise 1,184,000', 'Mesa 962,000', 'Tulsa 918,000', 'Reno 844,000', 'Ogden 791,000', 'Plano 768,000', 'Omaha 742,000', 'Provo 705,000', 'Salem 688,000', 'Aurora 641,000', 'Macon 597,000', 'Fresno 512,000'].join('\n'), { rows: 13 })]],
    how: 'The average is the total divided by the count. The median is the middle location. State examiners’ guidance asks for both, with the highest and lowest, and the federal rule asks how many locations reached the figure you state. Which locations you leave out has to be disclosed too. Your franchise attorney decides what goes in the FDD.',
    links: [['State regulators’ commentary on Item 19', 'https://www.nasaa.org/wp-content/uploads/2017/05/Financial-Performance-Representation-Commentary.pdf']],
    next: ['item-20', 'message-check'] },
  { id: 'item-20', side: 'zor', fn: 'item20', name: 'Item 20 count check', does: 'Catches location counts that don’t add up before your FDD goes out.',
    fields: [['Franchised locations', f('grid', 'Use your last three fiscal years, oldest first', 'grid', [[18, 22, 25], [5, 4, 4], [0, 1, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0], [22, 24, 28], [1, 2, 2]], { cols: ['Year 1', 'Year 2', 'Year 3'], rowNames: ['Open at start', 'Opened', 'Terminated', 'Not renewed', 'Bought back by you', 'Closed, other reasons', 'Open at end', 'Transferred to a new owner'] })]],
    how: 'Start, plus openings, less the four ways a location leaves, should equal the end, and each year should start where the last one ended. Transfers are listed separately because the location stays open. The example has a mistake in it so you can see one caught. Run it once for the total and again for each state.',
    links: [['Item 20 tables, 16 CFR 436.5(t)', 'https://www.govinfo.gov/content/pkg/CFR-2011-title16-vol1/pdf/CFR-2011-title16-vol1-part436.pdf']],
    next: ['unit-sales', 'fdd-dates'] },
  { id: 'signing-cost', side: 'zor', fn: 'funnel', name: 'Cost to sign a franchisee', does: 'The leads and money it takes to reach your signing goal.',
    fields: [
      ['Your goal', f('goal', 'Deals to sign this year', 'num', 6, { min: 1, max: 5000 })],
      ['How many move forward', f('call', 'Leads who take a first call', 'pct', 25), f('app', 'Calls that become applications', 'pct', 20), f('disc', 'Applications that reach discovery day', 'pct', 50), f('sign', 'Discovery days that sign', 'pct', 40)],
      ['What it costs', f('cpl', 'Each lead', 'money', 120), f('team', 'Sales team a year', 'money', 90000), f('broker', 'Broker fee for each signing', 'money', 0)],
      ['What a signing brings', f('fee', 'Franchise fee', 'money', 40000), f('royalty', 'Royalty from one location a year', 'money', 43200)]],
    how: 'Works back from signings through each step to the leads you need. Royalties only start once a location opens, so add your usual time from signing to opening. The franchise fee also has to pay for training and opening support.',
    next: ['royalty-forecast', 'message-check'] },
  { id: 'network-check', side: 'zor', fn: 'network', name: 'Who to call first', does: 'Sorts your locations by which franchisee needs help soonest.',
    fields: [
      ['Your locations', f('list', 'Paste from a spreadsheet: name, sales this period, same period last year, labor %, days since last visit', 'list', 'Location, Sales, Last year, Labor %, Days since visit\nCedar Park, 58200, 67900, 31.4, 112\nLakeside, 71400, 69800, 26.1, 34\nNorthgate, 49600, 51900, 29.8, 41\nOld Town, 83100, 78500, 24.9, 126\nRiver Oaks, 62300, 61100, 27.2, 58\nWestfield, 44800, 50300, 27.7, 97', { rows: 8 })],
      ['Flag a location when', f('drop', 'Sales are down more than', 'pct', 5), f('labor', 'Labor is above', 'pct', 28), f('visit', 'Days since a visit are over', 'num', 90, { max: 5000 })]],
    how: 'Each location gets a flag for every limit it crosses. The most flags come first, then the largest sales drop. A flag is a reason to call, not a verdict: a road closure or a missing manager looks the same in the numbers.',
    next: ['visit-brief', 'visit-report'] },
];
const FN = t => calc[t.fn || ({ 'break-even': 'breakEven', payback: 'payback' })[t.id]];
export { TOOLS, FN };
