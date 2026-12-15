/**
 * Exportação do documento.
 *
 * Decisão sobre PDF: em vez de embutir uma biblioteca pesada (html2pdf/jsPDF,
 * centenas de KB e fontes rasterizadas), abrimos o HTML num iframe oculto com
 * CSS de impressão limpo e chamamos `print()`. O usuário escolhe "Salvar como
 * PDF" no diálogo do navegador: texto selecionável, paginação correta, zero
 * dependência. O iframe é `sandbox` SEM `allow-scripts`, então mesmo que o HTML
 * contivesse um <script> ele não executaria.
 */
import { htmlToMarkdown } from './markdown'
import { slugifyFilename } from './utils'

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const PRINT_CSS = `
  @page { margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font: 11.5pt/1.6 Georgia, 'Times New Roman', serif; color: #111; margin: 0; }
  h1.doc-title { font: 700 24pt/1.2 system-ui, sans-serif; margin: 0 0 14pt; }
  h1, h2, h3 { font-family: system-ui, sans-serif; line-height: 1.25; break-after: avoid; }
  h1 { font-size: 20pt; } h2 { font-size: 16pt; } h3 { font-size: 13pt; }
  p { margin: 0 0 8pt; orphans: 3; widows: 3; }
  a { color: #1d4ed8; text-decoration: underline; }
  blockquote { margin: 8pt 0; padding: 2pt 12pt; border-left: 3pt solid #999; color: #444; }
  code { font: 10pt ui-monospace, Consolas, monospace; background: #f1f1f1; padding: 0 2pt; border-radius: 2pt; }
  pre { background: #f6f6f6; border: 1px solid #ddd; padding: 8pt; white-space: pre-wrap; word-break: break-word; break-inside: avoid; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: 8pt 0; break-inside: avoid; }
  th, td { border: 1px solid #888; padding: 4pt 6pt; text-align: left; vertical-align: top; }
  th { background: #eee; }
  td p, th p { margin: 0; }
  img { max-width: 100%; height: auto; break-inside: avoid; }
  hr { border: 0; border-top: 1px solid #999; margin: 12pt 0; }
  ul[data-type="taskList"] { list-style: none; padding-left: 4pt; }
  ul[data-type="taskList"] li { display: flex; gap: 6pt; }
  ul[data-type="taskList"] li > label { flex: none; }
  ul[data-type="taskList"] li > div > p { margin: 0; }
`

export function buildPrintDocument(title: string, html: string): string {
  const safeTitle = escapeHtml(title || 'Documento')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${PRINT_CSS}</style></head><body><h1 class="doc-title">${safeTitle}</h1>${html}</body></html>`
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Baixa o documento como arquivo .md (título como H1 no topo). */
export function exportMarkdown(title: string, html: string): void {
  const body = htmlToMarkdown(html)
  const heading = title ? `# ${title.replace(/\r?\n/g, ' ')}\n\n` : ''
  triggerDownload(new Blob([heading + body], { type: 'text/markdown;charset=utf-8' }), `${slugifyFilename(title)}.md`)
}

/** Abre o diálogo de impressão do navegador com o documento formatado ("Salvar como PDF"). */
export function exportPdf(title: string, html: string): void {
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.tabIndex = -1
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden'
  // sem allow-scripts: nada executa dentro do iframe. allow-modals é necessário para print().
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals')
  const cleanup = () => setTimeout(() => iframe.remove(), 1000)
  iframe.onload = () => {
    const win = iframe.contentWindow
    if (!win) return cleanup()
    win.addEventListener('afterprint', cleanup)
    // Alguns navegadores não disparam afterprint; garante a limpeza.
    setTimeout(() => iframe.remove(), 5 * 60_000)
    win.focus()
    win.print()
  }
  iframe.srcdoc = buildPrintDocument(title, html)
  document.body.appendChild(iframe)
}
