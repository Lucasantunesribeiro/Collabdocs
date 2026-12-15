import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import {
  classifyMessage,
  isDocumentWrite,
  shouldDiscardForReadOnly,
} from '../../workers/collaboration/protocol';

// Mensagens reais geradas pelas mesmas bibliotecas que o cliente usa.
function syncStep1(doc: Y.Doc): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeSyncStep1(e, doc);
  return encoding.toUint8Array(e);
}
function syncStep2(doc: Y.Doc): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeSyncStep2(e, doc);
  return encoding.toUint8Array(e);
}
function updateMsg(): Uint8Array {
  const doc = new Y.Doc();
  let update = new Uint8Array();
  doc.on('update', (u: Uint8Array) => (update = u));
  doc.getText('t').insert(0, 'oi');
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeUpdate(e, update);
  return encoding.toUint8Array(e);
}
function awarenessMsg(): Uint8Array {
  const doc = new Y.Doc();
  const aw = new awarenessProtocol.Awareness(doc);
  aw.setLocalState({ user: { name: 'x' } });
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 1);
  encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(aw, [doc.clientID]));
  return encoding.toUint8Array(e);
}

describe('classifyMessage', () => {
  const doc = new Y.Doc();
  it('reconhece syncStep1, syncStep2, update e awareness', () => {
    expect(classifyMessage(syncStep1(doc))).toBe('sync-step1');
    expect(classifyMessage(syncStep2(doc))).toBe('sync-step2');
    expect(classifyMessage(updateMsg())).toBe('sync-update');
    expect(classifyMessage(awarenessMsg())).toBe('awareness');
  });

  it('trata lixo como unknown/invalid', () => {
    expect(classifyMessage(new Uint8Array([]))).toBe('invalid');
    expect(classifyMessage(new Uint8Array([0]))).toBe('invalid');
    expect(classifyMessage(new Uint8Array([9, 9]))).toBe('unknown');
    expect(classifyMessage(new Uint8Array([0, 9]))).toBe('unknown');
    expect(classifyMessage(new Uint8Array([0xff, 0xff, 0xff]))).toBe('invalid');
  });
});

describe('filtro de leitor (viewer)', () => {
  const doc = new Y.Doc();

  it('descarta update de documento', () => {
    expect(isDocumentWrite(classifyMessage(updateMsg()))).toBe(true);
    expect(shouldDiscardForReadOnly(updateMsg())).toBe(true);
  });

  it('descarta syncStep2 (também grava estado)', () => {
    expect(shouldDiscardForReadOnly(syncStep2(doc))).toBe(true);
  });

  it('aceita syncStep1 (só pede o estado)', () => {
    expect(shouldDiscardForReadOnly(syncStep1(doc))).toBe(false);
  });

  it('aceita awareness (cursor e presença)', () => {
    expect(shouldDiscardForReadOnly(awarenessMsg())).toBe(false);
  });

  it('descarta mensagens ilegíveis ou desconhecidas', () => {
    expect(shouldDiscardForReadOnly(new Uint8Array([9, 9]))).toBe(true);
    expect(shouldDiscardForReadOnly(new Uint8Array([]))).toBe(true);
  });
});
