/* The setup guide: one place that says what to do next while a store is being set up, and how to do it.
   Home, the Dashboard card and the menu all read it, so they can't disagree. It owns no records: whether a step is done
   always comes from the setup record (fran-journey.js) and the company setup (fran-incorporate.js).
   Facts about the EIN come from irs.gov and the bank papers from sba.gov, both read on Jan 2, 2027. */
(() => { 'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const IRS = 'https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number';
const SBA = 'https://www.sba.gov/business-guide/launch-your-business/register-your-business';
const SIGNED = 'Already signed your franchise agreement in your own name? Ask your franchisor how to move it to the company.';
const PRE = ['company', 'ein', 'bank', 'lease', 'books', 'insurance', 'payroll'], OPEN = ['company', 'books', 'bank', 'payroll', 'insurance', 'lease', 'ein'];
/** Only what an owner controls gets a date. A lease, a policy or a first hire depends on the site, so those say when in words. */
const DAYS = { company: 7, ein: 14, bank: 21 };
/** The guide's step, and the part of the wallet that proves it is done. The EIN is read from the company record. */
const SLOT = { company: 'entity', bank: 'banking', lease: 'lease', insurance: 'insurance', books: 'accounting', payroll: 'payroll' };

/** What each step says. `v` holds the facts of this wallet: pre (not open yet), name, qbo and payroll (is a live connection on), drive. */
const STEPS = {
  company: (v) => v.pre && v.diy ? {
    name: 'File your company', title: 'File your company yourself', why: 'Your EIN, bank account, lease and insurance are all opened in the company’s name, so it comes first.',
    time: 'About an hour, then your state reviews it', cost: v.fee ? `Only ${v.state}’s filing fee, about ${v.fee} for an LLC` : `Only ${v.state || 'your state'}’s filing fee. Its website lists the price`,
    have: ['A company name, and a second choice in case it’s taken', 'A registered agent: a person or service with a street address in your state that accepts legal mail for the company', 'The name and share of each owner'],
    how: [`Find ${v.state || 'your state'}’s business filing office. In most states it’s the Secretary of State, and the SBA page below links to each one. Lookalike sites charge extra, so check you’re on the state’s own.`, 'Search there that your name is free, then file articles of organization for an LLC, or articles of incorporation for a corporation.', 'Write an operating agreement, or bylaws for a corporation. It says who owns what and who decides. An attorney can draft one, and your bank may ask for it.', SIGNED, 'When the state approves, add the papers here.'],
    done: 'The legal name of your company shows here.', link: ['Open the SBA’s guide to registering', SBA],
    main: ['It’s approved. Add the papers', 'company-file'], more: [['Type the details instead', 'company-type'], ...(v.closed ? [] : [['Have FranWallet file it for $297 plus the state fee', 'form']]), ['My attorney is doing it', 'invite-entity']]
  } : v.pre && v.closed ? {
    name: 'Set up your company', title: 'Set up your company', why: 'Your EIN, bank account, lease and insurance are all opened in the company’s name, so it comes first.',
    time: 'About an hour, then your state reviews it', cost: `Only ${v.state}’s filing fee`,
    have: ['A company name, and a second choice in case it’s taken', 'The name and share of each owner'],
    how: [`FranWallet’s paid filing isn’t open in ${v.state} yet, so you file with the state yourself or have an attorney do it.`, 'Every other step here works the same. We’ll show you what to file and what to add when it’s approved.', SIGNED],
    done: 'The legal name of your company shows here.',
    main: ['Show me how to file it', 'company-diy'], more: [['It’s already formed. Add the papers', 'company-file'], ['My attorney is doing it', 'invite-entity']]
  } : v.pre ? {
    name: 'Set up your company', title: 'Set up your company', why: 'Your EIN, bank account, lease and insurance are all opened in the company’s name, so it comes first.',
    time: 'About 5 minutes, then your state reviews it', cost: '$297 plus your state’s filing fee',
    have: ['A company name, and a second choice in case it’s taken', 'The name of each owner, and how much each one owns', 'A business address. Ask us if you don’t have one yet'],
    how: [...(v.brand ? [] : ['No brand chosen yet? You can wait until you’ve picked one. A franchisor or an attorney may want the company set up a certain way, and a state’s filing fee usually isn’t refunded.']), 'Answer five short pages: name, owners, taxes, addresses, review. Each choice is explained, and your answers save as you go.', 'Check the total and pay. The first year of registered agent service is included, and nothing is filed before you pay.', 'FranWallet places the filing through Northwest Registered Agent. We email you when it’s placed and again when it’s complete.', SIGNED],
    done: 'Your state approves the company. This step then marks itself done.',
    main: ['Set up my company', 'form'], more: [['It’s already formed. Add the papers', 'company-file'], ['I’ll file it myself', 'company-diy'], ['My attorney is doing it', 'invite-entity']]
  } : {
    name: 'Add your company papers', title: 'Add your company papers', why: 'The legal name, state and owners are what a bank, landlord or buyer asks for first.',
    time: 'About 2 minutes', cost: 'Free',
    have: ['Your articles of organization or incorporation', 'Your operating agreement or bylaws, if you have one', 'The EIN letter from the IRS, if it’s handy'],
    how: ['Upload a PDF or a clear photo of each one.', 'Fran reads the legal name, state, owners and EIN.', 'Check what Fran found, fix anything that’s wrong, and save.'],
    done: 'The legal name of your company shows here.',
    main: ['Upload the papers', 'company-file'], more: [['Type the details instead', 'company-type'], ['Ask my attorney to add them', 'invite-entity']]
  },
  ein: (v) => v.pre && !v.formed ? {
    name: 'Get your EIN', title: 'Get your EIN from the IRS', why: 'It’s the tax ID for your company. The bank and your payroll service will both ask for it.',
    time: 'One sitting. The number comes right away', cost: 'Free. Never pay for an EIN',
    have: ['Your state’s approval of the company', `The exact legal name${v.legal ? `: ${v.legal}` : ''}`, 'The Social Security number of the owner who applies. Type it only on irs.gov, never here'],
    how: ['Open the IRS application. In Eastern time it’s open Monday to Friday 6 a.m. to 1 a.m., Saturday 6 a.m. to 9 p.m. and Sunday 6 p.m. to midnight. If the page says it’s closed, check the notice on irs.gov for when it opens again.', 'Finish it in one go. It closes after 15 minutes without typing, and you’d start over. One owner can get one EIN a day.', 'Save the confirmation letter as a PDF, then type the number below.'],
    done: 'The EIN is saved here.', link: ['Open the IRS application', IRS], ein: true, more: [['Add the EIN letter', 'company-file']]
  } : {
    name: 'Add your EIN', title: 'Add your EIN', why: 'Your payroll, tax and loan paperwork all use this number.', time: 'About 1 minute', cost: 'Free',
    have: [v.pre ? 'Your EIN. It’s on the letter from the IRS, and whoever formed the company may have a copy' : 'Your EIN. It’s on the IRS letter, last year’s business tax return and your payroll reports'], how: ['Type the nine digits below and save. This is the company’s number, never your Social Security number.'],
    done: 'The EIN is saved here.', ein: true, more: [['Add the EIN letter instead', 'company-file'], ...(v.pre ? [['I don’t have one yet', 'ein-new']] : [])]
  },
  bank: (v) => v.pre ? {
    name: 'Open a business bank account', title: 'Open a business bank account', why: 'It keeps store money apart from yours, and every opening cost can be tracked from the first day.',
    time: 'Ask your bank if you can apply online', cost: 'Set by your bank. Ask about monthly fees',
    have: ['Your state’s approval of the company', 'Your EIN letter', 'Your operating agreement, or bylaws for a corporation. It says who owns what and who decides. No copy yet? An attorney can draft one', 'A photo ID for each owner who will sign', 'A business license, if your bank asks for one'],
    how: [`Pick a bank and open the account in the company’s exact legal name${v.legal ? `: ${v.legal}` : ''}.`, 'When it’s open, come back here and connect it. You sign in on your bank’s own screen.', 'Choose the accounts to share. FranWallet can read balances and payments. It can’t move money, and it never sees your password.'],
    done: 'A balance shows on your Finance page.',
    main: ['It’s open. Connect it', 'bank-connect'], more: [['Upload a statement instead', 'bank-file'], ['Help me choose a bank', 'bank-help']], aside: 'I’m still opening it', pick: true
  } : {
    name: 'Connect your bank', title: 'Connect your bank account', why: 'You see what’s in the bank and what moved, with the date of each balance.', time: 'About 2 minutes', cost: 'Free',
    have: ['Your online banking sign-in'], how: ['Press Connect and pick your bank. You sign in on your bank’s own screen.', 'Choose the accounts this store uses.', 'FranWallet can read balances and payments. It can’t move money, and it never sees your password.'],
    done: 'A balance shows on your Finance page.', main: ['Connect the account', 'bank-connect'], more: [['Upload a statement instead', 'bank-file']]
  },
  lease: (v) => ({
    name: v.pre ? 'Find and sign your location' : 'Add your lease', title: v.pre ? 'Find and sign your location' : 'Add your lease', when: v.pre && !v.brand ? 'After you choose a brand' : 'Start now',
    why: v.pre ? 'Rent is one of your biggest fixed costs, and the lease sets when you have to open.' : 'Rent, the end date and your renewal window in one place.',
    time: v.pre ? 'Often the longest step, so start early' : 'About 2 minutes', cost: v.pre ? 'Rent, a deposit and an attorney’s review' : 'Free to add here',
    early: v.pre && !v.brand ? 'Choose your brand first. Your franchise agreement and the franchisor’s rules decide where you can open and what space you need.' : '', have: v.pre ? ['What your franchise agreement says about territory and approving a site', 'Your franchisor’s size, parking and layout rules', 'A monthly rent you can afford. Ask your franchisor what share of sales its other owners pay in rent'] : ['The signed lease and any amendments, as a PDF or photos'],
    how: v.pre ? ['Ask your franchisor who helps with sites, and which local brokers their other owners used.', 'Look at a few spaces, then send your favorite to the franchisor. Most have to approve it before you sign.', 'Have an attorney read the lease before you sign. Sign as the company. If the landlord wants you to guarantee the rent yourself, ask the attorney about that first.', 'Once it’s signed, upload it here. Fran reads the landlord, dates and rent, and you check them.'] : ['Upload the lease.', 'Fran reads the landlord, dates and rent.', 'Check them, fix anything that’s wrong, and save.'],
    done: 'The rent and end date show here.',
    main: [v.pre ? 'It’s signed. Upload the lease' : 'Upload the lease', 'lease-file'], aside: v.pre ? 'I’m still looking' : '', more: [...(v.drive ? [['Pick it from Google Drive', 'lease-drive']] : []), ['I don’t need a space', 'no-lease']]
  }),
  insurance: (v) => ({
    name: v.pre ? 'Line up your insurance' : 'Add your insurance', title: v.pre ? 'Line up your insurance' : 'Add your insurance', when: 'Before you open',
    why: v.pre ? 'Your landlord and franchisor usually ask for proof before you open.' : 'Every policy and its end date in one place.',
    time: v.pre ? 'Allow a few days for quotes' : 'About 2 minutes', cost: v.pre ? 'Varies. Ask for two quotes' : 'Free to add here',
    have: v.pre ? ['The insurance pages of your lease and your franchise agreement', 'Your address, opening date and expected yearly sales and payroll'] : ['Your policy, or its declarations page. That’s the summary at the front'],
    how: v.pre ? ['Ask your franchisor which agents insure its other owners. They already know what the brand requires.', 'Send the agent both insurance pages and ask for a quote that meets each one. Expect liability and property cover, and workers’ compensation once you hire.', 'Ask for the certificates your landlord and franchisor need.', 'Upload the policy. Fran reads the coverage and dates, and you check them.'] : ['Upload each policy.', 'Fran reads the coverage and end date.', 'Check them, fix anything that’s wrong, and save. If Fran can’t read the file, you type the end date.'],
    done: 'The policy and its end date show on your Insurance page.',
    main: ['Upload the policy', 'insurance-file'], more: [['Type the details instead', 'insurance-type'], ['Ask my agent to add it', 'invite-insurance'], ['Help me find coverage', 'insurance-help']]
  }),
  books: (v) => ({
    name: v.pre ? 'Start your books' : 'Connect your books', title: v.pre ? 'Start your books' : 'Connect your books', when: 'Before your first sale',
    why: v.pre ? 'Start before the first sale and opening costs land in the right place.' : 'You see sales, costs and profit for each month.',
    time: v.qbo ? 'About 2 minutes once you have QuickBooks' : 'About 2 minutes', cost: v.qbo ? 'Free to connect. QuickBooks charges its own monthly price' : 'Free to add here',
    have: v.qbo ? ['Your QuickBooks Online sign-in, or your bookkeeper’s email', ...(v.pre ? ['The company’s legal name and EIN, if you’re opening a new QuickBooks account'] : [])] : ['A recent profit and loss report, as a PDF or spreadsheet'],
    how: v.qbo ? [...(v.pre ? ['Open a QuickBooks Online account in the company’s name, or ask your bookkeeper to.'] : []), 'Press Connect. You sign in on QuickBooks’ own screen and pick the company.', 'FranWallet reads the reports. It can’t change your books or pay anything.'] : ['Export a profit and loss report from the software you use.', 'Upload it here.', 'Check the months Fran found.'],
    done: v.pre && v.qbo ? 'QuickBooks shows as connected. Your first month of numbers follows once you’re spending or selling.' : 'A month of numbers shows on your Accounting page.',
    main: v.qbo ? ['Connect QuickBooks', 'books-connect'] : ['Upload a report', 'books-file'], more: [['Ask my bookkeeper to do it', 'invite-accounting'], ...(v.qbo ? [['Upload a report instead', 'books-file']] : []), ['Help me find a bookkeeper', 'books-help']]
  }),
  payroll: (v) => ({
    name: v.pre ? 'Get payroll ready' : 'Add your payroll', title: v.pre ? 'Get payroll ready' : 'Add your payroll', when: 'Before your first hire',
    why: v.pre ? 'Set it up before your first hire, so the first paycheck is on time.' : 'Labor is the biggest cost you control. This shows it next to your sales.',
    time: v.pre ? 'Start two weeks before your first payday' : 'About 2 minutes', cost: v.pre ? 'Set by your payroll service' : 'Free to add here',
    have: v.pre ? ['Your EIN and business bank account', 'The address where people will work', 'Your first payday'] : [v.payroll ? 'Your Gusto sign-in. With ADP, Paychex or another service, your latest payroll report as a CSV or Excel file' : 'Your latest payroll report, as a CSV or Excel file. No file? The totals from your last pay run'],
    how: v.pre ? ['Choose a payroll service, such as Gusto, and sign up with your EIN and bank account.', 'Ask whether it signs you up for your state’s payroll taxes, or whether you do that yourself.', v.payroll ? 'Come back here and connect it.' : 'After the first payday, add the report here.'] : v.payroll ? ['Press Connect. You sign in on Gusto’s own screen.', 'Using ADP, Paychex or another service? Choose “Add a payroll report instead” below. Add its CSV or Excel report, or type the totals from your last pay run.', 'FranWallet reads the totals. It can’t run or change payroll.'] : ['Download the latest payroll report as a CSV or Excel file from the service you use.', 'Add it here. Fran finds the pay dates, wages and employer taxes, and you check them.', 'No file? Type the totals from your last pay run in the same place.'],
    done: v.pre ? 'Your labor cost shows on your Payroll page, after the first payday.' : 'Your labor cost shows on your Payroll page.',
    main: v.payroll ? ['Connect Gusto', 'payroll-connect'] : ['Add a payroll report', 'payroll-file'], more: [...(v.payroll ? [['Add a payroll report instead', 'payroll-file']] : []), ['Ask my payroll provider to do it', 'invite-payroll'], ['Help me set up payroll', 'payroll-help']]
  })
};
const LABEL = { done: 'Done', none: 'Not needed', wait: 'Opens when your state approves the company', later: 'Set aside', invited: 'With someone you invited', requested: 'You asked for help with this', started: 'Started', working: 'You’re working on it', exploring: 'Started', drafted: 'Started', diy: 'You’re filing it yourself' };
/** Steps that are waiting on someone else, or that the owner set aside, don't come up as the next one. */
const PARKED = ['done', 'none', 'wait', 'later', 'working', 'invited', 'requested'];

/** Finished, or not needed for this business. Both count toward a finished setup. */
const settled = (s) => s.state === 'done' || s.state === 'none';

/** Every step with its state, in order. `f` is the company setup's own status, `status(slot)` comes from the setup record. */
function plan({ pre, status, ein, f, formed = false, legal = '', qbo = true, payroll = false, drive = false, brand = true, state: place = '', fee = '', closed = false, began = Date.now(), now = Date.now() }) {
  const filing = !!(f && f.withTeam), v = { pre, formed, legal, qbo, payroll, drive, brand, state: place, fee, closed, diy: status('entity') === 'diy' }, company = status('entity') === 'saved' && !filing;
  return (pre ? PRE : OPEN).map((id) => {
    let state = id === 'ein' ? (ein ? 'done' : 'todo') : status(SLOT[id]);if (state === 'saved') state = 'done';if (state === 'empty') state = 'todo';
    // "I'm still opening it" and "I'm still looking" are real progress: the step keeps its place and date, and the next one comes up.
    if (pre && state === 'exploring' && ['bank', 'lease'].includes(id)) state = 'working';
    // "Later" to the company during signup means not this minute. Everything else needs it, so it stays the next step.
    if (id === 'company' && !company) state = filing ? 'filing' : ['done', 'later'].includes(state) ? (state === 'done' ? 'started' : 'todo') : state;
    if (pre && !company && (id === 'ein' || id === 'bank') && state !== 'done' && (filing || PARKED.includes(status('entity'))) && status('entity') !== 'later') state = 'wait';
    const s = { id, state, ...STEPS[id](v) };
    if (pre && DAYS[id] && !['later', 'none'].includes(s.state)) { s.by = began + DAYS[id] * 864e5;s.past = s.by < now - 864e5; }
    if (!pre || s.state === 'none') delete s.when;
    if (id === 'company' && f && (f.unfinished && !v.diy || filing) && state !== 'done') Object.assign(s, { title: f.title, why: f.sub, main: [f.action, 'form'], own: true });
    return s;
  });
}
const next = (steps) => steps.find((s) => !PARKED.includes(s.state) && s.state !== 'filing') || null;
const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const note = (s, isNext) => s.state === 'filing' ? 'With the filing team' : isNext ? 'Up next' : s.state === 'diy' && s.id !== 'company' ? 'Started' : LABEL[s.state] || '';

// ---------- pages ----------
const B = (a, label, cls = '', extra = '') => `<button type="button" class="fhm-btn ${cls}" data-g="${a}" ${extra}>${label}</button>`;
const row = (s, n, isNext) => `<li data-state="${s.state}"${isNext ? ' data-next' : ''}><button type="button" data-g="open" data-id="${s.id}"><i aria-hidden="true">${s.state === 'done' ? '✓' : s.state === 'none' ? '–' : n}</i><span><b>${E(s.name)}</b>${note(s, isNext) ? `<small>${E(note(s, isNext))}</small>` : ''}</span>${s.state === 'none' ? '' : s.by && s.state !== 'done' ? `<em>${s.past ? 'Any time now' : 'By ' + day(s.by)}</em>` : s.when && s.state !== 'done' ? `<em>${E(s.when)}</em>` : ''}</button></li>`;
/** Home while a store is being set up: the next step, then all of them in order. */
function homeHtml({ name, pre, steps, extras = [], waiting = [] }) {
  const n = next(steps), done = steps.filter(settled).length, filing = steps.find((s) => s.state === 'filing');
  const going = steps.filter((s) => s.state === 'working'), names = (l) => l.map((s) => s.name.charAt(0).toLowerCase() + s.name.slice(1) + (s.by && !s.past ? ', by ' + day(s.by) : '')).join('; ');
  const lead = n ? `<h1 tabindex="-1">${E(n.own ? n.title : done || filing ? 'Next: ' + n.title.charAt(0).toLowerCase() + n.title.slice(1) : 'Start here: ' + n.title.charAt(0).toLowerCase() + n.title.slice(1))}</h1><p>${E(n.why)}</p>${n.own ? '' : `<dl class="fg-facts"><div><dt>Time</dt><dd>${E(n.time)}</dd></div><div><dt>Cost</dt><dd>${E(n.cost)}</dd></div></dl>`}<div class="fhm-acts">${n.own ? B('do', E(n.main[0]), 'fhm-go', `data-do="${n.main[1]}" data-id="${n.id}"`) : B('open', 'Show me how', 'fhm-go', `data-id="${n.id}"`)}</div>`
    : `<h1 tabindex="-1">${done === steps.length ? 'Your setup is done' : going.length ? 'Keep going on what you’ve started' : 'Nothing needs you right now'}</h1><p>${done === steps.length ? 'Every step is in. Home changes to your daily list from here.' : going.length ? `Under way: ${E(names(going))}. Open a step when it’s finished, or to see what to do next. The list shows when to start the others.` : 'What’s left is set aside or with someone else. Open a step to finish it.'}</p>${going.length ? `<div class="fhm-acts">${going.map((s, k) => B('open', E(s.name), k ? '' : 'fhm-go', `data-id="${s.id}"`)).join('')}</div>` : ''}`;
  return `<div class="fhm fg ph-no-capture"><div class="fg-two"><section class="fg-lead" aria-label="Your next step"><p class="fg-where">${E(name)}</p>${lead}${filing && n !== filing ? `<p class="fg-filing"><b>${E(filing.title)}.</b> ${E(filing.why)} ${B('do', E(filing.main[0]), 'plain', 'data-do="form" data-id="company"')}</p>` : ''}</section>
    <section aria-labelledby="fg-steps"><h2 id="fg-steps">${pre ? 'Get the business ready' : 'Your setup'}, ${done} of ${steps.length} done</h2><ol class="fg-steps">${steps.map((s, i) => row(s, i + 1, s === n)).join('')}</ol>${pre ? '<p class="fhm-quiet">These dates are a guide and move with your state. Your franchisor’s opening schedule covers training, equipment and build-out, and your city covers permits.</p>' : ''}</section></div>
    ${waiting.length ? `<section class="fg-more" aria-labelledby="fg-wait"><h2 id="fg-wait">Also waiting for you</h2><ul class="fhm-list">${waiting.slice(0, 3).map((s) => `<li><button type="button" data-h="start" data-id="${E(s.id)}"><b>${E(s.title)}</b><small class="${s.late ? 'late' : ''}">${E(s.why)}</small></button></li>`).join('')}</ul></section>` : ''}
    <section class="fg-more" aria-labelledby="fg-any"><h2 id="fg-any">Any time</h2><ul class="fhm-list">${extras.map((x) => `<li><button type="button" data-g="do" data-do="${x.do}"><b>${E(x.title)}</b><small>${E(x.why)}</small></button></li>`).join('')}</ul></section></div>`;
}
/** Where a step stands when something has been done but it isn't finished. */
const SOFAR = { working: 'You’re working on this one. It keeps its place here until it’s done.', started: 'You’ve started this one. “Done when” below says what finishes it.', invited: 'You invited someone to do this. It’s done when their part is in. You can still do it yourself.', requested: 'You asked the FranWallet team about this. The conversation is under Support, in All pages.' };
/** Where a finished step shows up in the wallet. */
/** A named bank for an owner who has none yet. Fees were read on each bank's own site on the date shown; nobody pays FranWallet for these. */
const PICKS = { yes: ['Chase Business Complete Checking', '$15 a month, or $0 when you keep $2,000 in it. You can deposit up to $5,000 in cash each statement period at a branch with no fee.', 'https://www.chase.com/business/banking/checking/business-complete-checking', 'See it at Chase', 'chase.com'], no: ['Relay business checking', '$0 a month with no minimum balance. It’s online only, with no branches, and you can open extra accounts to set money aside for payroll and taxes. Relay is a financial technology company, not a bank. Its banking is through Thread Bank, Member FDIC.', 'https://relayfi.com/pricing', 'See it at Relay', 'relayfi.com'] };
const pickHtml = (cash) => { const p = PICKS[cash], opt = (v, l) => `<button type="button" class="fhm-btn" data-g="cash" data-v="${v}" aria-pressed="${cash === v}">${l}</button>`;return `<section class="fg-pick" aria-labelledby="fg-pick-h"><h2 id="fg-pick-h">No bank yet? Will the store take cash?</h2><div class="fhm-acts">${opt('yes', 'Yes, we’ll deposit cash')}${opt('no', 'No, cards only')}</div>${p ? `<div class="fg-picked" role="status"><p><b>A good fit: ${p[0]}.</b> ${p[1]}</p><p class="fhm-quiet">Fees read on ${p[4]} on January 1, 2027. Check them before you apply. Any bank works with FranWallet, and nobody pays us for this suggestion.</p><a class="fhm-btn" href="${p[2]}" target="_blank" rel="noopener noreferrer">${p[3]}<span class="fg-sr"> (new tab)</span></a><p><b>For a card: Chase Ink Business Unlimited.</b> No annual fee, and 1.5% back on every purchase. You can pay it from any bank account and connect it to FranWallet to track spending. If you don’t bank with Chase, check how the cash back is paid out before you apply. Read on chase.com on January 1, 2027. Nobody pays us for this either.</p><a class="fhm-btn" href="https://creditcards.chase.com/business-credit-cards/ink/unlimited" target="_blank" rel="noopener noreferrer">See the card at Chase<span class="fg-sr"> (new tab)</span></a></div>` : ''}</section>`; };
const SEE = { company: ['Open the company record', 'entity'], bank: ['See my balance', 'banking'], lease: ['See the lease', 'company'], insurance: ['See my policies', 'insurance'], books: ['See my numbers', 'books'], payroll: ['See my labor cost', 'payroll'] };
/** One step on its own page: what it is, what to have ready, how to do it, and how you know it's done. */
function stepHtml(s, steps, ui = {}) {
  const after = next(steps.filter((o) => o !== s)), at = steps.indexOf(s), company = steps.find((o) => o.id === 'company'), early = s.state !== 'done' && ['ein', 'bank'].includes(s.id) && s.by && company.state !== 'done';
  const go = s.ein ? `<form class="fg-ein" data-g-form="ein" novalidate><label for="fg-ein">Your EIN</label><div><input id="fg-ein" name="ein" type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="12-3456789"${ui.problem ? ' aria-invalid="true" aria-describedby="fg-problem"' : ''}><button class="fhm-btn ${s.link ? '' : 'fhm-go'}"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Saving…' : 'Save EIN'}</button></div></form>` : B('do', E(s.main[0]), early ? '' : 'fhm-go', `data-do="${s.main[1]}" data-id="${s.id}"`);
  // Most of these steps take weeks, so "I'm still on it" sits next to the button for when it's finished.
  const aside = s.aside && !['later', 'working'].includes(s.state) ? B('later', E(s.aside), '', `data-id="${s.id}"`) : '';
  const list = (tag, items) => `<${tag}>${items.map((t) => `<li>${E(t)}</li>`).join('')}</${tag}>`;
  return `<div class="fhm fg ph-no-capture"><div class="fg-page">${B('home', ui.daily ? '‹ Home' : '‹ All steps', 'plain')}<h1 tabindex="-1">${E(s.title)}</h1><p class="fg-why">${E(s.why)}</p>
    ${s.state === 'done' ? `<p class="fg-done" role="status"><b>✓ Done.</b> ${s.id === 'ein' && ui.tail ? `The EIN ending in ${E(ui.tail)} is saved.` : s.id === 'company' ? 'If owners or papers are still missing, the company record shows which.' : 'This is saved in your wallet.'}</p>${after ? `<div class="fhm-acts">${B('open', 'Next: ' + E(after.name), 'fhm-go', `data-id="${after.id}"`)}${SEE[s.id] ? B('do', E(SEE[s.id][0]), '', `data-do="see" data-id="${s.id}"`) : ''}${s.ein ? '' : B('do', 'Add another file', '', `data-do="${s.id}-file" data-id="${s.id}"`)}</div>` : `<div class="fhm-acts">${B('home', 'See where everything stands', 'fhm-go')}</div>`}` : s.state === 'none' ? `<p class="fg-done" role="status"><b>Not needed.</b> You said this business doesn’t need a leased space, so this counts as settled.</p><div class="fhm-acts">${after ? B('open', 'Next: ' + E(after.name), 'fhm-go', `data-id="${after.id}"`) : ''}${B('again', 'I do need a space', '', `data-id="${s.id}"`)}</div>` : s.state === 'filing' ? `<div class="fhm-acts">${go}</div>` : `
    ${early ? `<p class="fg-early">You need your state’s approval first. ${company.state === 'filing' ? 'We’ll email you when it comes.' : B('open', 'Go to company setup', 'fhm-go', 'data-id="company"')}</p>` : ''}
    ${s.early ? `<p class="fg-early">${E(s.early)}</p>` : ''}
    ${SOFAR[s.state] ? `<p class="fg-early" role="status">${SOFAR[s.state]}</p>` : ''}
    <dl class="fg-facts"><div><dt>Time</dt><dd>${E(s.time)}</dd></div><div><dt>Cost</dt><dd>${E(s.cost)}</dd></div>${s.by && !s.past ? `<div><dt>Aim for</dt><dd>${day(s.by)}</dd></div>` : ''}</dl>
    ${s.pick ? pickHtml(ui.cash) : ''}
    <div class="fg-how"><section><h2>Have ready</h2>${list('ul', s.have)}</section><section><h2>How to do it</h2>${list('ol', s.how)}${s.link ? `<a class="fhm-btn ${early || s.main ? '' : 'fhm-go'}" href="${s.link[1]}" target="_blank" rel="noopener noreferrer">${E(s.link[0])}<span class="fg-sr"> (new tab)</span></a>` : ''}</section></div>
    <div class="fg-go">${aside ? `<div class="fhm-acts">${go}${aside}</div>` : go}${ui.problem ? `<p class="late" id="fg-problem" role="alert">${E(ui.problem)}</p>` : ''}<p class="fhm-quiet"><b>Done when:</b> ${E(s.done)}</p></div>
    <div class="fg-other"><h2>Other ways</h2><div class="fhm-acts">${s.more.map(([l, a]) => B('do', E(l), '', `data-do="${a}" data-id="${s.id}"`)).join('')}${s.ein || s.id === 'company' || aside ? '' : ['later', 'working'].includes(s.state) ? B('again', s.state === 'later' ? 'Put it back on my list' : 'Make it my next step again', '', `data-id="${s.id}"`) : B('later', E(s.aside || 'Set it aside for now'), '', `data-id="${s.id}"`)}</div></div>`}
    <p class="fhm-quiet fg-help">Stuck on step ${at + 1}? ${B('do', 'Message the FranWallet team', 'plain', `data-do="message" data-id="${s.id}"`)}</p></div></div>`;
}
/** A note for a partner, written from where the steps really stand. */
const shareText = (name, steps) => { const low = (s) => s.name.charAt(0).toLowerCase() + s.name.slice(1), done = steps.filter((s) => s.state === 'done').map(low), going = steps.filter((s) => s.state === 'working').map(low), left = steps.filter((s) => !settled(s) && s.state !== 'working').map((s) => low(s) + (s.by && !s.past ? ' by ' + day(s.by) : ''));return `I’m setting up ${name} in FranWallet.${done.length ? ' Done so far: ' + done.join(', ') + '.' : ''}${going.length ? ' Under way: ' + going.join(', ') + '.' : ''}${left.length ? ' Still to do: ' + left.join(', ') + '.' : ''} Tell me what I’ve missed.`; };
const partnerHtml = (text, invited) => `<div class="fhm fg ph-no-capture"><div class="fg-page">${B('home', '‹ All steps', 'plain')}<h1 tabindex="-1">${invited ? 'Your business partner' : 'Bring in your business partner'}</h1><p class="fg-why">A partner sees this wallet and can work on the same steps. They can change records, connections and who has access. They don’t see any other wallet you own, and adding them here doesn’t make them an owner of the company.</p>${invited ? '<p class="fg-done" role="status"><b>✓ Partner added.</b> They get in when they sign in with the email you typed.</p>' : ''}<div class="fg-how"><section><h2>Have ready</h2><ul><li>The email they’ll sign in with</li></ul></section><section><h2>How to do it</h2><ol><li>Type their email and press Add partner.</li><li>Email the invitation from here, or copy the link and text it.</li><li>They sign in with that same email.</li></ol></section></div><div class="fg-go">${B('do', invited ? 'Add another partner' : 'Add my partner', 'fhm-go', 'data-do="team"')}</div>${text ? `<div class="fg-other"><h2>A note you can send them</h2><p class="fg-note">${E(text)}</p><div class="fhm-acts">${B('copy', 'Copy the note')}</div><p role="status" class="fhm-quiet" data-g-said></p></div>` : ''}</div></div>`;

const core = { PRE, OPEN, STEPS, plan, next, homeHtml, stepHtml, partnerHtml, shareText };
if (typeof document === 'undefined' || !document.addEventListener) { window.FranGuide = { core };return; }

// ---------- this wallet ----------
const J = () => window.FRAN_JOURNEY, H = () => window.FRAN_HUB, A = () => window.FRAN_SETUP_ACTIONS, F = () => window.FranFormation;
const ui = { at: null, problem: '', busy: false, wallet: null };let draft = '';
/** What this wallet's state charges to file an LLC, from the public price table, and whether FranWallet's paid filing is open there. Empty until it has loaded. */
let table = null;
function prices(code) {
  if (!table) { table = {};fetch('/formation-prices.json').then((r) => r.ok ? r.json() : null).then((d) => { if (d?.states) { table = d.states;if (here() && !document.activeElement?.matches?.('#fg-ein')) paint(); } }).catch(() => {}); }
  const state = J()?.stateName?.(code) || '', row = table[state], total = Number(String(row?.llc || '').replace(/[$,]/g, ''));
  return { state, fee: total > 297 ? '$' + (total - 297).toLocaleString('en-US') : '', closed: !!state && Object.keys(table).length > 0 && !row };
}
const metric = (n, p) => { try { window.posthog?.capture(n, p); } catch { /* counting is optional */ } };
const mine = () => (typeof WALLETS === 'undefined' ? [] : WALLETS).filter((w) => !w.access_role && !w.team_role && !['holding', 'management'].includes(w.wallet_type));
const entity = (i) => (i.life?.records || []).find((r) => r.kind === 'entity')?.data || {};
/** The wallet on screen, when its owner can set it up. Null for a parent company, a closed store, or someone with limited access. */
function here() {
  const i = J()?.info?.(), w = i?.wallet;if (!w || !i.owned || !i.profile || !i.life || (typeof WALLET_ID !== 'undefined' && WALLET_ID !== w.id) || ['holding', 'management'].includes(w.wallet_type) || ['closed', 'sold'].includes(entity(i).operating_status)) return null;
  if (ui.wallet !== w.id) { Object.assign(ui, { at: null, problem: '', busy: false, newEin: false, cash: '', wallet: w.id });draft = ''; }
  return i;
}
function steps(i = here()) {
  if (!i) return [];const e = entity(i), f = F()?.status?.(), t = new Date(i.wallet.created_at || Date.now()).getTime();
  return plan({ pre: i.pre, formed: i.formed && !ui.newEin, status: i.status, ein: !!e.ein, f: f && f.walletId === i.wallet.id ? f : null, legal: f?.unfinished ? '' : e.name || '', qbo: H()?.qboLive?.() !== false, payroll: A()?.connectorHealth?.('payroll')?.state !== 'manual', drive: !!J().driveOn?.(), brand: !!i.wallet.brand, ...prices(i.wallet.state), began: Number.isFinite(t) ? t : Date.now() });
}
/** The guide leads Home for a store that isn't open yet, and for a new owner whose open store has little in it. Someone with three or more stores keeps the everyday Home. */
const small = () => mine().length <= 2;
function active() { const i = here();if (!i) return false;const s = steps(i), left = s.some((x) => !settled(x));return left && (i.pre || small() && (s.filter(settled).length < 4 || s.some((x) => x.state === 'filing' || x.own))); }
const extras = (i) => [{ do: 'plan', title: window.FranBizPlan?.saved?.() ? 'Open your business plan' : i.pre ? 'Build your opening plan' : 'Start your business plan', why: i.pre ? 'What it costs to open and how you’ll pay for it. Lenders ask for this.' : 'Your targets, next to your real numbers.' }, i.people === 'inv' ? { do: 'partner', title: 'Your business partner is added', why: 'Add someone else, or copy a note that says where things stand.' } : { do: 'partner', title: 'Bring in a business partner', why: 'They see this wallet and work on the same steps.' }, ...(i.pre ? [{ do: 'sample', title: 'See a store that’s up and running', why: 'A sample with made-up figures. Opens in a new tab.' }] : [{ do: 'fran', title: 'Add everything at once', why: 'Drop in a folder of files and Fran sorts them.' }])];
/** Home's page while setup leads, or null when the everyday Home should show. A step that was opened stays open until the person leaves it. */
function html(waiting = []) {
  const i = here();if (!i) return null;const list = steps(i), s = list.find((x) => x.id === ui.at);
  if (s) return stepHtml(s, list, { ...ui, daily: !active(), tail: String(entity(i).ein || '').slice(-4) });
  if (ui.at === 'partner') return partnerHtml(i.pre ? shareText(i.wallet.name, list) : '', i.people === 'inv');
  return active() || ui.at === 'steps' ? homeHtml({ name: i.wallet.name, pre: i.pre, steps: list, extras: extras(i), waiting }) : null;
}
/** What is still to set up, for the everyday Home: same steps, same order, same words. */
const jobs = () => { const i = here();if (!i || !small() && !i.pre) return null;return steps(i).filter((s) => !['done', 'none', 'wait', 'invited', 'requested', 'working', 'filing'].includes(s.state)).map((s, n) => ({ id: 'setup-' + s.id, rank: (s.state === 'later' ? 12 : 45) - n, title: s.title, why: s.state === 'later' ? 'Set aside. Pick it up any time' : s.time, say: s.why, act: 'Show me how', read: `Not in ${i.wallet.name} yet`, run: () => open(s.id) })); };
const first = () => next(steps());

const DO = {
  steps: () => open('steps'),
  form: () => { if (J()?.info?.()?.status('entity') === 'diy') J().choose('entity', null);F()?.open?.({ path: 'new' }); }, 'company-diy': () => { J()?.choose?.('entity', 'diy');paint(true); }, 'company-type': () => F()?.open?.({ path: 'existing' }), 'company-file': () => J().run('entity', 'file'),
  'bank-connect': () => H()?.perform?.('banking', 'connect', 'bank'), 'bank-file': () => J().run('banking', 'file'), 'bank-help': () => H()?.perform?.('banking', 'help'),
  'lease-file': () => J().run('lease', 'file'), 'lease-drive': () => H()?.perform?.('lease', 'drive'), 'no-lease': () => { J()?.choose?.('lease', 'none');home(); },
  'insurance-file': () => J().run('insurance', 'file'), 'insurance-type': () => J().run('insurance', 'type'), 'insurance-help': () => H()?.perform?.('insurance', 'help'),
  'books-connect': () => J().run('accounting', 'connect'), 'books-file': () => J().run('accounting', 'file'), 'books-help': () => H()?.perform?.('books', 'help'),
  'payroll-connect': () => H()?.perform?.('payroll', 'connect', 'payroll'), 'payroll-file': () => J().run('payroll', 'file'), 'payroll-help': () => H()?.perform?.('payroll', 'help'),
  'invite-entity': () => J().run('entity', 'invite'), 'invite-accounting': () => J().run('accounting', 'invite'), 'invite-payroll': () => J().run('payroll', 'invite'), 'invite-insurance': () => J().run('insurance', 'invite'),
  see: (id) => window.switchTab(SEE[id][1]), 'ein-new': () => { ui.newEin = true;paint(true); },
  plan: () => window.switchTab('bizplan'), partner: () => open('partner'), fran: () => J()?.run?.('all'), sample: () => window.open('/?demo=1', '_blank', 'noopener'),
  team: () => J().run('partner'),
  message: (id) => { const s = steps().find((x) => x.id === id);window.dispatchEvent(new CustomEvent('fran:service-message', { detail: { service: 'support', note: `I’m setting up ${here()?.wallet.name || 'my wallet'} and I’m stuck on “${s?.title || 'setup'}”. ` } })); }
};
const paint = (move) => window.FranHome?.repaint?.(move);
/** Each step is its own place in the browser's history, so the Back button goes back one step and not out of the wallet. */
const step = (id) => { try { if ((history.state?.fg || null) !== id) history.pushState({ fg: id }, ''); } catch { /* Back still works as it did */ } };
function home() { Object.assign(ui, { at: null, problem: '' });paint(true);step(null); }
function open(id) { Object.assign(ui, { at: id, problem: '' });draft = '';metric('guide_step_opened', { step: id });window.FranHome?.away?.(null);window.switchTab('home');paint(true);step(id); }
async function saveEin() {
  const raw = draft.trim();if (ui.busy) return;
  if (!/^\d{2}-?\d{7}$/.test(raw)) { ui.problem = 'Enter the nine digits from your IRS letter, like 12-3456789.';return paint(); }
  ui.busy = true;ui.problem = '';paint();
  try { await window.FranLifecycleUI.saveEntity({ ein: raw.replace(/^(\d{2})-?(\d{7})$/, '$1-$2') });draft = '';metric('guide_ein_saved', {}); } catch (e) { ui.problem = 'Your EIN wasn’t saved. ' + (e.message || 'Please try again.'); }
  ui.busy = false;paint(!ui.problem);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.fg [data-g]');if (!b) return;const { g, id } = b.dataset;
  if (g === 'home') return home();if (g === 'open') return open(id);if (g === 'cash') { ui.cash = b.dataset.v;metric('guide_bank_pick', { cash: ui.cash });paint();return document.querySelector('.fg-picked')?.scrollIntoView({ block: 'nearest' }); }if (g === 'later' || g === 'again') { J()?.choose?.(SLOT[id], g === 'later' ? steps().find((s) => s.id === id)?.aside ? 'exploring' : 'later' : null);return g === 'later' ? home() : paint(); }
  if (g === 'copy') { const said = document.querySelector('[data-g-said]');try { await navigator.clipboard.writeText(document.querySelector('.fg-note').textContent);said.textContent = 'Copied. Paste it into a text or email.'; } catch { said.textContent = 'Copying didn’t work. Select the note above instead.'; }return; }
  const a = b.dataset.do, s = steps().find((x) => x.id === id);metric('guide_action', { action: a });
  /* The way back sits on top of whichever page this leads to. Jobs done in Fran's own window come back here by themselves. */
  if (/^(form|company-type|see|.*-help|bank-connect|lease-drive|payroll-connect|plan|message)$/.test(a)) window.FranHome?.away?.(s ? s.name : 'your setup');
  await DO[a]?.(id);if (window.FranHome?.repaint) paint();
});
addEventListener('popstate', (e) => { if (!here()) return;document.querySelector('dialog.fj[open]')?.close();ui.at = e.state?.fg || null;ui.problem = '';if (document.querySelector('#page-home.active')) paint(true); });
/* A page elsewhere in the wallet can offer the same job this guide does, such as adding a policy. */
document.addEventListener('click', (e) => { const b = e.target.closest('[data-guide-do]');if (b && here()) DO[b.dataset.guideDo]?.(); });
document.addEventListener('submit', (e) => { if (e.target.closest('.fg [data-g-form]')) { e.preventDefault();saveEin(); } });
document.addEventListener('input', (e) => { if (e.target.id === 'fg-ein') draft = e.target.value; });
/** After Home redraws, what was typed and where the cursor was are put back. */
const keep = (host, was) => { const el = host.querySelector('#fg-ein');if (!el) return;el.value = draft;if (was) { el.focus();el.setSelectionRange(was, was); } };
/** A new owner's menu. It stays the same from the first step to the last, so nothing moves while they learn where things are.
    Every other page is under All pages, and each finished step has a button to the page it filled. */
function menu() {
  const i = mine().length === 1 ? here() : null;if (!i) return null;
  if (!i.pre) return [...window.FranMenu.DAILY.filter((k) => !['now', 'today', 'capital'].includes(k) || steps(i).every(settled)), 'company', 'documents'];
  return steps(i).every(settled) ? [...window.FranMenu.DAILY, 'plan', 'company', 'documents'] : ['home', 'plan', 'company', 'documents', 'settings'];
}
/** How far along, in the same count Home shows. */
const count = () => { const i = here();if (!i || !i.pre && !small()) return null;const s = steps(i);return { done: s.filter(settled).length, of: s.length }; };
window.FranGuide = { core, count, active, html, jobs, first, open, menu, keep, reset: () => { ui.at = null;ui.problem = ''; }, at: () => ui.at };
})();
