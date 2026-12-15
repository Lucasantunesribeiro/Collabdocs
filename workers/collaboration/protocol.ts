/**
 * Classificação de mensagens do protocolo y-protocols (sync/awareness).
 *
 * Por que existe: o y-partyserver 2.x tem o gancho nativo `isReadOnly(connection)`, que já
 * descarta syncStep2 e update de quem for somente leitura. Mesmo assim classificamos a
 * mensagem aqui, ANTES de entregá-la à biblioteca, por defesa em profundidade: se uma
 * versão futura mudar o comportamento do gancho, o leitor continua sem conseguir escrever,
 * e conseguimos registrar a tentativa em log.
 *
 * Formato: varUint(tipo externo) + corpo.
 *   tipo 0 (sync): varUint(subtipo) -> 0 = syncStep1 (pede estado), 1 = syncStep2 (envia
 *                  estado), 2 = update (alteração incremental)
 *   tipo 1 (awareness): cursor e presença, não altera o texto.
 */

export type MessageKind =
  | 'sync-step1'
  | 'sync-step2'
  | 'sync-update'
  | 'awareness'
  | 'unknown'
  | 'invalid';

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;

/** Lê um varUint (7 bits por byte, bit 0x80 = continua). Lança se a mensagem acabar antes. */
function readVarUint(data: Uint8Array, cursor: { pos: number }): number {
  let result = 0;
  let shift = 0;
  while (true) {
    if (cursor.pos >= data.length) throw new Error('mensagem truncada');
    const byte = data[cursor.pos++];
    result += (byte & 0x7f) * 2 ** shift;
    if (byte < 0x80) return result;
    shift += 7;
    if (shift > 35) throw new Error('varUint grande demais');
  }
}

export function classifyMessage(data: Uint8Array): MessageKind {
  try {
    const cursor = { pos: 0 };
    const outer = readVarUint(data, cursor);
    if (outer === MESSAGE_AWARENESS) return 'awareness';
    if (outer !== MESSAGE_SYNC) return 'unknown';
    const inner = readVarUint(data, cursor);
    if (inner === 0) return 'sync-step1';
    if (inner === 1) return 'sync-step2';
    if (inner === 2) return 'sync-update';
    return 'unknown';
  } catch {
    return 'invalid';
  }
}

/** Tipos que escrevem no documento. Só quem pode editar deve conseguir enviá-los. */
export function isDocumentWrite(kind: MessageKind): boolean {
  return kind === 'sync-step2' || kind === 'sync-update';
}

/** Decide se a mensagem deve ser descartada para uma conexão sem permissão de edição. */
export function shouldDiscardForReadOnly(data: Uint8Array): boolean {
  // Mensagem ilegível também é descartada: leitor não precisa enviar nada fora do protocolo.
  const kind = classifyMessage(data);
  return isDocumentWrite(kind) || kind === 'unknown' || kind === 'invalid';
}
