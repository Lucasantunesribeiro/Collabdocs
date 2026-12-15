/** Persistência em pedaços (≤ 1 MB) do estado Yjs. Funções puras; o SQL fica no Durable Object. */

export const CHUNK_BYTES = 1024 * 1024;

export function splitChunks(data: Uint8Array, size = CHUNK_BYTES): Uint8Array[] {
  if (data.byteLength === 0) return [];
  const chunks: Uint8Array[] = [];
  for (let offset = 0; offset < data.byteLength; offset += size) {
    chunks.push(data.subarray(offset, Math.min(offset + size, data.byteLength)));
  }
  return chunks;
}

export function joinChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}
