'use client'

import { Crown, Eye, Pencil } from 'lucide-react'
import { useT } from '@/i18n/provider'
import type { Role } from '@/types/api'

const STYLE: Record<Role, { icon: typeof Crown; cls: string }> = {
  owner: { icon: Crown, cls: 'bg-accent-soft text-accent' },
  editor: { icon: Pencil, cls: 'bg-surface2 text-ink' },
  viewer: { icon: Eye, cls: 'bg-warn-soft text-warn' },
}

export default function RoleBadge({ role }: { role: Role }) {
  const { t } = useT()
  const { icon: Icon, cls } = STYLE[role]
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>
      <Icon size={12} aria-hidden /> {t(`role.${role}`)}
    </span>
  )
}
