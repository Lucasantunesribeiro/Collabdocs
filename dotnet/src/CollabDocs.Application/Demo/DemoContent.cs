namespace CollabDocs.Application.Demo;

/// <summary>Documentos de exemplo entregues ao visitante. HTML já no formato que o Tiptap produz.</summary>
internal static class DemoContent
{
    public static IReadOnlyList<(string Title, string Html)> Samples { get; } =
    [
        ("Bem-vindo ao CollabDocs", Welcome),
        ("Notas da reunião de planejamento", MeetingNotes),
        ("Como testar a edição em colaboração", CollaborationGuide)
    ];

    private const string Welcome = """
        <h1>Bem-vindo ao CollabDocs</h1>
        <p>Este é um documento de exemplo. Edite à vontade: tudo o que você escrever é salvo sozinho, e o histórico guarda versões anteriores.</p>
        <h2>O que o editor sabe fazer</h2>
        <ul>
          <li>Texto em <strong>negrito</strong>, <em>itálico</em>, <u>sublinhado</u> e <s>riscado</s>.</li>
          <li>Títulos de três níveis, listas com marcadores e listas numeradas.</li>
          <li>Links, como <a href="https://github.com" target="_blank" rel="noopener noreferrer">o GitHub</a>.</li>
          <li>Tabelas e blocos de código.</li>
        </ul>
        <h2>Uma tabela simples</h2>
        <table>
          <thead><tr><th>Recurso</th><th>Quem pode usar</th></tr></thead>
          <tbody>
            <tr><td>Ler o documento</td><td>Dono, editor e leitor</td></tr>
            <tr><td>Editar o conteúdo</td><td>Dono e editor</td></tr>
            <tr><td>Excluir e convidar pessoas</td><td>Somente o dono</td></tr>
          </tbody>
        </table>
        <h2>Um trecho de código</h2>
        <pre><code>function saudacao(nome) {
          return `Olá, ${nome}!`;
        }</code></pre>
        <blockquote><p>Escrever junto é mais rápido do que escrever e depois juntar as versões.</p></blockquote>
        """;

    private const string MeetingNotes = """
        <h1>Notas da reunião de planejamento</h1>
        <p><strong>Data:</strong> segunda-feira, 10h &nbsp;|&nbsp; <strong>Participantes:</strong> Ana, Bruno, Carla</p>
        <h2>Pauta</h2>
        <ol>
          <li>Balanço do que foi entregue na semana passada.</li>
          <li>Prioridades da próxima semana.</li>
          <li>Riscos e bloqueios.</li>
        </ol>
        <h2>Decisões</h2>
        <ul>
          <li>Lançar a versão de teste na quinta-feira.</li>
          <li>Deixar a integração com pagamentos para a semana seguinte.</li>
        </ul>
        <h2>Próximos passos</h2>
        <table>
          <thead><tr><th>Tarefa</th><th>Responsável</th><th>Prazo</th></tr></thead>
          <tbody>
            <tr><td>Revisar o texto da página inicial</td><td>Carla</td><td>Terça</td></tr>
            <tr><td>Corrigir o erro de login no celular</td><td>Bruno</td><td>Quarta</td></tr>
            <tr><td>Preparar o roteiro da demonstração</td><td>Ana</td><td>Quarta</td></tr>
          </tbody>
        </table>
        <blockquote><p>Combinado: quem travar por mais de um dia avisa o grupo na hora, sem esperar a próxima reunião.</p></blockquote>
        """;

    private const string CollaborationGuide = """
        <h1>Como testar a edição em colaboração</h1>
        <p>O CollabDocs mostra, em tempo real, quem está no documento e o que cada pessoa digita. Dá para ver isso sozinho, em dois minutos.</p>
        <h2>Opção 1: duas janelas</h2>
        <ol>
          <li>Abra este documento.</li>
          <li>Abra uma segunda janela do navegador em modo anônimo e entre como visitante.</li>
          <li>Volte à primeira janela e use <strong>Compartilhar</strong> para criar um convite.</li>
          <li>Cole o link do convite na segunda janela e aceite.</li>
          <li>Digite em uma janela e veja o texto aparecer na outra.</li>
        </ol>
        <h2>Opção 2: convidar outra pessoa</h2>
        <ul>
          <li>Crie um convite como <strong>editor</strong> para quem vai escrever junto.</li>
          <li>Crie um convite como <strong>leitor</strong> para quem só precisa acompanhar.</li>
          <li>Envie o link. Ele vale por 72 horas e você pode revogá-lo quando quiser.</li>
        </ul>
        <h2>O que observar</h2>
        <ul>
          <li>Os cursores coloridos mostram onde cada pessoa está escrevendo.</li>
          <li>Um leitor vê as mudanças, mas não consegue alterar o texto.</li>
          <li>Em <strong>Histórico</strong>, você volta a uma versão anterior se algo der errado.</li>
        </ul>
        <p>Este ambiente é de demonstração: documentos de visitantes são apagados depois de 24 horas.</p>
        """;
}
