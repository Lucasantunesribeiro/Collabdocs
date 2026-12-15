import { YServer } from 'y-partyserver';
import { Doc, applyUpdate, encodeStateAsUpdate } from 'yjs';
import type { Connection, ConnectionContext, WSMessage } from 'partyserver';
import { logger } from '../lib/logger';
import { isCollabRole, type CollabRole } from './token';
import {
  CLOSE_POLICY_VIOLATION,
  CLOSE_RATE_LIMITED,
  MAX_CONNECTIONS_PER_ROOM,
  MAX_MESSAGE_BYTES,
  MessageRateLimiter,
  messageSize,
} from './limits';
import { shouldDiscardForReadOnly } from './protocol';
import { joinChunks, splitChunks } from './persistence';

interface ConnState {
  userId: string;
  name: string;
  role: CollabRole;
}

/**
 * Sala de colaboração (um Durable Object por documento), baseada em Yjs/CRDT.
 * Mesmo nome de classe e binding COLLAB_SESSIONS de antes: a migração v1
 * (`new_sqlite_classes`) já garante armazenamento SQLite, não precisa de migração nova.
 *
 * Confiança: o Worker (workers/index.ts) já validou o token e repassou
 * x-collab-user/name/role. O papel vem da API .NET dentro do token (vida de 10 min).
 */
export class DocumentSession extends YServer {
  // Debounce de 2 s, espera máxima de 10 s (contrato, seção 4).
  static callbackOptions = { debounceWait: 2_000, debounceMaxWait: 10_000, timeout: 5_000 };

  // Sem hibernação: o documento Yjs e a presença vivem na memória enquanto houver sócios.
  // Com hibernação, cada mensagem acordaria o DO e recarregaria o estado do SQLite.
  static options = { hibernate: false };

  private readonly limiters = new Map<string, MessageRateLimiter>();
  private dirty = false;

  async onStart(): Promise<void> {
    this.ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS ydoc_chunks (idx INTEGER PRIMARY KEY, data BLOB NOT NULL)'
    );
    await super.onStart();
    // Registrado depois do super: o carregamento inicial não conta como alteração.
    this.document.on('update', () => {
      this.dirty = true;
    });
  }

  /** Lê o estado salvo (pedaços em ordem) e devolve um Doc; a biblioteca o aplica ao documento vivo. */
  async onLoad(): Promise<Doc | void> {
    const rows = this.ctx.storage.sql
      .exec<{ data: ArrayBuffer }>('SELECT data FROM ydoc_chunks ORDER BY idx')
      .toArray();
    if (rows.length === 0) return;
    const doc = new Doc();
    applyUpdate(doc, joinChunks(rows.map((r) => new Uint8Array(r.data))));
    return doc;
  }

  /** Grava o estado completo em pedaços de até 1 MB, dentro de uma transação (tudo ou nada). */
  async onSave(): Promise<void> {
    const chunks = splitChunks(encodeStateAsUpdate(this.document));
    this.ctx.storage.transactionSync(() => {
      const sql = this.ctx.storage.sql;
      sql.exec('DELETE FROM ydoc_chunks');
      chunks.forEach((chunk, idx) => {
        sql.exec('INSERT INTO ydoc_chunks (idx, data) VALUES (?, ?)', idx, chunk);
      });
    });
    this.dirty = false;
  }

  /** Recusa a 51ª conexão antes de aceitar o upgrade. */
  async fetch(request: Request): Promise<Response> {
    if (
      request.headers.get('Upgrade')?.toLowerCase() === 'websocket' &&
      [...this.getConnections()].length >= MAX_CONNECTIONS_PER_ROOM
    ) {
      logger.warn('sala cheia', { room: this.name });
      return new Response(JSON.stringify({ error: 'Sala cheia', code: 'SALA_CHEIA' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '5' },
      });
    }
    return super.fetch(request);
  }

  onConnect(connection: Connection, ctx: ConnectionContext): void | Promise<void> {
    const h = ctx.request.headers;
    const role = h.get('x-collab-role');
    const userId = h.get('x-collab-user');
    if (!isCollabRole(role) || !userId) {
      // Só chega aqui se alguém falar com o DO sem passar pelo Worker.
      connection.close(CLOSE_POLICY_VIOLATION, 'identidade ausente');
      return;
    }
    // Segunda barreira contra corrida: várias conexões podem passar da checagem do fetch.
    if ([...this.getConnections()].length > MAX_CONNECTIONS_PER_ROOM) {
      connection.close(CLOSE_POLICY_VIOLATION, 'sala cheia');
      return;
    }
    let name = '';
    try {
      name = decodeURIComponent(h.get('x-collab-name') ?? '');
    } catch {
      /* nome malformado: segue vazio */
    }
    connection.setState({ userId, name, role } satisfies ConnState);
    this.limiters.set(connection.id, new MessageRateLimiter());
    logger.info('conexão aberta', { room: this.name, userId, role });
    return super.onConnect(connection, ctx);
  }

  /**
   * Gancho nativo do y-partyserver: devolve true => syncStep2/update são ignorados.
   * Falha fechada: qualquer coisa diferente de owner/editor é somente leitura.
   */
  isReadOnly(connection: Connection): boolean {
    const role = (connection.state as ConnState | null)?.role;
    return role !== 'owner' && role !== 'editor';
  }

  onMessage(connection: Connection, message: WSMessage): void {
    // 1) Limites por conexão: mensagem grande ou enxurrada => fecha com 1008.
    if (messageSize(message) > MAX_MESSAGE_BYTES) {
      logger.warn('mensagem acima do limite', { room: this.name, conn: connection.id });
      connection.close(CLOSE_POLICY_VIOLATION, 'mensagem grande demais');
      return;
    }
    let limiter = this.limiters.get(connection.id);
    if (!limiter) {
      limiter = new MessageRateLimiter();
      this.limiters.set(connection.id, limiter);
    }
    if (!limiter.hit()) {
      logger.warn('excesso de mensagens', { room: this.name, conn: connection.id });
      connection.close(CLOSE_RATE_LIMITED, 'excesso de mensagens');
      return;
    }

    // 2) Defesa em profundidade para leitores (ver protocol.ts): o descarte também
    // acontece aqui, antes da biblioteca, além do gancho isReadOnly.
    if (typeof message !== 'string' && this.isReadOnly(connection)) {
      const bytes =
        message instanceof ArrayBuffer
          ? new Uint8Array(message)
          : new Uint8Array(message.buffer, message.byteOffset, message.byteLength);
      if (shouldDiscardForReadOnly(bytes)) {
        logger.warn('escrita de leitor descartada', {
          room: this.name,
          userId: (connection.state as ConnState | null)?.userId,
        });
        return;
      }
    }
    super.onMessage(connection, message);
  }

  /** Mensagens de texto personalizadas não são usadas: ignora em silêncio. */
  onCustomMessage(): void {}

  async onClose(
    connection: Connection,
    code: number,
    reason: string,
    wasClean: boolean
  ): Promise<void> {
    this.limiters.delete(connection.id);
    await super.onClose(connection, code, reason, wasClean);
    // Última pessoa saiu: grava já, sem esperar o debounce (o DO pode ser descartado logo depois).
    if (this.dirty && [...this.getConnections()].length === 0) {
      try {
        await this.onSave();
      } catch (err) {
        logger.error('falha ao salvar ao fechar sala', err, { room: this.name });
      }
    }
  }
}
