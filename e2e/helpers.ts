import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test'

/**
 * Funções compartilhadas pelos testes E2E.
 *
 * Os seletores usam papéis e nomes acessíveis (getByRole) com os textos em português
 * de src/i18n/pt.ts e src/components/editor/labels.ts. Se um texto mudar lá, muda aqui.
 */

/** Espera generosa: no plano gratuito a API e o Worker podem estar "dormindo". */
export const ESPERA_SERVIDOR = 60_000

/** Título único por execução, para não colidir com documentos de outras rodadas. */
export function tituloUnico(prefixo: string): string {
  return `${prefixo} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
}

/** Extrai o id do documento de uma URL /document/<id>. */
export function idDaUrl(url: string): string {
  const caminho = new URL(url).pathname
  const partes = caminho.split('/document/')
  if (partes.length < 2 || !partes[1]) throw new Error(`URL sem id de documento: ${url}`)
  return decodeURIComponent(partes[1].split('/')[0])
}

/** Entra como visitante pela página de login e espera o painel carregar. */
export async function loginVisitante(page: Page): Promise<void> {
  await page.goto('/auth/signin', { timeout: ESPERA_SERVIDOR })
  await page.getByRole('button', { name: 'Entrar como visitante (demo)' }).click()
  await page.waitForURL(/\/dashboard/, { timeout: ESPERA_SERVIDOR })
  await expect(page.getByRole('heading', { level: 1, name: 'Seus documentos' })).toBeVisible({
    timeout: ESPERA_SERVIDOR,
  })
}

export interface Visitante {
  context: BrowserContext
  page: Page
}

/** Abre um contexto novo (cookies próprios = outro visitante) e faz login nele. */
export async function novoVisitante(browser: Browser, baseURL: string | undefined): Promise<Visitante> {
  const context = await browser.newContext({ baseURL, locale: 'pt-BR' })
  const page = await context.newPage()
  await loginVisitante(page)
  return { context, page }
}

/** Cria um documento pelo painel e devolve o id (a criação abre o documento). */
export async function criarDocumento(page: Page, titulo: string): Promise<string> {
  if (!/\/dashboard/.test(page.url())) {
    await page.goto('/dashboard', { timeout: ESPERA_SERVIDOR })
  }
  // Com a lista vazia, o botão aparece duas vezes (cabeçalho e estado vazio).
  await page.getByRole('button', { name: 'Novo documento' }).first().click()
  const dialogo = page.getByRole('dialog', { name: 'Novo documento' })
  await expect(dialogo).toBeVisible()
  await dialogo.getByRole('textbox', { name: 'Título' }).fill(titulo)
  await dialogo.getByRole('button', { name: 'Criar documento' }).click()
  await page.waitForURL(/\/document\/[^/?#]+/, { timeout: ESPERA_SERVIDOR })
  await expect(page.getByRole('heading', { level: 1, name: titulo, exact: true })).toBeVisible({
    timeout: ESPERA_SERVIDOR,
  })
  return idDaUrl(page.url())
}

/** Área de texto do editor (ProseMirror com role=textbox). */
export function editor(page: Page): Locator {
  return page.getByRole('textbox', { name: 'Conteúdo do documento' })
}

/** Espera o editor aparecer; se `editavel`, espera também aceitar digitação. */
export async function esperarEditor(page: Page, editavel: boolean): Promise<Locator> {
  const area = editor(page)
  await expect(area).toBeVisible({ timeout: ESPERA_SERVIDOR })
  await expect(area).toHaveAttribute('contenteditable', editavel ? 'true' : 'false', {
    timeout: ESPERA_SERVIDOR,
  })
  return area
}

/** Espera a barra de status dizer "Conectado" (WebSocket com o Worker aberto). */
export async function esperarConectado(page: Page): Promise<void> {
  await expect(page.getByText('Conectado', { exact: true })).toBeVisible({ timeout: ESPERA_SERVIDOR })
}

/**
 * Espera o salvamento na API terminar ("Salvo" ou "Salvo às HH:MM").
 * Chamar logo depois de digitar: a digitação põe o status em "Alterações pendentes…".
 */
export async function esperarSalvo(page: Page): Promise<void> {
  await expect(page.getByRole('status').filter({ hasText: /^Salvo/ })).toBeVisible({
    timeout: ESPERA_SERVIDOR,
  })
}

/** Gera um link de convite no painel Compartilhar e devolve a URL completa. */
export async function gerarConvite(page: Page, papel: 'editor' | 'viewer'): Promise<string> {
  await page.getByRole('button', { name: 'Compartilhar' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Compartilhar' })
  await expect(dialogo).toBeVisible()
  // Há dois selects "Papel" no painel (adicionar por e-mail e link): restringe à seção do link.
  const secao = dialogo.getByRole('region', { name: 'Link de convite' })
  await secao.getByRole('combobox', { name: 'Papel' }).selectOption(papel)
  await secao.getByRole('button', { name: 'Gerar link' }).click()
  const campo = dialogo.getByRole('textbox', { name: 'Link de convite' })
  await expect(campo).toHaveValue(/\/invite\/.+/, { timeout: ESPERA_SERVIDOR })
  const url = await campo.inputValue()
  // Dois botões "Fechar" (ícone e rodapé); qualquer um fecha.
  await dialogo.getByRole('button', { name: 'Fechar' }).first().click()
  await expect(dialogo).toBeHidden()
  return url
}

/** Aceita um convite e espera abrir o documento. */
export async function aceitarConvite(page: Page, url: string): Promise<void> {
  await page.goto(url, { timeout: ESPERA_SERVIDOR })
  await expect(page.getByRole('heading', { level: 1, name: 'Convite para um documento' })).toBeVisible({
    timeout: ESPERA_SERVIDOR,
  })
  await page.getByRole('button', { name: 'Aceitar e abrir' }).click()
  await page.waitForURL(/\/document\/[^/?#]+/, { timeout: ESPERA_SERVIDOR })
}

/** Fecha os contextos sem deixar uma falha no fechamento esconder o erro do teste. */
export async function fecharTodos(...visitantes: Array<Visitante | undefined>): Promise<void> {
  await Promise.all(visitantes.map((v) => v?.context.close().catch(() => undefined)))
}
