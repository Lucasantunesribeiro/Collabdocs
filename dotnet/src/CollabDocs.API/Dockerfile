# Imagem da API .NET para o Render (plano gratuito, Docker).
# Contexto de build: pasta dotnet/ (ver render.yaml: dockerContext).
# O Render injeta a variável PORT (10000); a API escuta nela.

# -- Build ---------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

# Restore em camada própria: só refaz se os .csproj mudarem
COPY ["src/CollabDocs.API/CollabDocs.API.csproj", "src/CollabDocs.API/"]
COPY ["src/CollabDocs.Application/CollabDocs.Application.csproj", "src/CollabDocs.Application/"]
COPY ["src/CollabDocs.Domain/CollabDocs.Domain.csproj", "src/CollabDocs.Domain/"]
COPY ["src/CollabDocs.Infrastructure/CollabDocs.Infrastructure.csproj", "src/CollabDocs.Infrastructure/"]
RUN dotnet restore "src/CollabDocs.API/CollabDocs.API.csproj"

COPY src/ src/
WORKDIR "/src/src/CollabDocs.API"
RUN dotnet publish "CollabDocs.API.csproj" -c Release -o /app/publish --no-restore /p:UseAppHost=false

# -- Runtime (aspnet enxuto, usuário sem privilégio) -------------------------
FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app

ENV PORT=10000 \
    ASPNETCORE_ENVIRONMENT=Production \
    DOTNET_gcServer=0 \
    DOTNET_EnableDiagnostics=0

COPY --from=build --chown=app:app /app/publish .
USER app

EXPOSE 10000

# A imagem aspnet não traz curl/wget: teste HTTP simples com o /dev/tcp do bash.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${PORT:-10000} && printf 'GET /api/health HTTP/1.0\\r\\nHost: localhost\\r\\n\\r\\n' >&3 && head -n1 <&3 | grep -q ' 200 '"]

# Forma shell para expandir $PORT em tempo de execução; exec repassa sinais ao dotnet.
ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-10000} exec dotnet CollabDocs.API.dll"]
