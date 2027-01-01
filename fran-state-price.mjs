/* Company page: tap a state, see the published total. Reads the same file signup quotes from. */
const box=document.querySelector('[data-fw-price]');
if(box){const row=box.querySelector('.fw-price-states'),out=box.querySelector('.fw-price-total'),go=box.querySelector('a');
 fetch('/formation-prices.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(d=>{if(!d?.states)return;
  const money=v=>/^\$[\d.,]+$/.test(v||'');
  for(const [name,p] of Object.entries(d.states)){const b=document.createElement('button');b.type='button';b.textContent=name;b.setAttribute('aria-pressed','false');
   b.onclick=()=>{row.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    out.replaceChildren();const big=document.createElement('strong');big.textContent=(money(p.llc)?p.llc:'Not open yet')+' in total';out.append(big,document.createTextNode(' for an LLC in '+name+', state fee included. '+(money(p.corporation)?'A corporation is '+p.corporation+'.':'Corporation checkout is not open here yet.')+' Prices as of '+d.as_of+'.'));
    go.textContent='Start your '+name+' company'};
   row.append(b)}
  const other=document.createElement('button');other.type='button';other.textContent='Another state';other.setAttribute('aria-pressed','false');
  other.onclick=()=>{row.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===other)));out.textContent='Online checkout is not open in your state yet. You can still prepare your company in a free Wallet, and the team will tell you what is available.';go.textContent='Start your company'};
  row.append(other)}).catch(()=>{})}
