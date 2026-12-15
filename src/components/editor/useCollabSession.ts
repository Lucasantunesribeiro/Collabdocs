'use client'

import { useEffect, useRef, useState } from 'react'
import * as Y from 'yjs'
import YProvider from 'y-partyserver/provider'
import {
  base64ToBytes,
  isDeniedCloseCode,
  isDeniedError,
  parseCollabUrl,
  safeColor,
} from './utils'
import type { ConnectionState, Peer } from './types'
import { AwarenessScheduler, nextReconnectAttempt, reconnectDelay } from './collabPacing'

export interface CollabToken {
  token: string
  url: string
}

export interface CollabSession {
  ydoc: Y.Doc
  /** null enquanto offline/negado: o editor funciona só com o Y.Doc local. */
  provider: YProvider | null
}

interface Options {
  docId: string
  initialYjsState: string | null
  fetchCollabToken: () => Promise<CollabToken>
}

/** Token reaproveitado se tiver menos que isto (a vida do token é 10 min). */
const TOKEN_REUSE_MS = 5 * 60_000

/**
 * Cria o Y.Doc, aplica o estado salvo ANTES de conectar e abre o YProvider.
 *
 * Renovação do token: o YProvider aceita `params` como função assíncrona e a chama
 * a cada (re)conexão. Na primeira conexão usamos o token que já buscamos (precisamos
 * da URL antes de criar o provider); nas seguintes, buscamos um novo se o anterior
 * tiver mais de 5 min. O WebSocket aberto não depende da expiração: o token só é
 * conferido no upgrade.
 *
 * Deve ser usado com `key={docId}` no pai; o efeito só reage a `docId`.
 */
export function useCollabSession({ docId, initialYjsState, fetchCollabToken }: Options) {
  const [session, setSession] = useState<CollabSession | null>(null)
  const [connection, setConnection] = useState<ConnectionState>('connecting')
  const [synced, setSynced] = useState(false)
  const [peers, setPeers] = useState<Peer[]>([])

  const fetchRef = useRef(fetchCollabToken)
  fetchRef.current = fetchCollabToken
  const initialStateRef = useRef(initialYjsState)

  useEffect(() => {
    let cancelled = false
    let denied = false
    let everConnected = false
    let retryTimer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0
    let provider: YProvider | null = null
    const cleanups: Array<() => void> = []

    const ydoc = new Y.Doc()
    if (initialStateRef.current) {
      try {
        Y.applyUpdate(ydoc, base64ToBytes(initialStateRef.current), 'initial')
      } catch (error) {
        console.error('[editor] estado Yjs inicial inválido; seguindo sem ele', error)
      }
    }

    setSession(null)
    setSynced(false)
    setPeers([])
    setConnection('connecting')

    const markDenied = () => {
      if (denied) return
      denied = true
      setConnection('denied')
      provider?.disconnect()
    }

    const offlineNow = () => typeof navigator !== 'undefined' && navigator.onLine === false

    const createProvider = (first: CollabToken) => {
      const { host, protocol } = parseCollabUrl(first.url)
      let pending: CollabToken | null = first
      let last: { token: string; at: number } = { token: first.token, at: Date.now() }

      const p = new YProvider(host, docId, ydoc, {
        party: 'collab-sessions',
        protocol,
        // A espera entre tentativas é nossa (backoff com jitter em _reconnectWS abaixo); a do provider fica zerada.
        maxBackoffTime: 0,
        // Nunca lança: o provider ignora/propaga mal erros aqui. Em falha de rede reaproveita o token anterior.
        params: async () => {
          if (pending) {
            const t = pending
            pending = null
            return { token: t.token }
          }
          if (Date.now() - last.at < TOKEN_REUSE_MS) return { token: last.token }
          try {
            const t = await fetchRef.current()
            last = { token: t.token, at: Date.now() }
            return { token: t.token }
          } catch (error) {
            if (isDeniedError(error)) markDenied()
            else console.warn('[editor] não foi possível renovar o token de colaboração', error)
            return { token: last.token }
          }
        },
      })
      provider = p

      // Reconexão: o provider espera só 100 ms fixos depois de uma conexão aberta cair.
      // Trocamos por backoff exponencial com jitter, que respeita o 4429 do Worker.
      let attempt = 0
      let openedAt: number | null = null
      let reconnectTimer: ReturnType<typeof setTimeout> | undefined
      const reconnectNow = p._reconnectWS.bind(p)
      p._reconnectWS = () =>
        new Promise<void>((resolve) => {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = undefined
            if (cancelled || denied || !p.shouldConnect) return resolve()
            resolve(reconnectNow())
          }, reconnectDelay(attempt))
        })

      // Cursor (awareness) em ritmo controlado: no lugar do envio imediato do provider.
      const awareness = p.awareness
      const pacer = new AwarenessScheduler({
        send: (ids) => {
          // Cliente removido ao cair a conexão perde o `meta`; codificá-lo lançaria erro.
          const live = ids.filter((id) => awareness.meta.has(id))
          if (live.length) p._awarenessUpdateHandler({ added: [], updated: live, removed: [] }, null)
        },
      })
      awareness.off('change', p._awarenessUpdateHandler)
      const onAwarenessOut = (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: unknown,
      ) => {
        // Mudança que veio do servidor: ele já repassou a todos, devolver seria eco.
        if (origin === p) return
        pacer.push([...added, ...updated, ...removed])
      }
      awareness.on('change', onAwarenessOut)
      const onDocUpdate = (_update: Uint8Array, origin: unknown) => {
        if (origin !== p) pacer.noteEdit()
      }
      ydoc.on('update', onDocUpdate)

      const onStatus = ({ status }: { status: string }) => {
        if (denied || cancelled) return
        if (status === 'connected') {
          openedAt = Date.now()
          everConnected = true
          setConnection('connected')
        } else if (status === 'connecting') {
          setConnection(offlineNow() ? 'offline' : everConnected ? 'reconnecting' : 'connecting')
        } else {
          setConnection(offlineNow() ? 'offline' : everConnected ? 'reconnecting' : 'connecting')
        }
      }
      const onClose = (event: { code?: number } | undefined) => {
        if (isDeniedCloseCode(event?.code)) return markDenied()
        attempt = nextReconnectAttempt(attempt, event?.code, openedAt === null ? null : Date.now() - openedAt)
        openedAt = null
      }
      const onSync = (isSynced: boolean) => {
        if (!cancelled) setSynced(isSynced)
      }
      p.on('status', onStatus)
      p.on('connection-close', onClose)
      p.on('sync', onSync)

      const onAwareness = () => {
        const seen = new Set<string>()
        const list: Peer[] = []
        awareness.getStates().forEach((state, clientId) => {
          if (clientId === awareness.clientID) return
          const user = (state as { user?: { name?: unknown; color?: unknown } }).user
          if (!user || typeof user.name !== 'string' || !user.name) return
          const peer = { name: user.name.slice(0, 60), color: safeColor(user.color) }
          const key = `${peer.name}|${peer.color}`
          if (seen.has(key)) return
          seen.add(key)
          list.push(peer)
        })
        if (!cancelled) {
          setPeers((prev) =>
            prev.length === list.length && prev.every((x, i) => x.name === list[i].name && x.color === list[i].color)
              ? prev
              : list,
          )
        }
      }
      awareness.on('change', onAwareness)

      const onOffline = () => !denied && setConnection('offline')
      const onOnline = () => {
        if (denied) return
        setConnection(everConnected ? 'reconnecting' : 'connecting')
        if (!p.wsconnected && !p.wsconnecting && p.shouldConnect) void p.connect()
      }
      window.addEventListener('offline', onOffline)
      window.addEventListener('online', onOnline)

      cleanups.push(() => {
        p.off('status', onStatus)
        p.off('connection-close', onClose)
        p.off('sync', onSync)
        awareness.off('change', onAwareness)
        awareness.off('change', onAwarenessOut)
        ydoc.off('update', onDocUpdate)
        pacer.dispose()
        if (reconnectTimer) clearTimeout(reconnectTimer)
        window.removeEventListener('offline', onOffline)
        window.removeEventListener('online', onOnline)
        p.destroy()
      })

      setSession({ ydoc, provider: p })
    }

    const start = async () => {
      try {
        const first = await fetchRef.current()
        if (cancelled) return
        createProvider(first)
      } catch (error) {
        if (cancelled) return
        if (isDeniedError(error)) {
          denied = true
          setConnection('denied')
          setSession({ ydoc, provider: null })
          return
        }
        console.warn('[editor] token de colaboração indisponível; editando localmente e tentando de novo', error)
        setConnection(offlineNow() ? 'offline' : 'reconnecting')
        setSession((s) => s ?? { ydoc, provider: null })
        attempt++
        retryTimer = setTimeout(start, Math.min(30_000, 1000 * 2 ** attempt))
      }
    }
    void start()

    return () => {
      cancelled = true
      if (retryTimer) clearTimeout(retryTimer)
      cleanups.forEach((fn) => fn())
      ydoc.destroy()
    }
  }, [docId])

  return { session, connection, synced, peers }
}
