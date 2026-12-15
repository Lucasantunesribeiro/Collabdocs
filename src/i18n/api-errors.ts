import type { Lang } from './lang'

export type ErrorKind =
  | 'unauthorized' | 'forbidden' | 'notFound' | 'conflict' | 'tooLarge'
  | 'rateLimited' | 'server' | 'network' | 'badRequest' | 'unknown'

export const API_ERROR_MESSAGES: Record<Lang, Record<ErrorKind, string>> = {
  pt: {
    unauthorized: 'Sua sessão expirou. Entre novamente para continuar.',
    forbidden: 'Você não tem permissão para fazer isso neste documento.',
    notFound: 'Não encontramos o que você procura. Pode ter sido excluído ou o link está incorreto.',
    conflict: 'Outra pessoa alterou isto antes de você. Recarregue e tente de novo.',
    tooLarge: 'O conteúdo é grande demais para ser salvo.',
    rateLimited: 'Muitas requisições em pouco tempo. Aguarde alguns segundos e tente de novo.',
    server: 'O servidor está com problemas ou acordando. Tente novamente em instantes.',
    network: 'Sem conexão com o servidor. Verifique sua internet e tente de novo.',
    badRequest: 'Os dados enviados não são válidos.',
    unknown: 'Algo deu errado. Tente novamente.',
  },
  en: {
    unauthorized: 'Your session has expired. Sign in again to continue.',
    forbidden: 'You do not have permission to do this on this document.',
    notFound: 'We could not find what you are looking for. It may have been deleted or the link is wrong.',
    conflict: 'Someone else changed this before you. Reload and try again.',
    tooLarge: 'The content is too large to be saved.',
    rateLimited: 'Too many requests in a short time. Wait a few seconds and try again.',
    server: 'The server is having problems or waking up. Try again in a moment.',
    network: 'Cannot reach the server. Check your connection and try again.',
    badRequest: 'The submitted data is not valid.',
    unknown: 'Something went wrong. Please try again.',
  },
}

export function errorKindFromStatus(status: number): ErrorKind {
  if (status === 0) return 'network'
  if (status === 400 || status === 422) return 'badRequest'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'notFound'
  if (status === 409) return 'conflict'
  if (status === 413) return 'tooLarge'
  if (status === 429) return 'rateLimited'
  if (status >= 500) return 'server'
  return 'unknown'
}
