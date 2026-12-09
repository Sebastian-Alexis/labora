// Labora's sync server: keeps one merged copy of your data on a computer you
// own. Run it with `bun server/sync.ts`. It listens on localhost only; put it
// on your tailnet with `tailscale serve` (see README).
//
// It uses the app's own parsing and merge code, so it must be restarted after
// the app's data format changes. Until then it answers newer browsers with
// 409 and they keep their changes locally.

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { canonical, merge, shared } from '../src/lib/merge';
import { dayKey, emptyData, NewerFormat, parseData } from '../src/lib/sprint';

const DIR = process.env.LABORA_SYNC_DIR ?? join(homedir(), '.local/share/labora-sync');
const PORT = Number(process.env.LABORA_SYNC_PORT ?? 8793);
/** Sites allowed to talk to this server from a browser. */
const ORIGINS = (process.env.LABORA_SYNC_ORIGINS ?? 'https://labora.sebastianalexis.com').split(',');
const MAX_BODY = 20 * 1024 * 1024;
const SNAPSHOT_DAYS = 90;

const FILE = join(DIR, 'data.json');
const SNAPSHOTS = join(DIR, 'snapshots');
const TOKEN_FILE = join(DIR, 'token');

mkdirSync(SNAPSHOTS, { recursive: true, mode: 0o700 });
// The token is the secret part of the sync address.
if (!existsSync(TOKEN_FILE)) writeFileSync(TOKEN_FILE, randomBytes(18).toString('base64url'), { mode: 0o600 });
const TOKEN = readFileSync(TOKEN_FILE, 'utf8').trim();

function tokenMatches(given: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** A file that exists but can't be read stops the server from answering, rather than being replaced. */
const read = () => (existsSync(FILE) ? parseData(readFileSync(FILE, 'utf8')) : emptyData());

function write(text: string): void {
  const temp = `${FILE}.tmp`;
  writeFileSync(temp, text, { mode: 0o600 });
  renameSync(temp, FILE);
  // One snapshot per day, holding that day's last state, for going back in time by hand.
  copyFileSync(FILE, join(SNAPSHOTS, `${dayKey(Date.now())}.json`));
  for (const old of readdirSync(SNAPSHOTS).sort().slice(0, -SNAPSHOT_DAYS)) unlinkSync(join(SNAPSHOTS, old));
}

/** Merge a browser's copy into the stored one and return the result as JSON. */
function sync(body: string): string {
  const stored = read();
  const merged = shared(merge(stored, parseData(body)));
  const text = JSON.stringify(merged);
  if (canonical(merged) !== canonical(shared(stored))) {
    // An erase is the one change that removes history, so what was there before it is kept aside.
    if (merged.resetAt > stored.resetAt && existsSync(FILE)) {
      copyFileSync(FILE, join(SNAPSHOTS, `before-erase-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
    }
    write(text);
    console.log(`${new Date().toISOString()} saved: ${merged.sprints.length} sprints, ${merged.litSprints.length} LIT sprints, ${merged.thinks.length} think sessions`);
  }
  return text;
}

function reply(res: ServerResponse, status: number, body: string, headers: Record<string, string>): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

createServer((req, res) => {
  const origin = req.headers.origin;
  const allowed = origin !== undefined && ORIGINS.includes(origin);
  const cors: Record<string, string> = allowed ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
  const fail = (status: number, error: string) => reply(res, status, JSON.stringify({ error }), cors);

  if (req.url === '/health') return reply(res, 200, '"ok"', cors);
  // A request from a web page on any other site is refused outright.
  if (origin !== undefined && !allowed) return fail(403, 'origin not allowed');
  if (req.method === 'OPTIONS') {
    return reply(res, 204, '', {
      ...cors,
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      // Chrome asks for this before a public site may reach a private address.
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '86400',
    });
  }

  const [, token = '', action] = (req.url ?? '').split('?')[0]!.split('/');
  if (action !== 'sync' || !tokenMatches(token)) return fail(404, 'not found');

  try {
    if (req.method === 'GET') return reply(res, 200, JSON.stringify(shared(read())), cors);
  } catch (e) {
    console.error(e);
    return fail(500, 'stored data unreadable');
  }
  if (req.method !== 'POST') return fail(405, 'method not allowed');

  const chunks: Buffer[] = [];
  let size = 0;
  req.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_BODY) req.destroy();
    else chunks.push(chunk);
  });
  req.on('end', () => {
    try {
      reply(res, 200, sync(Buffer.concat(chunks).toString('utf8')), cors);
    } catch (e) {
      if (e instanceof NewerFormat) return fail(409, 'this server is older than the app; restart it on the current code');
      console.error(e);
      fail(e instanceof Error && e.message.startsWith('That file') ? 400 : 500, 'could not sync');
    }
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Labora sync listening on 127.0.0.1:${PORT}, data in ${DIR}`));
