namespace CollabDocs.Domain.Enums;

/// <summary>Ações protegidas por papel. A matriz vive em <see cref="Entities.DocumentAccess"/>.</summary>
public enum DocumentAction
{
    /// <summary>Ler, ver histórico, ver permissão.</summary>
    View,
    /// <summary>Editar conteúdo, renomear, criar versão.</summary>
    Edit,
    /// <summary>Excluir o documento.</summary>
    Delete,
    /// <summary>Gerenciar colaboradores e convites.</summary>
    Manage
}
