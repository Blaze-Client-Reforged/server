import {test} from 'node:test'; import assert from 'node:assert/strict'; import {createService} from './core.js';
const room='a'.repeat(64), other='b'.repeat(64), a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
function post(service,body){return service.fetch(new Request('http://local/v1/presence',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));}
test('heartbeat, isolation, changes, expiry and validation',async()=>{
 let now=0;let s=createService(()=>now);
 assert.equal((await post(s,{room,uuid:a,cape:'black'})).status,200);
 let r=await (await post(s,{room,uuid:b,cape:'astelic'})).json();assert.equal(r.players.length,2);
 r=await (await post(s,{room:other,uuid:a,cape:'none'})).json();assert.equal(r.players.length,1);
 now=46000;r=await (await post(s,{room,uuid:b,cape:'none'})).json();assert.deepEqual(r.players,[{uuid:b,cape:'none'}]);
 for(const v of [{room,uuid:a,cape:'bad'},{room:'x',uuid:a,cape:'none'},{room,uuid:'x',cape:'none'}])assert.equal((await post(s,v)).status,400);
 assert.equal((await s.fetch(new Request('http://local/health'))).status,200);
 assert.equal((await s.fetch(new Request('http://local/v1/presence',{method:'POST',headers:{'content-type':'application/json'},body:'x'.repeat(5000)}))).status,413);
});
test('join, heartbeat, cape update and expiry events reflect transient presence', async()=>{
 let now=0, events=[];const s=createService(()=>now,e=>events.push(e));
 await post(s,{room,uuid:a,cape:'black'});await post(s,{room,uuid:a,cape:'black'});await post(s,{room,uuid:a,cape:'astelic'});
 assert.deepEqual(events.map(e=>e.type),['joined','heartbeat','heartbeat']);assert.equal(events[2].changed,true);
 assert.deepEqual(s.status(),{activePlayers:1,rooms:1});now=45000;
 assert.deepEqual(s.status(),{activePlayers:0,rooms:0});assert.equal(events.at(-1).type,'expired');
 const health=await (await s.fetch(new Request('http://local/health'))).json();assert.equal(health.activePlayers,0);
});

test('job application cape is allowed',async()=>{const s=createService();const r=await post(s,{room,uuid:a,cape:'job_application'});assert.equal(r.status,200);assert.equal((await r.json()).players[0].cape,'job_application');});
