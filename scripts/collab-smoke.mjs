#!/usr/bin/env node
// Teste de fumaça ponta a ponta do Worker de colaboração (y-partyserver).
//
// Uso (com `npx wrangler dev --port 8787` rodando e NEXTAUTH_SECRET igual ao do worker):
//   NEXTAUTH_SECRET=<mesmo segredo do .dev.vars> node scripts/collab-smoke.mjs
//   (sem a variável, lê NEXTAUTH_SECRET de .dev.vars)
//
// Fases (para provar persistência de verdade, reinicie o wrangler dev entre elas):
//   --phase=all     (padrão) tudo, numa execução; a persistência aqui só prova o ciclo
//                   fechar/reconectar, pois o Durable Object pode continuar na memória.
//   --phase=write --room=<uuid>   escreve texto e sai.
//   --phase=verify --room=<uuid>  confere que o texto continua lá (após reiniciar o worker).
//
// Variáveis: SMOKE_HOST (padrão localhost:8787), SMOKE_ORIGIN (padrão http://localhost:3000).
// Sai com código 1 se qualquer verificação falhar. Funciona em Node 22 (WebSocket global).

import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { SignJWT } from 'jose';
import * as Y from 'yjs';
import YProvider from 'y-partyserver/provider';

const HOST = process.env.SMOKE_HOST ?? 'localhost:8787';
const ALLOWED_ORIGIN = process.env.SMOKE_ORIGIN ?? 'http://localhost:3000';
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))
);
const PHASE = args.phase ?? 'all';

function loadSecret() {
  if (process.env.NEXTAUTH_SECRET) return process.env.NEXTAUTH_SECRET;
  try {
    const line = readFileSync('.dev.vars', 'utf8')
      .split(/\r?\n/)
      .find((l) => l.startsWith('NEXTAUTH_SECRET='));
    if (line) return line.slice('NEXTAUTH_SECRET='.length).trim();
  } catch {
    /* sem .dev.vars */
  }
  throw new Error('Defina NEXTAUTH_SECRET (ou crie .dev.vars).');
}
const SECRET = new TextEncoder().encode(loadSecret());

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'OK   ' : 'FALHA'} ${name}${extra ? ` (${extra})` : ''}`);
  if (!cond) failures++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 10_000, step = 50) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(step);
  }
  return false;
}

async function mint({
  role = 'editor',
  docId,
  sub = `user-${randomUUID().slice(0, 8)}`,
  name = 'João Teste',
  aud = 'collabdocs-collab',
  iss = 'collabdocs-web',
  alg = 'HS256',
  exp = '10m',
}) {
  return new SignJWT({ name, docId, role })
    .setProtectedHeader({ alg })
    .setSubject(sub)
    .setIssuer(iss)
    .setAudience(aud)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(SECRET);
}

/** Faz só o handshake HTTP e devolve o status (101 = upgrade aceito). */
function handshake(room, { token, origin } = {}) {
  return new Promise((resolve) => {
    const [hostname, port] = HOST.split(':');
    const req = http.request({
      hostname,
      port: Number(port),
      path: `/parties/collab-sessions/${room}${token ? `?token=${token}` : ''}`,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        ...(origin ? { Origin: origin } : {}),
      },
    });
    req.on('response', (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('upgrade', (_res, socket) => {
      socket.destroy();
      resolve(101);
    });
    req.on('error', (e) => resolve(`erro: ${e.message}`));
    req.end();
  });
}

async function join(room, token) {
  const doc = new Y.Doc();
  const provider = new YProvider(HOST, room, doc, {
    party: 'collab-sessions',
    params: { token },
    disableBc: true,
    maxBackoffTime: 500,
  });
  const synced = await waitFor(() => provider.synced, 8_000);
  if (!synced) throw new Error('não sincronizou');
  return { doc, provider, text: doc.getText('content') };
}

// Digita um caractere por vez em posições variadas, intercalando com o outro cliente.
async function typeLoop(text, marker, count, seed) {
  let rnd = seed;
  for (let i = 0; i < count; i++) {
    rnd = (rnd * 1103515245 + 12345) & 0x7fffffff;
    text.insert(rnd % (text.length + 1), marker);
    if (i % 5 === 0) await sleep(rnd % 6);
  }
}

const count = (s, ch) => [...s].filter((c) => c === ch).length;

async function testAuth(room, otherRoom) {
  const good = await mint({ docId: room });
  check('sem token => 401', (await handshake(room)) === 401);
  check('token lixo => 401', (await handshake(room, { token: 'abc.def.ghi' })) === 401);
  check(
    'token expirado => 401',
    (await handshake(room, { token: await mint({ docId: room, exp: Math.floor(Date.now() / 1000) - 300 }) })) === 401
  );
  check('aud errado => 401', (await handshake(room, { token: await mint({ docId: room, aud: 'collabdocs-api' }) })) === 401);
  check('iss errado => 401', (await handshake(room, { token: await mint({ docId: room, iss: 'outro' }) })) === 401);
  check('alg HS512 => 401', (await handshake(room, { token: await mint({ docId: room, alg: 'HS512' }) })) === 401);
  check('role inválido => 401', (await handshake(room, { token: await mint({ docId: room, role: 'admin' }) })) === 401);
  check(
    'token de outra sala => 403',
    (await handshake(room, { token: await mint({ docId: otherRoom }) })) === 403
  );
  check('Origin de outro site => 403', (await handshake(room, { token: good, origin: 'https://evil.example' })) === 403);
  check('Origin permitida => 101', (await handshake(room, { token: good, origin: ALLOWED_ORIGIN })) === 101);
  check('sem Origin (cliente não-navegador) => 101', (await handshake(room, { token: good })) === 101);
  const health = await fetch(`http://${HOST}/api/health`);
  check('GET /api/health => {status:"healthy"}', health.status === 200 && (await health.json()).status === 'healthy');
  // Rotas de depuração antigas (uma delas limpava o banco sem login) não podem voltar.
  const debug = await fetch(`http://${HOST}/api/debug`);
  const clean = await fetch(`http://${HOST}/api/debug/clean-database-public`, { method: 'POST' });
  check('rotas de depuração removidas => 404', debug.status === 404 && clean.status === 404, `status ${debug.status}/${clean.status}`);
}

async function testConvergence(room) {
  const a = await join(room, await mint({ docId: room, role: 'owner', name: 'Ana' }));
  const b = await join(room, await mint({ docId: room, role: 'editor', name: 'Bruno' }));
  const N = 200;
  await Promise.all([typeLoop(a.text, 'a', N, 11), typeLoop(b.text, 'b', N, 97)]);
  const converged = await waitFor(
    () => a.text.toString() === b.text.toString() && a.text.length === 2 * N,
    15_000
  );
  const s = a.text.toString();
  check('2 clientes digitando ao mesmo tempo convergem idênticos', converged, `${a.text.length} chars`);
  check('sem perda: 200 "a" e 200 "b"', count(s, 'a') === N && count(s, 'b') === N);
  return { a, b };
}

async function testViewer(room, a) {
  const v = await join(room, await mint({ docId: room, role: 'viewer', name: 'Vera' }));
  check('viewer recebe o estado atual', v.text.toString() === a.text.toString());

  // Awareness do viewer deve chegar ao owner.
  v.provider.awareness.setLocalState({ user: { name: 'Vera', color: '#f00' } });
  const sawAwareness = await waitFor(() => a.provider.awareness.getStates().has(v.doc.clientID), 5_000);
  check('awareness (cursor/presença) do viewer é aceito', sawAwareness);

  // Viewer tenta escrever: precisa ser descartado.
  const before = a.text.toString();
  v.text.insert(0, 'HACK');
  await sleep(1_500);
  check('update do viewer é descartado (owner não vê "HACK")', a.text.toString() === before && !a.text.toString().includes('HACK'));

  // E o servidor também não guardou: um cliente novo não recebe "HACK".
  const fresh = await join(room, await mint({ docId: room, role: 'editor' }));
  check('estado do servidor não foi alterado pelo viewer', !fresh.text.toString().includes('HACK'));
  fresh.provider.destroy();
  v.provider.destroy();
}

function rawSocket(room, token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${HOST}/parties/collab-sessions/${room}?token=${token}`);
    ws.binaryType = 'arraybuffer';
    const info = { ws, code: null };
    ws.addEventListener('close', (e) => (info.code = e.code));
    ws.addEventListener('open', () => resolve(info));
    ws.addEventListener('error', () => reject(new Error('falha ao abrir')));
  });
}

async function testLimits() {
  const room = randomUUID();
  const big = await rawSocket(room, await mint({ docId: room }));
  big.ws.send(new Uint8Array(1024 * 1024 + 10));
  check('mensagem > 1 MB => fecha com 1008', await waitFor(() => big.code === 1008, 5_000), `código ${big.code}`);

  const flood = await rawSocket(room, await mint({ docId: room }));
  // Mensagens válidas (sync step 1 com vetor de estado vazio). Lixo binário não serve: cada
  // mensagem malformada gera um log de erro com pilha, que no wrangler dev é lento a ponto de a
  // janela de 10 s deslizar antes de o limite estourar.
  for (let i = 0; i < 1100; i++) flood.ws.send(new Uint8Array([0, 0, 1, 0]));
  check('> 1000 mensagens/10 s => fecha com 4429', await waitFor(() => flood.code === 4429, 5_000), `código ${flood.code}`);

  const full = randomUUID();
  const socks = [];
  for (let i = 0; i < 50; i++) socks.push(await rawSocket(full, await mint({ docId: full })));
  const status = await handshake(full, { token: await mint({ docId: full }) });
  check('51ª conexão na sala é recusada', status === 503, `status ${status}`);
  socks.forEach((s) => s.ws.close());

  // Revogação com WebSocket aberto: a sessão só vale até o exp do token. Depois o servidor fecha
  // com 4401 (transitório) e o cliente volta com token novo, quando a API reconfere o papel.
  const shortRoom = randomUUID();
  const short = await rawSocket(shortRoom, await mint({ docId: shortRoom, exp: Math.floor(Date.now() / 1000) + 4 }));
  check('token vence com o WebSocket aberto => fecha com 4401', await waitFor(() => short.code === 4401, 10_000), `código ${short.code}`);
}

async function writePhase(room) {
  const c = await join(room, await mint({ docId: room, role: 'owner' }));
  c.text.insert(0, 'texto persistido ✓');
  await sleep(300);
  c.provider.destroy();
  await sleep(1_000);
}

async function verifyPhase(room, label) {
  const c = await join(room, await mint({ docId: room, role: 'viewer' }));
  const ok = c.text.toString() === 'texto persistido ✓';
  check(label, ok, JSON.stringify(c.text.toString()));
  c.provider.destroy();
}

async function main() {
  if (PHASE === 'write') {
    await writePhase(args.room);
    console.log('escrito; reinicie o worker e rode --phase=verify --room=' + args.room);
    return;
  }
  if (PHASE === 'verify') {
    await verifyPhase(args.room, 'persistência após reiniciar o worker');
    return;
  }

  const room = randomUUID();
  console.log(`# sala ${room}`);
  await testAuth(room, randomUUID());
  const { a, b } = await testConvergence(room);
  await testViewer(room, a);
  a.provider.destroy();
  b.provider.destroy();
  await testLimits();

  const persistRoom = randomUUID();
  await writePhase(persistRoom);
  await verifyPhase(persistRoom, 'reconexão após fechar todos mantém o texto');
}

main()
  .catch((e) => {
    console.error('ERRO', e);
    failures++;
  })
  .finally(() => {
    console.log(failures === 0 ? '\nTUDO OK' : `\n${failures} verificação(ões) falharam`);
    process.exit(failures === 0 ? 0 : 1);
  });
