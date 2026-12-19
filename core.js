// Development-only, unauthenticated transient presence. Never use for entitlements.
const ROOM = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const CAPES = new Set(['none', 'black', 'astelic', 'job_application']);
const TTL = 45_000, MAX_PLAYERS = 5_000, MAX_ROOM = 200;
const json = (body, status=200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
export function createService(clock=Date.now, onEvent=()=>{}) {
  const rooms = new Map();
  function prune(now) {
    for (const [room, players] of rooms) {
      for (const [uuid, p] of players) if (now-p.seen >= TTL) { players.delete(uuid); onEvent({type:'expired',room,uuid,cape:p.cape}); }
      if (!players.size) rooms.delete(room);
    }
  }
  function status() {
    prune(clock());
    return {activePlayers:[...rooms.values()].reduce((n,r)=>n+r.size,0), rooms:rooms.size};
  }
  async function fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') return json({ok:true, mode:'insecure-development', ...status()});
    if (request.method !== 'POST' || url.pathname !== '/v1/presence') return json({error:'not found'},404);
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return json({error:'expected application/json'},415);
    const length=Number(request.headers.get('content-length') || 0);
    if (length > 4096 || length < 0) return json({error:'body too large'},413);
    let bytes;
    try {
      const reader=request.body?.getReader(); let n=0, chunks=[];
      if (!reader) return json({error:'missing body'},400);
      while(true) {const {done,value}=await reader.read(); if(done)break; n+=value.length; if(n>4096){await reader.cancel();return json({error:'body too large'},413);} chunks.push(value);}
      bytes=new Uint8Array(n);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
    } catch { return json({error:'invalid body'},400); }
    let data; try {data=JSON.parse(new TextDecoder().decode(bytes));} catch {return json({error:'invalid JSON'},400);}
    if (!data || typeof data !== 'object' || typeof data.room !== 'string' || !ROOM.test(data.room) || typeof data.uuid !== 'string' || !UUID.test(data.uuid) || typeof data.cape !== 'string' || !CAPES.has(data.cape)) return json({error:'invalid presence'},400);
    const now=clock(); prune(now);
    let players=rooms.get(data.room); const count=[...rooms.values()].reduce((n,r)=>n+r.size,0);
    if (!players) {if(count>=MAX_PLAYERS) return json({error:'capacity'},503); players=new Map();rooms.set(data.room,players);}
    if(!players.has(data.uuid) && (count>=MAX_PLAYERS || players.size>=MAX_ROOM)) return json({error:'capacity'},503);
    const previous=players.get(data.uuid);
    players.set(data.uuid,{cape:data.cape, seen:now});
    onEvent({type:previous?'heartbeat':'joined', room:data.room, uuid:data.uuid, cape:data.cape, changed:!!previous && previous.cape!==data.cape});
    return json({players:[...players].map(([uuid,p])=>({uuid,cape:p.cape})), expiresInMs:TTL});
  }
  return {fetch,status};
}
