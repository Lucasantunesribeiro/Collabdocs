import { describe, it, expect } from 'vitest';
import {
  MessageRateLimiter,
  isOriginAllowed,
  messageSize,
  MAX_MESSAGE_BYTES,
  MAX_SESSION_MS,
  sessionDeadline,
} from '../../workers/collaboration/limits';
import { splitChunks, joinChunks, CHUNK_BYTES } from '../../workers/collaboration/persistence';

describe('MessageRateLimiter', () => {
  it('aceita 1000 mensagens em 10 s e recusa a 1001ª', () => {
    const l = new MessageRateLimiter();
    for (let i = 0; i < 1000; i++) expect(l.hit(1000 + i)).toBe(true);
    expect(l.hit(1200)).toBe(false);
  });

  it('digitação rápida de uma pessoa (15 teclas/s, 2 mensagens cada, por 30 s) nunca é cortada', () => {
    const l = new MessageRateLimiter();
    for (let ms = 0; ms < 30_000; ms += 33) expect(l.hit(ms)).toBe(true);
  });

  it('libera de novo quando a janela passa', () => {
    const l = new MessageRateLimiter();
    for (let i = 0; i < 1000; i++) l.hit(0);
    expect(l.hit(5_000)).toBe(false);
    expect(l.hit(10_001)).toBe(true);
  });
});

describe('messageSize', () => {
  it('mede bytes de string UTF-8 e de binários', () => {
    expect(messageSize('ação')).toBe(6);
    expect(messageSize(new Uint8Array(MAX_MESSAGE_BYTES + 1))).toBe(MAX_MESSAGE_BYTES + 1);
    expect(messageSize(new ArrayBuffer(10))).toBe(10);
  });
});

describe('isOriginAllowed', () => {
  const env = 'https://a.example, https://b.example';
  it('aceita origem da lista e recusa as demais', () => {
    expect(isOriginAllowed('https://a.example', env)).toBe(true);
    expect(isOriginAllowed('https://b.example', env)).toBe(true);
    expect(isOriginAllowed('https://evil.example', env)).toBe(false);
    expect(isOriginAllowed('https://a.example.evil.com', env)).toBe(false);
  });
  it('usa o padrão quando a variável está vazia', () => {
    expect(isOriginAllowed('http://localhost:3000', undefined)).toBe(true);
    expect(isOriginAllowed('https://collabdocs-app.vercel.app', '  ')).toBe(true);
    expect(isOriginAllowed('https://evil.example', '')).toBe(false);
  });
  it('sem Origin (cliente não-navegador) passa; o token continua exigido', () => {
    expect(isOriginAllowed(null, env)).toBe(true);
  });
});

describe('chunks de persistência', () => {
  it('divide em pedaços de até 1 MB e recompõe idêntico', () => {
    const data = new Uint8Array(CHUNK_BYTES * 2 + 123).map((_, i) => i % 251);
    const chunks = splitChunks(data);
    expect(chunks).toHaveLength(3);
    expect(chunks.every((c) => c.byteLength <= CHUNK_BYTES)).toBe(true);
    expect(Buffer.from(joinChunks(chunks)).equals(Buffer.from(data))).toBe(true);
  });
  it('vazio => nenhum pedaço', () => {
    expect(splitChunks(new Uint8Array())).toEqual([]);
    expect(joinChunks([])).toEqual(new Uint8Array());
  });
});

describe('sessionDeadline', () => {
  const now = 1_700_000_000_000;
  it('usa o exp do token quando ele vence antes de 10 min', () => {
    expect(sessionDeadline(String(now / 1000 + 60), now)).toBe(now + 60_000);
  });
  it('limita a 10 min mesmo com token de vida longa', () => {
    expect(sessionDeadline(String(now / 1000 + 3600), now)).toBe(now + MAX_SESSION_MS);
  });
  it('devolve prazo no passado para token aceito pela tolerância de relógio', () => {
    expect(sessionDeadline(String(now / 1000 - 30), now)).toBeLessThan(now);
  });
  it.each([null, '', 'abc', '0', '-5'])('falha fechada com exp %j', (exp) => {
    expect(sessionDeadline(exp, now)).toBeNull();
  });
});
