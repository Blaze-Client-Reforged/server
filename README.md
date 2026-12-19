# Blaze cosmetics API — development prototype

A separate, dependency-free JavaScript service for Bun. It tracks short-lived client presence and each user's selected **built-in** cape (`none`, `black`, `astelic`, `job_application`). Blaze clients in the same room can show a small Blaze flame player-list icon and the cape. It does not require a Minecraft server plugin. The service is not a Minecraft server.

## Important: insecure by design

**Minecraft identities are not verified. Anyone who can reach this API can impersonate any UUID, put fake players/badges in rooms, and alter their cape.** Room hashes are not secrets or authentication. The service has no abuse protection, rate limiting, admin system, account ownership, permissions or payment/entitlement support. Do not expose it to the public Internet or rely on it for identity, moderation or paid cosmetics. Use only in a private, trusted development network. HTTPS protects transport, not impersonation. A production release needs real Minecraft-account proof, authorization, rate limiting, abuse controls and a privacy review.

The client deliberately disables sharing by default. Opting in sends your Minecraft UUID, cape ID and SHA-256 hash of the normalized Minecraft server address; the API host can also see your IP address. A hash of a known or guessable address can be reversed by guessing; it is **not anonymous**. Configure only a service you trust. The current demo stores presence in process memory (not on disk), but a host, reverse proxy or logs may retain request data. It expires after 45 seconds without a heartbeat and vanishes on restart.

## Run

Install Bun (1.1 or newer), then in this folder:

```sh
bun run index.js
# or PORT=8787 HOST=0.0.0.0 bun run index.js
```

By default it listens only on `127.0.0.1:8787`. In a container or Bun hosting environment, set `HOST=0.0.0.0`, supply `PORT` if needed, and restrict access to a private trusted network. Use a **single instance**: state is in memory, so multiple independent instances will not share presence. `GET /health` returns the dev-mode health indicator. For access across machines use a private network; for a remote origin use HTTPS via a TLS reverse proxy, without weakening the warnings above.

On every participating player’s computer:

1. Install the bundled mod and matching Fabric dependencies, start Minecraft once, and close it.
2. Edit `.minecraft/config/blaze-cosmetics.json` (Minecraft's actual game directory may differ):

```json
{
  "enabled": true,
  "serverUrl": "http://127.0.0.1:8787"
}
```

3. Replace the URL with the same service origin reachable from **each client's** computer (`127.0.0.1` refers to that computer, not the service machine). The origin must have no path, query, fragment or credentials. Restart Minecraft after editing.
4. Join the same remote Minecraft server using the same address spelling (case-insensitive), and choose a cape from the mod's Cape tab. Within a heartbeat, participating clients see a small Blaze flame icon before names on the Minecraft tab list and the built-in cape on the avatar. Users without this mod/opt-in see vanilla behavior. The Minecraft server need not install anything.

Presence is sent at most every 15 seconds (earlier on cape selection), with a 45-second stale cache limit; disconnect clears the local snapshot. Different aliases/ports for the same server form different rooms. Directly hosted integrated singleplayer/LAN hosts are currently excluded; remote clients joining a LAN world may not share the same room. Custom registered capes, arbitrary remote textures, elytra, nameplates, chat badges, purchases and persistence are not implemented. This is presence, not a definitive list of Blaze accounts: badge removal can lag a disconnect until expiry, and failed requests fall back to vanilla/local appearance.

## API

`POST /v1/presence` accepts JSON with a lowercase hyphenated UUID, a 64-character lowercase SHA-256 room and an allowlisted cape. It returns `{ "players": [{ "uuid": "...", "cape": "black" }], "expiresInMs": 45000 }`. Requests are limited to 4096 bytes; each room has at most 200 entries and the process at most 5000 entries. No API authentication is present. Heartbeat data is untrusted and self-reported. Unknown IDs are rejected; clients load only packaged resources, never an arbitrary remote texture URL.

`bun run index.js` needs Bun. The portable service core was checked using `node --test core.test.js`; this does not validate the Bun server wrapper or in-game mixin behavior.

## Presence logging

Console logs show `presence joined` on the first accepted heartbeat, `heartbeat` every 15 seconds from active clients, cape changes, and `presence expired` once a client stops sending for 45 seconds. Every 30 seconds a status line reports the number of active presences and rooms; `GET /health` returns `activePlayers` and `rooms` too. Expiration is evaluated on requests and the periodic status check, so an idle client's expiry log can appear up to roughly 30 seconds late. HTTP requests are short-lived: these messages do not indicate an open socket or prove who is connected. Requests are unauthenticated and can be spoofed. Counts represent UUID/room pairs, not verified unique people.

Log entries contain the self-reported UUID, full hashed room address, cape and timestamp. UUIDs and room hashes can be identifying, and a room hash is guessable; restrict and manage log access and retention. Set `LOG_HEARTBEATS=false` to suppress unchanged heartbeat lines; join, cape-change, expiry and periodic count lines remain enabled. The service itself has no persistent database, but your platform may persist console logs.
