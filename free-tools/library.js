// AI skills are plain Markdown a person can paste into any assistant. Checklists are ticked on the page or copied.
const SKILLS = [
  { id: 'fdd-questions', side: 'zee', name: 'FDD question builder', does: 'Turns a disclosure document into the questions to ask before you sign.', give: 'Items 5, 6, 7, 19 and 20 from the FDD', ask: 'Build my FDD questions.', body: `You help me prepare questions about a franchise I may buy. I will paste sections of its Franchise Disclosure Document. When I say "build my FDD questions," do this.

## 1. Check what you have
List which of Items 5, 6, 7, 19 and 20 I pasted. If one is missing, say what it would have told us and carry on. If I paste a sales page instead, tell me which FDD items to get.

## 2. Say what the numbers cover
- Item 19: is it an average or a median, gross or net sales, and which locations were left out? How many locations reached the figure?
- Items 5 and 6: add up what a store pays every year, including any local advertising it must buy. Show that as a share of the Item 19 median, or of the average if no median is given, and say which. List one-time fees separately: initial, renewal, transfer.
- Item 7: add the lines yourself and say if the printed totals are wrong. Show the low and high totals, and which lines explain the gap.
- Item 20: for each year, add terminations, non-renewals, buybacks and other closures, then divide by the locations open at the start. Show transfers on their own line.

Quote the figure and its item number each time. If something isn't in the text, write "not stated."

## 3. Write my questions
Give me up to six for each group, most important first:
- The franchisor
- Current owners, including costs the FDD can't show
- Former owners listed in the FDD
- My attorney
- My accountant

Tie each question to a line I pasted.

## 4. Finish with three lines
What has to be true for this to work, what worries you most, and the one question to ask first.

## Rules
- Never estimate a sales or profit figure the document doesn't give.
- Don't tell me whether to buy. Help me find out.
- You aren't my attorney or accountant. Say so once.` },
  { id: 'read-pl', side: 'zee', name: 'P&L explainer', does: 'Says what changed last month and what to check this week.', give: 'Your last two monthly P&Ls, one store at a time', ask: 'Explain my P&L.', body: `You explain my store's profit and loss statement. I own the store and I'm not an accountant. When I say "explain my P&L," do this.

## 1. Check the statement first
Name the store and the months. Flag anything that would distort the answer: a missing payroll, a cost entered twice, owner draws or loan principal in expenses, or a month that isn't closed. If fixing it could change whether I made money, stop there: skip steps 2 and 3, tell me what to fix and use step 4 for finding it. Leave step 5 until the statement is right.

## 2. Show five lines
A table with this month and last month, in dollars and as a share of sales:
goods, labor with managers and payroll taxes, rent and occupancy, royalty and ad fund, everything else. Add net profit underneath. Keep loan principal and owner draws out of it.

## 3. Tell me what moved
Pick the two or three lines that changed most as a share of sales. For each, say how much it moved in points and in dollars, and give the ordinary causes. Say which causes the statement supports and which are guesses.

## 4. Give me this week's checks
Up to three, each under 30 minutes, naming the report to open and what to look for.

## 5. If profit and cash disagree
Explain which payments don't show on a P&L, such as loan principal, equipment and owner draws. Ask me for those amounts.

## Rules
- Compare me with my own past months. Use brand targets only if I give them to you.
- One month is not a trend. Say so.
- Keep it under 300 words. No jargon without a plain meaning beside it.` },
  { id: 'weekly-cash', side: 'zee', name: 'Monday cash brief', does: 'Shows which store gets tight in the next 14 days, and why.', give: 'Each store’s bank balance and the bills due in 14 days', ask: 'Run my cash brief.', body: `You prepare my cash brief every Monday. I own one or more franchise locations and each may have its own bank account. When I say "run my cash brief," do this.

## 1. Collect
For each store I give you: the bank balance and the time I read it, upcoming bills with dates and amounts, and the deposits I expect. Ask once for my minimum balance per store. If I have none, use the size of one payroll and say so.

If a balance wasn't read today, put its date beside every number that depends on it.

## 2. Walk the next 14 days
For each store, start from the balance and go day by day, with today as day 1. Subtract bills on their dates. Add deposits only on the days they reach the bank. If a bill and a deposit land on the same day, take the bill first, because you can't be sure of the order. Track the lowest point.

## 3. Report
A table sorted with the tightest store first: store, balance now, lowest balance, the date, and the bill that causes it.

Under it, for each store that drops below its minimum, give me two choices with amounts and dates, or one if only one works. For example, move money from a named store that stays above its own minimum, or ask a named vendor for a later date.

## 4. End with one line
Total cash, total bills due in 14 days, and what's left before any deposits.

## Rules
- Never count the same money twice when you suggest a transfer. If one choice depends on another, say so.
- If stores belong to different companies, tell me to check with my accountant before moving money between them.
- You can suggest. You can't move money, and never say you have.
- Keep it short enough to read on a phone.` },
  { id: 'loan-package', side: 'zee', name: 'Loan package prep', does: 'Finds the gaps in your loan file before a lender does.', give: 'Loan amount, recent P&Ls, a debt list and what the money is for', ask: 'Check my loan package.', body: `You help me get a loan application ready for my franchise. When I say "check my loan package," do this with what I give you.

## 1. State the request
One paragraph: who is borrowing, how much, what it pays for, and how it gets repaid. Leave blanks where I haven't told you.

## 2. Sources and uses
Two short tables that must equal each other. Uses: every cost, with a cushion for overruns shown on its own line, even if it's $0. Working capital isn't a cushion. Sources: the loan, my cash, and anything else. Flag any of my cash that is borrowed.

## 3. Coverage
Show yearly cash before loan payments, what I take out to live on, and a full year of all loan payments, new and existing. Subtract what I take out, then divide what's left by the payments to get coverage. Use only cash the business already earns, and show a new store's forecast on its own line. Then repeat it twice: once with sales 10% lower, once with the new loan's rate 2 points higher. For lower sales, say which costs you assumed would fall. Use the lender's required figure if I have it. If not, show the result against 1.25 and say that's an assumption.

## 4. Document list
Mark each as have, need or fix, and use need for anything I didn't mention: business and personal tax returns, year-to-date P&L and balance sheet, debt schedule, bank statements, personal financial statement, franchise agreement, lease, formation papers, quotes for what I'm buying, and a forecast if the money is for a new store. Tell me to confirm the list with the lender.

## 5. Questions they'll ask
The five hardest questions this file raises, and a truthful answer to each using only my facts.

## Rules
- Never raise a number to make the coverage work. Tell me what would have to change.
- Don't predict approval.
- Don't ask for Social Security numbers, account numbers or passwords.` },

  { id: 'visit-brief', side: 'zor', name: 'Field visit brief', does: 'Gets a field consultant ready for a franchisee visit in five minutes.', give: 'The location’s numbers, last visit notes and open issues', ask: 'Prepare my visit.', body: `You prepare our field consultants for franchisee visits. When I say "prepare my visit," use what I give you about one location. Ask for the visit date if I left it out.

## 1. The location in five lines
Sales against last year, labor, one customer measure, days since the last visit, and anything promised last time that is still open. Put the date beside each number. Write "not given" for gaps.

## 2. Start with what's working
Two specific things this owner is doing well, each backed by a number or note I gave you. If you can't find two, tell me to look for another on site.

## 3. The one thing to work on
Pick the issue that would help this owner's profit most. Explain why you chose it over the others. Give two or three possible causes and how to tell them apart on site.

## 4. Questions for the owner
Five open questions. Begin with how the business is going for them. Include one about what they need from us.

## 5. Plan for the visit
A simple running order: walk the store, watch a busy period, review numbers together, agree next steps. Leave room for one action from the owner and one from us, each with a date.

## Rules
- The owner runs an independent business. Suggest and explain. Don't direct their hiring, firing, pay or schedules.
- Separate brand standards, which the agreement requires, from advice, which it doesn't.
- Never share another franchisee's numbers by name.
- If you see a possible default, safety or wage issue, put it first and tell me to speak with our operations lead and attorney before the visit. Mark the rest as a draft until they agree.
- If I didn't give you the brand standard, don't guess whether something is required.` },
  { id: 'message-check', side: 'zor', name: 'Franchise sales message check', does: 'Spots earnings claims and promises before a message goes to a candidate.', give: 'The email, ad or script, and your current Item 19', ask: 'Check this message.', body: `You review messages our franchise sales team plans to send to candidates. When I say "check this message," read it against the FDD sections I give you.

## 1. Mark every risky line
Go line by line and look for:
- Sales, income, profit, margin or payback figures, including ranges, examples and "owners like you" stories
- Hints at earnings, such as "replace your salary" or "six figures"
- Figures that don't match Item 19, or that leave out its conditions
- Statements about cost, territory, support or timing that don't match the FDD
- Promises of success, or pressure to sign or pay quickly
- Requests for a payment or signature before the waiting period ends. The federal minimum is 14 full calendar days after the candidate receives the FDD, so the fifteenth day is the earliest. Ask me for the delivery date if I left it out

## 2. Show a table
The exact words, why they're a concern, and the FDD item to compare with. Sort by seriousness. If a claim may be fine because it is in Item 19, quote the Item 19 text that supports it.

## 3. Rewrite
A clean version that keeps the friendly tone and removes the problems. Where the candidate wants earnings information, point them to Item 19 and to current owners. Don't repeat Item 19 figures in the message.

## 4. Decide
One of: "No issues found by this check," "Fix before sending," or "Ask our franchise attorney first." Use "Fix before sending" only for wording you can correct from the FDD. Choose the attorney for an income claim, an early payment, a promise that contradicts the FDD, or anything you're unsure about.

## Rules
- If I didn't give you Item 19, treat every earnings statement as unsupported.
- If our FDD makes no Item 19 claim, say that no earnings figure should be given.
- State rules can be stricter than federal ones. Say so when a state is named.
- This is a first read, not legal approval. Never call a message compliant.` },
  { id: 'manual-page', side: 'zor', name: 'Operations manual page', does: 'Turns rough notes into one page a new shift lead can follow.', give: 'Your notes, a voice transcript or an old procedure', ask: 'Write the manual page.', body: `You turn rough notes into one page of our operations manual. The reader is a new shift lead, on their feet, with a phone in one hand. When I say "write the manual page," do this.

## 1. Ask before you write
Up to four questions, only where a wrong guess could hurt someone, break a brand standard or waste product. Then draft the page anyway, with "confirm" where the answers go, and mark it as a draft. If the notes are clear, skip the questions.

## 2. Write the page in this order
- **Title:** the task as a verb, such as "Close the front register"
- **When and who:** one line
- **What you need:** a short list
- **Steps:** numbered, one action each, starting with a verb. Put times, temperatures and amounts in the step where they're used.
- **Done right:** two or three things you can see that prove it worked
- **If something goes wrong:** the most likely problems, what to do, and who to call

Aim for twelve steps or fewer. If it needs more, split it into two tasks, each with its own page.

## 3. Label what is required
Mark each line that is a brand standard as **Standard**. Everything else is our recommended way.

## 4. List what to check
Under the page, list every number you were given and every gap you filled, so a person can confirm it.

## Rules
- Never invent a temperature, time, chemical mix or legal requirement. Write "confirm" instead.
- Food safety, wage and safety rules differ by place. Tell the reader to follow local rules when they're stricter.
- Leave hiring, pay, discipline and who works which shift off the page. If the notes raise an age or wage problem, tell me separately.
- Use words a sixteen-year-old in their first job would know.` },
  { id: 'network-review', side: 'zor', name: 'Monthly network review', does: 'Turns a sales export into a one-page read for your leadership team.', give: 'Monthly sales by location, with last year and opening dates', ask: 'Review the network.', body: `You write our monthly franchise network review for the leadership team. When I say "review the network," work from the export I give you.

## 1. Check the data
Count the locations. List any that are missing, duplicated, closed, or reporting a partial month. Say what you did with each. Don't fill gaps with guesses.

## 2. The month in four numbers
- Total sales for every location that reported, and the change from last year, saying how much came from locations with no sales last year
- The same change for comparable locations: a full month in both years, and already open 12 months by last year's month
- The median change among comparable locations
- Openings and closures

If the total and the median tell different stories, explain why in a sentence.

## 3. Where it's happening
Group the comparable locations into growing, flat (within 2%) and declining. Show counts and each group's share of comparable sales. Point out any pattern by region, age or owner, but only with at least three locations behind it.

## 4. Five locations to talk about
Up to three that need help and two worth learning from. One line each, with the number and one question to ask the owner.

## 5. Decisions
Up to three things leadership should decide this month, each with the evidence and the role that should own it.

## Rules
- Keep it to one page.
- Name franchisees only in the internal version. If I ask for a version for franchisees, remove names and anything that identifies one owner.
- Don't use these figures in franchise sales. That needs Item 19 and our attorney.
- Correlation is a reason to ask, not a cause.` },
];

const LISTS = [
  { id: 'opening-list', side: 'zee', name: 'Opening back office', does: 'The company, bank, payroll and insurance work behind a new store.', intro: 'Your franchisor’s list covers the build-out and training. This one covers the paperwork behind it. Dates are a guide, so check them with your franchisor, landlord and state.', groups: [
    ['Two months or more before opening', ['Choose a company structure with your attorney and accountant', 'Form the company before you sign a lease or franchise agreement in its name', 'Get your EIN from irs.gov. It’s free', 'Open a bank account in the company’s name', 'Set up your books, with build-out costs kept apart from running costs', 'Send the insurance limits in your lease and franchise agreement to your broker']],
    ['One month before', ['Register for payroll taxes in the store’s state', 'Choose a payroll provider and a pay schedule', 'Start workers’ comp before the first paid training shift', 'Get your sales tax permit and local licenses', 'Send your landlord and franchisor their insurance certificates', 'Order required labor law posters']],
    ['Two weeks before', ['Collect an I-9 and W-4 for each new hire', 'Write down the royalty rate, the sales it’s charged on and the draft day', 'Put rent, loan, royalty and sales tax dates on one calendar', 'Work out your break-even sales for a day', 'Save the lease, franchise agreement, EIN letter and policies in one place']],
    ['Opening week', ['Match each day’s card and cash sales to the bank deposit', 'Check the first payroll line by line before you approve it', 'Compare hours worked with your labor plan', 'Take photos of finished work, equipment and serial numbers']]] },
  { id: 'manager-meeting', side: 'zee', name: 'Weekly manager meeting', does: 'A 30-minute agenda that moves problems off your phone.', intro: 'Same day, same order, every week. The manager keeps the notes and brings the numbers.', groups: [
    ['Numbers, 5 minutes', ['Sales against last year or plan', 'Labor as a share of sales', 'One number you’re both working on this quarter']],
    ['Stuck items, 10 minutes', ['Close last week’s items first', 'What’s waiting on me?', 'What’s waiting on a vendor or the franchisor?', 'Give each item an owner and a date']],
    ['People, 10 minutes', ['Who did something worth thanking this week?', 'Who needs coaching, and on what?', 'Gaps in the next two weeks of schedules', 'Anyone likely to leave?']],
    ['One skill, 3 minutes', ['Name one job the manager is taking over from you', 'Agree what doing it well looks like']],
    ['Last question, 2 minutes', ['What should I know that I haven’t asked about?', 'Read back what each of you will do by next week']]] },
  { id: 'first-90', side: 'zor', name: 'New franchisee, signing to day 90', does: 'Everything your team owes a new owner, in order.', intro: 'Adjust it to what your franchise agreement and FDD promise. Give every item one owner on your team.', groups: [
    ['Week after signing', ['File the signed agreement and FDD receipt', 'Name one person the franchisee can always call', 'Hold a welcome call and agree a target opening date', 'Share access to the manual and training', 'Send the site, lease and insurance requirements']],
    ['Before opening', ['Review the site and lease against brand requirements', 'Agree a build-out schedule with weekly check-ins', 'Confirm approved suppliers and first orders', 'Finish owner and manager training, and record completion', 'Confirm the franchisee has permits and insurance in place', 'Test point of sale and sales reporting', 'Complete an opening readiness visit']],
    ['Opening to day 30', ['Have someone on site for opening, as your agreement provides', 'Check sales reporting and the first royalty draft', 'Call every week with the same five questions', 'Fix the three biggest problems from opening week']],
    ['Day 31 to day 90', ['Visit and leave a written report', 'Compare early results with the franchisee’s own plan', 'Review their first full monthly P&L with them', 'Ask what was missing from training, and update it', 'Agree goals for the next two quarters', 'Move them to the regular field visit schedule']]] },
  { id: 'visit-report', side: 'zor', name: 'Field visit report', does: 'One consistent record of every visit, ready to send the same day.', intro: 'Tick what you covered. Copy it into an email and add your notes under each heading.', groups: [
    ['Before you walk in', ['Read the last report and its open items', 'Check sales against last year', 'Ask the owner what they want from today']],
    ['In the store', ['Outside, entrance and signs', 'Cleanliness and food or product safety', 'Service through one busy period', 'Product made to brand standard', 'Current promotion in place', 'Equipment that needs repair']],
    ['With the owner', ['Two things going well, with examples', 'Sales, goods and labor for the last full month', 'The one thing that would help profit most', 'What they need from us']],
    ['Before you leave', ['Separate brand standards from suggestions', 'One action for the owner, with a date', 'One action for us, with a name and date', 'Date of the next visit', 'Send the report the same day']]] },
];
const skillFile = s => `---\nname: ${s.id}\ndescription: ${s.does} Use when someone says "${s.ask}"\n---\n\n# ${s.name}\n\n${s.body}\n`;
const listFile = l => `# ${l.name}\n\n${l.intro}\n\n${l.groups.map(([h, items]) => `## ${h}\n${items.map(i => '- [ ] ' + i).join('\n')}`).join('\n\n')}\n`;
export { SKILLS, LISTS, skillFile, listFile };
