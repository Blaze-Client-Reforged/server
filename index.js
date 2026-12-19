import { createService } from './core.js';
const port=Number(process.env.PORT || 8787);
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('Invalid PORT');
const showHeartbeats=process.env.LOG_HEARTBEATS !== 'false';
const service=createService(Date.now, event=>{
  if(event.type==='heartbeat' && !event.changed && !showHeartbeats) return;
  const label=event.type==='joined'?'presence joined':event.type==='expired'?'presence expired':'heartbeat';
  console.log(`[${new Date().toISOString()}] [cosmetics] ${label} uuid=${event.uuid} room=${event.room} cape=${event.cape}${event.changed?' changed=true':''} (unverified)`);
});
Bun.serve({ hostname: process.env.HOST || '127.0.0.1', port, maxRequestBodySize: 4096, fetch: service.fetch });
console.log(`[cosmetics] development API listening on ${process.env.HOST || '127.0.0.1'}:${port}; identities are NOT verified`);
// HTTP has no persistent client connection. Counts mean recent, self-reported heartbeats.
setInterval(()=>{const s=service.status();console.log(`[${new Date().toISOString()}] [cosmetics] active-presences=${s.activePlayers} rooms=${s.rooms} (unverified; 45s timeout)`);},30_000);
