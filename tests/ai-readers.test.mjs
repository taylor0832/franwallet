import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const graph=f=>JSON.parse(read(f).match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
const type=(f,t)=>graph(f).find(x=>x['@type']===t);
const data=JSON.parse(read('marketing/content.json'));
test('prices agree between the facts page, llms.txt, structured data and home page',()=>{
 const page=read('what-is-franwallet/index.html'),llms=read('llms.txt'),home=read('index.html');
 for(const f of ['index.html','what-is-franwallet/index.html','claude/index.html'])assert.deepEqual(type(f,'SoftwareApplication').offers.map(o=>o.price),['0','49','299'],f);
 for(const f of ['index.html','what-is-franwallet/index.html','franchise-services/index.html','franchise-entity-setup/index.html'])assert.equal(type(f,'Service').offers.price,'297',f);
 for(const s of [page,llms])for(const price of ['$49 per location','$299 one time','$297 plus the state filing fee','$199 a year'])assert.ok(s.includes(price),price);
 assert.ok(home.includes('$49 <span>/ location / month')&&home.includes('$299 <span>one time'));
});
test('question markup matches the questions shown on each page',()=>{
 for(const p of data.pages){const faq=type(p.slug+'/index.html','FAQPage');assert.equal(faq?.mainEntity.length||0,p.faqs.length,p.slug);if(faq)assert.deepEqual(faq.mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),p.faqs,p.slug);}
});
test('Claude page gives the working connector address and says the tools only read',()=>{
 const s=read('claude/index.html');
 assert.ok(s.includes('https://api.franwallet.com/functions/v1/fran-mcp'));
 for(const f of ['claude/index.html','llms.txt'])assert.ok(!/mcp\.franwallet\.com|from the directory/.test(read(f)),f);
 assert.ok(s.includes('FranWallet’s tools for Claude only read'));
 for(const f of ['claude/index.html','what-is-franwallet/index.html','llms.txt'])assert.ok(!/connection is read-only/i.test(read(f)),f);
 assert.ok(read('claude.html').includes('url=/claude/')&&read('claude.html').includes('noindex'));
});
test('llms.txt lists every public page and no markup',()=>{
 const s=read('llms.txt');for(const p of data.pages)assert.ok(s.includes(`https://franwallet.com/${p.slug}/`),p.slug);
 assert.ok(!/<[a-z]/i.test(s));assert.ok(s.includes('not a cryptocurrency wallet'));
});
test('crawlers may read the site and formation fees are not described as quoted',()=>{
 assert.ok(!/Disallow:\s*\S/.test(read('robots.txt')));
 for(const f of ['start.html','franchise-services/index.html'])assert.ok(!/state fees quoted separately|review a quote before/i.test(read(f)),f);
});
