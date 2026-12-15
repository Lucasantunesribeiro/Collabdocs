import { describe, it, expect } from 'vitest';
import { SignJWT } from 'jose';
import { verifyCollabToken } from '../../workers/collaboration/token';

const SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';
const ROOM = '11111111-1111-4111-8111-111111111111';
const key = (s = SECRET) => new TextEncoder().encode(s);

async function mint(
  over: {
    role?: unknown;
    docId?: string;
    aud?: string;
    iss?: string;
    alg?: string;
    exp?: number | string | null;
    secret?: string;
    sub?: string | null;
  } = {}
): Promise<string> {
  const jwt = new SignJWT({ name: 'João', docId: over.docId ?? ROOM, role: 'role' in over ? over.role : 'editor' })
    .setProtectedHeader({ alg: over.alg ?? 'HS256' })
    .setIssuer(over.iss ?? 'collabdocs-web')
    .setAudience(over.aud ?? 'collabdocs-collab')
    .setIssuedAt();
  if (over.sub !== null) jwt.setSubject(over.sub ?? 'user-1');
  if (over.exp !== null) jwt.setExpirationTime(over.exp ?? '10m');
  return jwt.sign(key(over.secret));
}

describe('verifyCollabToken', () => {
  it('aceita token válido e devolve as claims', async () => {
    const r = await verifyCollabToken(await mint({ role: 'owner' }), SECRET, ROOM);
    expect(r).toEqual({
      ok: true,
      claims: { userId: 'user-1', name: 'João', docId: ROOM, role: 'owner', exp: expect.any(Number) },
    });
  });

  it.each(['owner', 'editor', 'viewer'])('aceita role %s', async (role) => {
    const r = await verifyCollabToken(await mint({ role }), SECRET, ROOM);
    expect(r.ok).toBe(true);
  });

  it('recusa sem token (401)', async () => {
    expect(await verifyCollabToken(null, SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
    expect(await verifyCollabToken('', SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
  });

  it('recusa token malformado (401)', async () => {
    expect(await verifyCollabToken('abc.def.ghi', SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
  });

  it('recusa token expirado além da tolerância de 60 s (401)', async () => {
    const exp = Math.floor(Date.now() / 1000) - 120;
    expect(await verifyCollabToken(await mint({ exp }), SECRET, ROOM)).toMatchObject({
      ok: false,
      status: 401,
      reason: 'token expirado',
    });
  });

  it('tolera relógio atrasado em até 60 s', async () => {
    const exp = Math.floor(Date.now() / 1000) - 30;
    expect((await verifyCollabToken(await mint({ exp }), SECRET, ROOM)).ok).toBe(true);
  });

  it('exige exp (token sem exp é recusado)', async () => {
    expect(await verifyCollabToken(await mint({ exp: null }), SECRET, ROOM)).toMatchObject({
      ok: false,
      status: 401,
    });
  });

  it('recusa aud errado e iss errado (401)', async () => {
    expect(await verifyCollabToken(await mint({ aud: 'collabdocs-api' }), SECRET, ROOM)).toMatchObject({ status: 401 });
    expect(await verifyCollabToken(await mint({ iss: 'outro' }), SECRET, ROOM)).toMatchObject({ status: 401 });
  });

  it('recusa algoritmo diferente de HS256 (401)', async () => {
    expect(await verifyCollabToken(await mint({ alg: 'HS512' }), SECRET, ROOM)).toMatchObject({ status: 401 });
    expect(await verifyCollabToken(await mint({ alg: 'HS384' }), SECRET, ROOM)).toMatchObject({ status: 401 });
  });

  it('recusa assinatura com outro segredo (401)', async () => {
    const t = await mint({ secret: 'outro-segredo-qualquer-com-32-caracteres!!' });
    expect(await verifyCollabToken(t, SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
  });

  it('recusa token alg=none sem assinatura (401)', async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const t = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
      sub: 'x', docId: ROOM, role: 'owner', iss: 'collabdocs-web', aud: 'collabdocs-collab', exp: now + 600,
    })}.`;
    expect(await verifyCollabToken(t, SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
  });

  it('recusa token de outra sala (403)', async () => {
    const t = await mint({ docId: '22222222-2222-4222-8222-222222222222' });
    expect(await verifyCollabToken(t, SECRET, ROOM)).toMatchObject({ ok: false, status: 403 });
  });

  it.each(['admin', '', 'OWNER', 7, null])('recusa role inválido %j (401)', async (role) => {
    expect(await verifyCollabToken(await mint({ role }), SECRET, ROOM)).toMatchObject({ ok: false, status: 401 });
  });

  it('recusa token sem sub (401)', async () => {
    expect(await verifyCollabToken(await mint({ sub: null }), SECRET, ROOM)).toMatchObject({ status: 401 });
  });

  it('falha fechada com segredo ausente ou curto (500)', async () => {
    const t = await mint();
    expect(await verifyCollabToken(t, undefined, ROOM)).toMatchObject({ ok: false, status: 500 });
    expect(await verifyCollabToken(t, 'curto', ROOM)).toMatchObject({ ok: false, status: 500 });
  });
});
