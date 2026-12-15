import type { Metadata } from 'next'
import DocumentShell from './DocumentShell'

export const metadata: Metadata = { title: 'Documento' }

type Props = { params: Promise<{ id: string }> }

export default async function DocumentPage({ params }: Props) {
  const { id } = await params
  return <DocumentShell id={id} />
}
