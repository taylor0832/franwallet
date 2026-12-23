import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('privacy page covers AI connections: what is read, sent, and how to stop',()=>{
 const s=fs.readFileSync('privacy.html','utf8');const part=s.split('id="ai-connections"')[1]?.split('<h2')[0]||'';
 for(const t of ['Claude','ChatGPT','timesheet hours','read-only','Anthropic','OpenAI','href="/fran-connect.html"'])assert.ok(part.includes(t),t);
});
