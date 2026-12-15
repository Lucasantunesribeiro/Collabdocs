'use client'

import { useSyncExternalStore } from 'react'
import { Loader2, WifiOff } from 'lucide-react'
import { useT } from '@/i18n/provider'
import { getWakingServerSnapshot, getWakingSnapshot, subscribeServerStatus } from '@/lib/server-status'

function subscribeOnline(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

/** Faixas globais: sem internet e "servidor acordando". Nunca tela branca sem explicação. */
export default function StatusBanners() {
  const { t } = useT()
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true)
  const waking = useSyncExternalStore(subscribeServerStatus, getWakingSnapshot, getWakingServerSnapshot)

  if (online && !waking) return null
  return (
    <div className="sticky top-0 z-50 flex flex-col" role="status" aria-live="polite">
      {!online && (
        <div className="flex items-center justify-center gap-2 bg-danger-soft px-4 py-2 text-sm font-medium text-danger">
          <WifiOff size={16} aria-hidden /> {t('banner.offline')}
        </div>
      )}
      {waking && (
        <div className="flex items-center justify-center gap-2 bg-warn-soft px-4 py-2 text-sm font-medium text-warn">
          <Loader2 size={16} className="animate-spin" aria-hidden /> {t('banner.waking')}
        </div>
      )}
    </div>
  )
}
