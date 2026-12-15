/** Limites por conexão e por sala (contrato, seção 4). Lógica pura, testável em Node. */

export const MAX_MESSAGE_BYTES = 1024 * 1024; // 1 MB
// Uma tecla gera ~2 mensagens (update Yjs + awareness). Quem digita rápido (~15 caracteres/s) chega
// a ~300 em 10 s; 1000 deixa folga para humanos e ainda corta um laço de enxurrada.
export const MAX_MESSAGES_PER_WINDOW = 1000;
export const RATE_WINDOW_MS = 10_000;
export const MAX_CONNECTIONS_PER_ROOM = 50;
export const CLOSE_POLICY_VIOLATION = 1008;
/**
 * Enxurrada de mensagens: código de aplicação (faixa 4000-4999), separado do 1008, para o cliente
 * tratar como corte transitório (reconecta e reenvia o que faltou) e não como falta de permissão.
 */
export const CLOSE_RATE_LIMITED = 4429;
/**
 * Autorização da sessão venceu (exp do token ou teto de 10 min). Também transitório: o cliente
 * reconecta com token novo, e é aí que a API .NET reconfere o papel. Assim, uma revogação
 * (ou rebaixamento de editor para leitor) vale em até 10 min mesmo com o WebSocket aberto.
 */
export const CLOSE_SESSION_EXPIRED = 4401;
export const MAX_SESSION_MS = 10 * 60_000;

/**
 * Prazo da sessão em ms: o menor entre o exp do token (segundos, vindo do Worker em
 * x-collab-exp) e agora + 10 min. Devolve null se o exp estiver ausente ou ilegível.
 */
export function sessionDeadline(expHeader: string | null, now: number = Date.now()): number | null {
  const exp = Number(expHeader);
  if (!expHeader || !Number.isFinite(exp) || exp <= 0) return null;
  return Math.min(exp * 1000, now + MAX_SESSION_MS);
}

export function messageSize(message: string | ArrayBuffer | ArrayBufferView): number {
  if (typeof message === 'string') return new TextEncoder().encode(message).byteLength;
  return message.byteLength;
}

/** Janela deslizante simples: guarda os instantes das últimas mensagens. */
export class MessageRateLimiter {
  private readonly stamps: number[] = [];

  constructor(
    private readonly max = MAX_MESSAGES_PER_WINDOW,
    private readonly windowMs = RATE_WINDOW_MS
  ) {}

  /** Registra uma mensagem; devolve false se estourou o limite da janela. */
  hit(now: number = Date.now()): boolean {
    const cutoff = now - this.windowMs;
    while (this.stamps.length > 0 && this.stamps[0] <= cutoff) this.stamps.shift();
    this.stamps.push(now);
    return this.stamps.length <= this.max;
  }
}

/**
 * Confere o cabeçalho Origin contra a lista (vírgulas).
 * Navegadores sempre enviam Origin no upgrade de WebSocket, e o navegador NÃO aplica
 * CORS a WebSocket: sem esta checagem, qualquer site abriria a conexão com o token da vítima.
 * Cliente sem Origin (não é navegador: Node, curl) passa; o token continua obrigatório.
 */
export const DEFAULT_ALLOWED_ORIGINS = 'http://localhost:3000,https://collabdocs-app.vercel.app';

export function isOriginAllowed(origin: string | null, allowedEnv: string | undefined): boolean {
  if (origin === null) return true;
  const list = (allowedEnv && allowedEnv.trim() ? allowedEnv : DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return list.includes(origin);
}
