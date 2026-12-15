import type { Metadata } from 'next'
import InviteView from './InviteView'

export const metadata: Metadata = { title: 'Convite' }

type Props = { params: Promise<{ token: string }> }

export default async function InvitePage({ params }: Props) {
  const { token } = await params
  return <InviteView token={token} />
}
