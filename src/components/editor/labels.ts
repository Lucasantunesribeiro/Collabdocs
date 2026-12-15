/** Textos do editor. Padrão PT-BR; sobrescreva parcialmente via prop `labels`. */
export interface EditorLabels {
  placeholder: string
  editorAriaLabel: string
  loading: string
  readOnly: string
  toolbar: string
  undo: string
  redo: string
  paragraph: string
  heading1: string
  heading2: string
  heading3: string
  bold: string
  italic: string
  underline: string
  strike: string
  code: string
  codeBlock: string
  blockquote: string
  bulletList: string
  orderedList: string
  taskList: string
  link: string
  image: string
  table: string
  horizontalRule: string
  addRow: string
  deleteRow: string
  addColumn: string
  deleteColumn: string
  deleteTable: string
  tableTools: string
  words: (n: number) => string
  // conexão
  connecting: string
  connected: string
  reconnecting: string
  offline: string
  offlineHint: string
  denied: string
  // salvamento
  saveIdle: string
  savePending: string
  saving: string
  saved: (time: string) => string
  saveError: string
  peersLabel: (n: number) => string
  // diálogo de link
  linkTitle: string
  linkUrl: string
  linkText: string
  linkApply: string
  linkRemove: string
  cancel: string
  linkErrEmpty: string
  linkErrInvalid: string
  linkErrProtocol: string
  linkErrTooLong: string
  linkErrText: string
  // diálogo de imagem
  imageTitle: string
  imageUrl: string
  imageAlt: string
  imageAltHint: string
  imageInsert: string
  imageErrEmpty: string
  imageErrInvalid: string
  imageErrProtocol: string
  imageErrAlt: string
}

export const DEFAULT_LABELS: EditorLabels = {
  placeholder: 'Comece a escrever… use a barra acima para formatar.',
  editorAriaLabel: 'Conteúdo do documento',
  loading: 'Carregando editor…',
  readOnly: 'Somente leitura',
  toolbar: 'Formatação do texto',
  undo: 'Desfazer',
  redo: 'Refazer',
  paragraph: 'Parágrafo',
  heading1: 'Título 1',
  heading2: 'Título 2',
  heading3: 'Título 3',
  bold: 'Negrito',
  italic: 'Itálico',
  underline: 'Sublinhado',
  strike: 'Tachado',
  code: 'Código em linha',
  codeBlock: 'Bloco de código',
  blockquote: 'Citação',
  bulletList: 'Lista com marcadores',
  orderedList: 'Lista numerada',
  taskList: 'Lista de tarefas',
  link: 'Link',
  image: 'Imagem',
  table: 'Inserir tabela',
  horizontalRule: 'Linha horizontal',
  addRow: 'Linha abaixo',
  deleteRow: 'Excluir linha',
  addColumn: 'Coluna à direita',
  deleteColumn: 'Excluir coluna',
  deleteTable: 'Excluir tabela',
  tableTools: 'Ferramentas da tabela',
  words: (n) => `${n} ${n === 1 ? 'palavra' : 'palavras'}`,
  connecting: 'Conectando…',
  connected: 'Conectado',
  reconnecting: 'Reconectando…',
  offline: 'Sem conexão',
  offlineHint: 'Você continua editando; sincronizamos quando a conexão voltar.',
  denied: 'Sem permissão para colaborar neste documento',
  saveIdle: '',
  savePending: 'Alterações pendentes…',
  saving: 'Salvando…',
  saved: (time) => (time ? `Salvo às ${time}` : 'Salvo'),
  saveError: 'Não foi possível salvar. Tentando de novo…',
  peersLabel: (n) => `${n} ${n === 1 ? 'pessoa' : 'pessoas'} no documento`,
  linkTitle: 'Inserir link',
  linkUrl: 'Endereço (https://…, http://… ou e-mail)',
  linkText: 'Texto do link',
  linkApply: 'Aplicar',
  linkRemove: 'Remover link',
  cancel: 'Cancelar',
  linkErrEmpty: 'Informe o endereço do link.',
  linkErrInvalid: 'Endereço inválido. Exemplo: https://exemplo.com',
  linkErrProtocol: 'Só são permitidos links http, https e mailto.',
  linkErrTooLong: 'O endereço é longo demais.',
  linkErrText: 'Informe o texto do link.',
  imageTitle: 'Inserir imagem',
  imageUrl: 'Endereço da imagem (https://…)',
  imageAlt: 'Descrição da imagem (texto alternativo)',
  imageAltHint: 'Obrigatória: descreve a imagem para leitores de tela.',
  imageInsert: 'Inserir',
  imageErrEmpty: 'Informe o endereço da imagem.',
  imageErrInvalid: 'Endereço inválido. Exemplo: https://exemplo.com/foto.png',
  imageErrProtocol: 'Só são aceitas imagens com endereço https.',
  imageErrAlt: 'Descreva a imagem no texto alternativo.',
}
