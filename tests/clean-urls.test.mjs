import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const pages=['wallet','start','skills','support','privacy','terms','guides','wheniwork','gusto-connect','connect-return','fran-launch-video','waitlist','plan'];
const run=(url,extra={})=>{const u=new URL(url);let shown=null;vm.runInNewContext(read('fran-clean-url.js'),{window:{},location:{hostname:u.hostname,pathname:u.pathname,search:u.search,hash:u.hash},history:{state:{k:1},replaceState:(s,_,next)=>{assert.deepEqual(s,{k:1});shown=next;}},...extra});return shown;};
test('old addresses become clean ones without losing sign-in or payment details',()=>{
 assert.equal(run('https://franwallet.com/wallet.html'),'/wallet');
 assert.equal(run('https://franwallet.com/wallet.html?view=entity&formation_return=1#access_token=abc'),'/wallet?view=entity&formation_return=1#access_token=abc');
 assert.equal(run('https://franwallet.com/index.html'),'/');
 for(const u of ['https://franwallet.com/wallet?qbo=connected','https://franwallet.com/','https://franwallet.com/assess/','http://localhost:8000/wallet.html'])assert.equal(run(u),null,u);
});
test('every page with an old .html address cleans it up, and pages that sign in by their own address do not',()=>{
 for(const p of pages)assert.equal((read(p+'.html').match(/src="\/fran-clean-url\.js"/g)||[]).length,1,p);
 for(const p of ['partner','fran-connect','room'])assert.ok(!read(p+'.html').includes('fran-clean-url'),p);
});
test('sign-in return addresses stay as registered with the sign-in service',()=>{
 assert.ok(read('wallet.html').includes("emailRedirectTo:'https://franwallet.com/wallet.html'"));
 assert.ok(read('skills.html').includes("emailRedirectTo:'https://franwallet.com/skills.html'"));
 assert.ok(read('index.html').includes("encodeURIComponent('https://franwallet.com/wallet.html')"));
});
test('no page links to an old .html address and the sitemap lists clean ones',()=>{
 const bad=new RegExp('href=\\\\?["\'](?:https://franwallet\\.com)?/?(?:index|'+pages.join('|')+')\\.html');
 const visit=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){if(['.git','node_modules','tests','scripts'].includes(e.name))continue;const p=path.join(d,e.name);if(e.isDirectory())visit(p);else if(/\.(html|js|mjs|inc)$/.test(p)&&!/fran-pdf|coverpanda|^v[23]/.test(p))assert.doesNotMatch(read(p),bad,p);}};visit('.');
 assert.doesNotMatch(read('sitemap.xml'),/\.html/);
});
