/**
 * HTML do Tiptap -> Markdown (GFM). Usa turndown + turndown-plugin-gfm.
 * No navegador o turndown usa o DOMParser nativo; em node (testes) usa domino.
 */
import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'

function createService(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    emDelimiter: '*',
    hr: '---',
  })
  service.use(gfm)
  service.keep(['u']) // sublinhado não existe em Markdown: mantém a tag

  // O plugin gfm usa "~" simples; "~~" é a forma canônica e aceita em qualquer renderizador.
  service.addRule('strikethroughDouble', {
    filter: ['del', 's', 'strike'] as unknown as TurndownService.Filter,
    replacement: (content) => `~~${content}~~`,
  })
  // Item de tarefa do Tiptap: <li data-type="taskItem" data-checked="true"><label><input/>..</label><div><p>texto</p></div></li>
  service.addRule('tiptapTaskItem', {
    filter: (node) =>
      node.nodeName === 'LI' && (node as HTMLElement).getAttribute('data-type') === 'taskItem',
    replacement: (content, node) => {
      const checked = (node as HTMLElement).getAttribute('data-checked') === 'true'
      const text = content.replace(/^\n+/, '').replace(/\n+$/, '').replace(/\n/gm, '\n  ')
      return `- [${checked ? 'x' : ' '}] ${text}\n`
    },
  })
  // O checkbox/label do item de tarefa não deve gerar texto próprio.
  service.addRule('tiptapTaskLabel', {
    filter: (node) =>
      node.nodeName === 'LABEL' && !!node.parentNode && (node.parentNode as HTMLElement).getAttribute?.('data-type') === 'taskItem',
    replacement: () => '',
  })
  // Células de tabela do Tiptap trazem <p>; em Markdown a célula precisa ficar numa linha só.
  service.addRule('tiptapCellParagraph', {
    filter: (node) =>
      node.nodeName === 'P' && !!node.parentNode && ['TD', 'TH'].includes(node.parentNode.nodeName),
    replacement: (content, node) => {
      const next = (node as HTMLElement).nextSibling
      return content.trim() + (next ? ' ' : '')
    },
  })
  return service
}

let cached: TurndownService | null = null

export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return ''
  cached ??= createService()
  return cached.turndown(html).trim() + '\n'
}
