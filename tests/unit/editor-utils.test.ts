import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import * as Y from 'yjs'
import {
  CURSOR_PALETTE, base64ToBytes, bytesToBase64, claimSeed, colorForUser, contrastRatio,
  isAllowedLinkUri, isDeniedCloseCode, isDeniedError, isFragmentEmpty, parseCollabUrl,
  safeColor, shouldSeed, slugifyFilename, validateImage, validateLinkUrl, encodeYjsState,
} from '../../src/components/editor/utils'
import { htmlToMarkdown } from '../../src/components/editor/markdown'
import { buildPrintDocument, escapeHtml } from '../../src/components/editor/export'
import { SaveScheduler } from '../../src/components/editor/saveScheduler'

describe('base64', () => {
  it('faz ida e volta, inclusive em estados grandes', () => {
    const bytes = new Uint8Array(100_000).map((_, i) => i % 251)
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes)
  })
  it('estado Yjs sobrevive ao ciclo', () => {
    const a = new Y.Doc()
    a.getText('t').insert(0, 'olá mundo')
    const b = new Y.Doc()
    Y.applyUpdate(b, base64ToBytes(encodeYjsState(a)))
    expect(b.getText('t').toString()).toBe('olá mundo')
  })
})

describe('cor por usuário', () => {
  it('é estável e vem da paleta', () => {
    expect(colorForUser('user-1')).toBe(colorForUser('user-1'))
    expect(CURSOR_PALETTE).toContain(colorForUser('guest-abc'))
  })
  it('distribui usuários diferentes', () => {
    const set = new Set(Array.from({ length: 60 }, (_, i) => colorForUser(`u${i}`)))
    expect(set.size).toBeGreaterThan(5)
  })
  it('toda cor da paleta tem contraste AA (>= 4.5) com texto branco', () => {
    for (const c of CURSOR_PALETTE) expect(contrastRatio(c, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })
  it('safeColor rejeita injeção de CSS', () => {
    expect(safeColor('red;background:url(x)')).toBe('#475569')
    expect(safeColor('#12ab9F')).toBe('#12ab9F')
  })
})

describe('validateLinkUrl', () => {
  it.each([
    ['https://exemplo.com/a?b=1', 'https://exemplo.com/a?b=1'],
    ['http://exemplo.com', 'http://exemplo.com'],
    ['exemplo.com', 'https://exemplo.com'],
    ['exemplo.com:8080/x', 'https://exemplo.com:8080/x'],
    ['mailto:a@b.com', 'mailto:a@b.com'],
    ['a@b.com', 'mailto:a@b.com'],
  ])('aceita %s', (input, expected) => {
    expect(validateLinkUrl(input)).toEqual({ ok: true, url: expected })
  })
  it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>x', 'vbscript:x', 'file:///etc/passwd', 'tel:123', 'ftp://x.com'])(
    'recusa protocolo perigoso %s', (input) => {
      const r = validateLinkUrl(input)
      expect(r.ok).toBe(false)
    })
  it('recusa vazio, espaços e controle', () => {
    expect(validateLinkUrl('  ')).toEqual({ ok: false, reason: 'empty' })
    expect(validateLinkUrl('https://a b.com').ok).toBe(false)
    expect(validateLinkUrl('java\nscript:alert(1)').ok).toBe(false)
  })
  it('isAllowedLinkUri', () => {
    expect(isAllowedLinkUri('https://x.com')).toBe(true)
    expect(isAllowedLinkUri('/relativo')).toBe(true)
    expect(isAllowedLinkUri('javascript:alert(1)')).toBe(false)
  })
})

describe('validateImage', () => {
  it('aceita https com alt', () => {
    const r = validateImage('https://cdn.exemplo.com/a.png', 'Gráfico de vendas')
    expect(r).toMatchObject({ ok: true, alt: 'Gráfico de vendas' })
  })
  it('exige https', () => {
    expect(validateImage('http://x.com/a.png', 'a')).toEqual({ ok: false, reason: 'protocol' })
    expect(validateImage('data:image/png;base64,AAA', 'a')).toEqual({ ok: false, reason: 'protocol' })
    expect(validateImage('javascript:alert(1)', 'a').ok).toBe(false)
  })
  it('exige alt e recusa credenciais na URL', () => {
    expect(validateImage('https://x.com/a.png', '  ')).toEqual({ ok: false, reason: 'alt_required' })
    expect(validateImage('https://user:pw@x.com/a.png', 'a')).toEqual({ ok: false, reason: 'invalid' })
    expect(validateImage('', 'a')).toEqual({ ok: false, reason: 'empty' })
  })
})

describe('colaboração', () => {
  it('parseCollabUrl', () => {
    expect(parseCollabUrl('https://x.workers.dev')).toEqual({ host: 'x.workers.dev', protocol: 'wss' })
    expect(parseCollabUrl('https://x.workers.dev/')).toEqual({ host: 'x.workers.dev', protocol: 'wss' })
    expect(parseCollabUrl('http://localhost:8787')).toEqual({ host: 'localhost:8787', protocol: 'ws' })
    expect(parseCollabUrl('x.dev')).toEqual({ host: 'x.dev', protocol: undefined })
  })
  it('detecta negação', () => {
    expect(isDeniedCloseCode(1008)).toBe(true)
    expect(isDeniedCloseCode(4003)).toBe(true)
    expect(isDeniedCloseCode(1006)).toBe(false)
    // Enxurrada de mensagens é corte transitório: o provider reconecta, não vira "sem permissão".
    expect(isDeniedCloseCode(4429)).toBe(false)
    expect(isDeniedError({ status: 403 })).toBe(true)
    expect(isDeniedError({ status: 500 })).toBe(false)
    expect(isDeniedError(new Error('HTTP 401'))).toBe(true)
    expect(isDeniedError(new Error('falha de rede'))).toBe(false)
  })
})

describe('semeadura', () => {
  it('shouldSeed', () => {
    const base = { fragmentEmpty: true, alreadySeeded: false, initialHtml: '<p>a</p>', canEdit: true }
    expect(shouldSeed(base)).toBe(true)
    expect(shouldSeed({ ...base, canEdit: false })).toBe(false)
    expect(shouldSeed({ ...base, alreadySeeded: true })).toBe(false)
    expect(shouldSeed({ ...base, fragmentEmpty: false })).toBe(false)
    expect(shouldSeed({ ...base, initialHtml: '   ' })).toBe(false)
  })
  it('claimSeed concede uma única vez', () => {
    const doc = new Y.Doc()
    expect(isFragmentEmpty(doc.getXmlFragment('default'))).toBe(true)
    expect(claimSeed(doc, '<p>x</p>', true)).toBe(true)
    expect(claimSeed(doc, '<p>x</p>', true)).toBe(false)
  })
  it('propaga a marca entre clientes: o segundo não semeia', () => {
    const a = new Y.Doc(), b = new Y.Doc()
    expect(claimSeed(a, '<p>x</p>', true)).toBe(true)
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a))
    expect(claimSeed(b, '<p>x</p>', true)).toBe(false)
  })
  it('fragmento com parágrafo vazio conta como vazio; com texto não', () => {
    const doc = new Y.Doc()
    const frag = doc.getXmlFragment('default')
    frag.insert(0, [new Y.XmlElement('paragraph')])
    expect(isFragmentEmpty(frag)).toBe(true)
    ;(frag.get(0) as Y.XmlElement).insert(0, [new Y.XmlText('oi')])
    expect(isFragmentEmpty(frag)).toBe(false)
  })
  it('não semeia se o papel não edita', () => {
    expect(claimSeed(new Y.Doc(), '<p>x</p>', false)).toBe(false)
  })
})

describe('HTML -> Markdown', () => {
  it('converte títulos, formatação e código cercado', () => {
    const md = htmlToMarkdown('<h1>Título</h1><p>Um <strong>forte</strong> e <em>itálico</em> e <s>risco</s>.</p><pre><code class="language-ts">const a = 1\n</code></pre>')
    expect(md).toContain('# Título')
    expect(md).toContain('**forte**')
    expect(md).toContain('*itálico*')
    expect(md).toContain('~~risco~~')
    expect(md).toContain('```ts\nconst a = 1\n```')
  })
  it('converte tabela do Tiptap (células com <p>)', () => {
    const md = htmlToMarkdown('<table><tbody><tr><th colspan="1" rowspan="1"><p>Nome</p></th><th><p>Valor</p></th></tr><tr><td><p>a</p></td><td><p>1</p></td></tr></tbody></table>')
    expect(md).toContain('| Nome | Valor |')
    expect(md).toContain('| --- | --- |')
    expect(md).toContain('| a | 1 |')
  })
  it('converte lista de tarefas do Tiptap', () => {
    const md = htmlToMarkdown('<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox" checked="checked"><span></span></label><div><p>feito</p></div></li><li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>falta</p></div></li></ul>')
    expect(md).toContain('- [x] feito')
    expect(md).toContain('- [ ] falta')
  })
  it('listas e links', () => {
    const md = htmlToMarkdown('<ul><li><p>a</p></li><li><p>b</p></li></ul><ol><li><p>um</p></li></ol><p><a href="https://x.com">x</a></p>')
    expect(md).toMatch(/-\s+a/)
    expect(md).toMatch(/1\.\s+um/)
    expect(md).toContain('[x](https://x.com)')
  })
  it('vazio devolve string vazia', () => {
    expect(htmlToMarkdown('')).toBe('')
  })
})

describe('exportação', () => {
  it('escapa o título no documento de impressão', () => {
    const doc = buildPrintDocument('<script>alert(1)</script>', '<p>ok</p>')
    expect(doc).not.toContain('<script>alert')
    expect(doc).toContain('&lt;script&gt;')
    expect(doc).toContain('<p>ok</p>')
    expect(escapeHtml(`"'&`)).toBe('&quot;&#39;&amp;')
  })
  it('slugifyFilename', () => {
    expect(slugifyFilename('Reunião de Equipe — 2026!')).toBe('reuniao-de-equipe-2026')
    expect(slugifyFilename('')).toBe('documento')
  })
})

describe('SaveScheduler', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  function make(save = vi.fn().mockResolvedValue(undefined)) {
    const states: string[] = []
    const s = new SaveScheduler({ save, onState: (x) => states.push(x) })
    return { s, save, states }
  }

  it('só salva 3 s depois da última mudança (debounce)', async () => {
    const { s, save } = make()
    s.markDirty()
    await vi.advanceTimersByTimeAsync(2000)
    s.markDirty()
    await vi.advanceTimersByTimeAsync(2000)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1100)
    expect(save).toHaveBeenCalledTimes(1)
  })
  it('respeita espera máxima de 15 s com digitação contínua', async () => {
    const { s, save } = make()
    for (let t = 0; t < 14; t++) { s.markDirty(); await vi.advanceTimersByTimeAsync(1000) }
    expect(save).not.toHaveBeenCalled()
    s.markDirty()
    await vi.advanceTimersByTimeAsync(1100)
    expect(save).toHaveBeenCalledTimes(1)
  })
  it('flush salva na hora e não salva sem mudança', async () => {
    const { s, save, states } = make()
    expect(await s.flush()).toBe(true)
    expect(save).not.toHaveBeenCalled()
    s.markDirty()
    expect(await s.flush()).toBe(true)
    expect(save).toHaveBeenCalledTimes(1)
    expect(states).toEqual(['pending', 'saving', 'saved'])
  })
  it('erro: status error e nova tentativa exponencial sem perder a mudança', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('x')).mockRejectedValueOnce(new Error('x')).mockResolvedValue(undefined)
    const { s, states } = make(save)
    s.markDirty()
    await vi.advanceTimersByTimeAsync(3000)
    expect(save).toHaveBeenCalledTimes(1)
    expect(states.at(-1)).toBe('error')
    await vi.advanceTimersByTimeAsync(2000) // 1ª retentativa (2 s)
    expect(save).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(3900) // ainda não (4 s)
    expect(save).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(200)
    expect(save).toHaveBeenCalledTimes(3)
    expect(states.at(-1)).toBe('saved')
    expect(s.isDirty).toBe(false)
  })
  it('mudança durante o salvamento gera novo salvamento', async () => {
    let release!: () => void
    const save = vi.fn().mockImplementation(() => new Promise<void>((r) => { release = r }))
    const { s } = make(save)
    s.markDirty()
    await vi.advanceTimersByTimeAsync(3000)
    s.markDirty()
    release()
    await vi.advanceTimersByTimeAsync(0)
    expect(save).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3100)
    expect(save).toHaveBeenCalledTimes(2)
    release()
  })
  it('dispose cancela', async () => {
    const { s, save } = make()
    s.markDirty()
    s.dispose()
    await vi.advanceTimersByTimeAsync(20000)
    expect(save).not.toHaveBeenCalled()
  })
})
