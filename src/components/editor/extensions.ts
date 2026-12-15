import type { Extensions } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { CharacterCount, Placeholder } from '@tiptap/extensions'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import Collaboration from '@tiptap/extension-collaboration'
import CollaborationCaret from '@tiptap/extension-collaboration-caret'
import type * as Y from 'yjs'
import { isAllowedLinkUri, safeColor } from './utils'

/** Só <img src="https://...">: imagens http/data/javascript vindas de HTML antigo são descartadas. */
const SecureImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src^="https://"]' }]
  },
}).configure({ allowBase64: false, inline: false })

function renderCaret(user: Record<string, unknown>): HTMLElement {
  const color = safeColor(user.color)
  const caret = document.createElement('span')
  caret.className = 'cd-caret'
  caret.style.setProperty('--cd-caret-color', color)
  const label = document.createElement('span')
  label.className = 'cd-caret-label'
  // textContent: o nome vem de outro cliente e nunca deve ser interpretado como HTML.
  label.textContent = typeof user.name === 'string' ? user.name.slice(0, 60) : ''
  caret.appendChild(label)
  return caret
}

export interface ExtensionOptions {
  ydoc: Y.Doc
  provider: unknown | null
  user: { name: string; color: string }
  placeholder: string
}

export function buildExtensions({ ydoc, provider, user, placeholder }: ExtensionOptions): Extensions {
  const extensions: Extensions = [
    StarterKit.configure({
      undoRedo: false, // o histórico vem do Yjs (Collaboration); os dois juntos conflitam
      heading: { levels: [1, 2, 3] },
      link: {
        openOnClick: false, // abrimos com Ctrl/Cmd+clique no componente
        autolink: true,
        defaultProtocol: 'https',
        protocols: ['http', 'https', 'mailto'],
        isAllowedUri: (url: string) => isAllowedLinkUri(url),
        HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' },
      },
    }),
    Placeholder.configure({ placeholder }),
    CharacterCount,
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({ table: { resizable: false } }),
    SecureImage,
    Collaboration.configure({ document: ydoc }),
  ]
  if (provider) {
    extensions.push(
      CollaborationCaret.configure({
        provider,
        user,
        render: renderCaret,
        selectionRender: (u: Record<string, unknown>) => ({
          nodeName: 'span',
          class: 'cd-selection',
          style: `--cd-caret-color: ${safeColor(u.color)}`,
        }),
      }),
    )
  }
  return extensions
}
