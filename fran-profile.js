// Owner profile: asks a new owner what to call them, and lets them change it later from Settings.
// The name lives on the member's own row (members.name). Nothing else is collected here.
(()=>{
const $=id=>document.getElementById(id),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const me=()=>{try{return typeof ME!=='undefined'&&ME?ME:null}catch(_){return null}};
const skipKey=()=>'fran_profile_skip:'+(me()?.id||'');
const clean=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,80);
const initials=n=>{const p=clean(n).split(' ').filter(Boolean);return ((p[0]?.[0]||'')+(p.length>1?p.at(-1)[0]:'')).toUpperCase()};
let dialog=null,asked=false;

function paint(){const m=me();if(!m)return;
 const name=clean(m.name),hello=$('member-hello'),who=$('sb-email'),av=$('sb-initials');
 if(hello)hello.textContent=(name?name+' — ':'')+m.email+(m.brand?' · '+m.brand:'');
 if(who&&name){who.textContent=name;who.title=m.email}
 if(av&&name&&initials(name))av.textContent=initials(name);
 settingsRow()}

function settingsRow(){const page=$('page-settings'),m=me();if(!page||!m)return;
 const card=page.querySelector('.set-account');let row=page.querySelector('.fp-row');
 const label=clean(m.name)?'Edit name':'Add your name';
 if(card){row?.remove();let b=card.querySelector('[data-profile-edit]');if(!b){b=document.createElement('button');b.type='button';b.className='fp-edit';b.dataset.profileEdit='';card.append(b)}if(b.textContent!==label)b.textContent=label;return}
 if(!row){row=document.createElement('section');row.className='fp-row';row.setAttribute('aria-label','Your details');const anchor=page.querySelector('.main-hdr');anchor?anchor.after(row):page.prepend(row)}
 const html='<div><span>Your name</span><strong>'+(clean(m.name)?E(clean(m.name)):'Not added yet')+'</strong><small>'+E(m.email)+'</small></div><button type="button" class="fp-edit" data-profile-edit>'+label+'</button>';
 if(row.dataset.sig!==html){row.dataset.sig=html;row.innerHTML=html}}

function open(first){const m=me();if(!m)return;
 if(!dialog){dialog=document.createElement('dialog');dialog.className='fp-dialog';dialog.setAttribute('aria-labelledby','fp-title');document.body.append(dialog);
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})}
 dialog.innerHTML='<form method="dialog" novalidate><h2 id="fp-title">'+(first?'Welcome. What should we call you?':'Your name')+'</h2><p>'+(first?'Your Wallet greets you by name and signs messages to your team with it.':'Shown in your Wallet and on messages to your FranWallet team.')+'</p>'
  +'<label for="fp-name">Full name</label><input id="fp-name" name="name" autocomplete="name" maxlength="80" value="'+E(clean(m.name))+'" placeholder="First and last name" aria-describedby="fp-err">'
  +'<p class="fp-err" id="fp-err" role="alert" hidden></p>'
  +'<div class="fp-actions"><button type="button" class="fp-quiet" data-fp-cancel>'+(first?'Not now':'Cancel')+'</button><button type="submit" class="fp-primary">Save</button></div></form>';
 const form=dialog.querySelector('form'),input=dialog.querySelector('#fp-name'),err=dialog.querySelector('#fp-err');
 dialog.querySelector('[data-fp-cancel]').onclick=()=>{if(first){try{localStorage.setItem(skipKey(),'1')}catch(_){}}dialog.close()};
 form.onsubmit=async e=>{e.preventDefault();const name=clean(input.value);err.hidden=true;
  if(name.length<2){err.textContent='Enter the name you want your Wallet to use.';err.hidden=false;input.focus();return}
  const save=form.querySelector('.fp-primary');save.disabled=true;save.textContent='Saving…';
  try{const {error}=await sb.from('members').update({name,updated_at:new Date().toISOString()}).eq('id',m.id);if(error)throw error;
   m.name=name;try{localStorage.removeItem(skipKey())}catch(_){}
   dialog.close();paint();document.dispatchEvent(new CustomEvent('fran:profile',{detail:{name}}));try{posthog.capture('wallet_profile_name_saved',{first:!!first})}catch(_){}}
  catch(_){err.textContent='That did not save. Check your connection and try again.';err.hidden=false;save.disabled=false;save.textContent='Save'}};
 if(!dialog.open)dialog.showModal();input.focus();input.select()}

// Someone added to another owner's wallets opens straight on their stores. They can add a name under Settings if they want one.
const invited=()=>typeof WALLETS!=='undefined'&&WALLETS.length>0&&WALLETS.every(w=>w.co_admin||w.access_role||w.team_role);
// A new owner is asked once, after their Wallet has loaded. "Not now" is remembered on this device.
function maybeAsk(){const m=me();if(asked||!m||clean(m.name)||invited())return;if(document.querySelector('dialog[open]'))return;
 let skipped=false;try{skipped=localStorage.getItem(skipKey())==='1'}catch(_){}
 if(skipped||$('view-wallet')?.classList.contains('hidden'))return;asked=true;
 open(true);
 // If the sign-in carried a name (a Google or Apple sign-in does), offer it, never save it unasked.
 sb.auth.getUser().then(({data})=>{const g=clean(data?.user?.user_metadata?.full_name||data?.user?.user_metadata?.name),i=$('fp-name');if(g&&i&&!i.value&&dialog?.open){i.value=g;i.select()}}).catch(()=>{})}

document.addEventListener('click',e=>{if(e.target.closest?.('[data-profile-edit]')){e.preventDefault();open(false);return}
 if(e.target.closest?.('#release-nav [data-page="settings"],[data-route="settings"]'))setTimeout(paint,350)});
window.addEventListener('fran:location',()=>{paint();setTimeout(paint,900);setTimeout(maybeAsk,1200)});
// Settings is redrawn by other modules after each status check, so keep the name control in place.
let queued=false;const watch=()=>{const page=$('page-settings');if(!page||page.dataset.fpWatch)return;page.dataset.fpWatch='1';new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;settingsRow()})}).observe(page,{childList:true,subtree:true})};
window.addEventListener('fran:location',watch);
window.FranProfile={edit:()=>open(false),refresh:paint};
})();
