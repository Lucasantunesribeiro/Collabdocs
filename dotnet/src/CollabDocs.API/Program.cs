using System.Globalization;
using System.Text.Json;
using System.Threading.RateLimiting;
using CollabDocs.API.Auth;
using CollabDocs.API.Http;
using CollabDocs.API.Middleware;
using CollabDocs.Application.Content;
using CollabDocs.Application.Documents;
using CollabDocs.Application.Interfaces;
using CollabDocs.Domain.Interfaces;
using CollabDocs.Infrastructure.Cache;
using CollabDocs.Infrastructure.Data;
using CollabDocs.Infrastructure.Messaging;
using CollabDocs.Infrastructure.Outbox;
using CollabDocs.Infrastructure.Repositories;
using CollabDocs.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using StackExchange.Redis;

var builder = WebApplication.CreateBuilder(args);

// ── Segredo JWT: sem ele válido a API não sobe ────────────────────────────────
var jwtSecret = JwtSettings.RequireSecret(builder.Configuration);

builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 5 * 1024 * 1024);

// ── Banco (Neon): reconexão automática em falhas transitórias ────────────────
// Neon e Render mostram a string como URI (postgresql://...); o Npgsql só entende "Host=...;".
var connectionString = PostgresConnectionString.Normalize(builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("ConnectionStrings:Default não configurada."));
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsql =>
        npgsql.EnableRetryOnFailure(maxRetryCount: 4, maxRetryDelay: TimeSpan.FromSeconds(8), errorCodesToAdd: null)));

// ── Repositórios e serviços ──────────────────────────────────────────────────
builder.Services.AddScoped<IDocumentRepository, DocumentRepository>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<ICollaboratorRepository, CollaboratorRepository>();
builder.Services.AddScoped<IDocumentVersionRepository, DocumentVersionRepository>();
builder.Services.AddScoped<IInviteRepository, InviteRepository>();
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IAuditService, AuditService>();
builder.Services.AddScoped<IOutboxRepository, OutboxRepository>();
builder.Services.AddSingleton<IContentSanitizer, HtmlContentSanitizer>();
builder.Services.AddScoped<DocumentAccessService>();
builder.Services.AddMemoryCache();

builder.Services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(typeof(DocumentAccessService).Assembly));

// RabbitMQ só entra quando RabbitMQ:Host existe (no Render grátis fica de fora)
builder.Services.Configure<RabbitMQSettings>(builder.Configuration.GetSection("RabbitMQ"));
if (!string.IsNullOrEmpty(builder.Configuration["RabbitMQ:Host"]))
{
    builder.Services.AddHostedService<OutboxPublisherService>();
    builder.Services.AddHostedService<DocumentEventConsumer>();
}

// Redis opcional: sem ele cai no cache nulo
var redisConnectionString = builder.Configuration.GetConnectionString("Redis");
var redisRegistered = false;
if (!string.IsNullOrEmpty(redisConnectionString))
{
    try
    {
        var redisConn = ConnectionMultiplexer.Connect(redisConnectionString);
        builder.Services.AddSingleton<IConnectionMultiplexer>(redisConn);
        builder.Services.AddScoped<IDocumentCacheService, DocumentCacheService>();
        redisRegistered = true;
    }
    catch (RedisException ex)
    {
        Console.Error.WriteLine($"[WARN] Redis indisponível, usando cache nulo: {ex.GetType().Name}");
    }
}
if (!redisRegistered) builder.Services.AddScoped<IDocumentCacheService, NullDocumentCacheService>();

// ── Autenticação ─────────────────────────────────────────────────────────────
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // mantém "sub", "email", "name" como vieram
        options.TokenValidationParameters = JwtSettings.Parameters(jwtSecret);
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async ctx =>
            {
                ctx.HandleResponse();
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await ctx.Response.WriteAsJsonAsync(new ApiError("Autenticação necessária ou token inválido.", "NAO_AUTENTICADO"));
            },
            OnForbidden = async ctx =>
            {
                ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
                await ctx.Response.WriteAsJsonAsync(new ApiError("Você não tem permissão para esta ação.", "SEM_PERMISSAO"));
            }
        };
    });
builder.Services.AddAuthorization();

// ── JSON: saída snake_case, entrada tolerante ────────────────────────────────
builder.Services.AddControllers()
    .AddJsonOptions(o =>
    {
        o.JsonSerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
        o.JsonSerializerOptions.PropertyNameCaseInsensitive = true;
    })
    .ConfigureApiBehaviorOptions(o =>
    {
        o.InvalidModelStateResponseFactory = _ =>
            new BadRequestObjectResult(new ApiError("Requisição inválida.", "REQUISICAO_INVALIDA"));
    });
builder.Services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
    o.SerializerOptions.PropertyNameCaseInsensitive = true;
});

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

// ── Rate limit: por sub (anônimo por IP), janela fixa de 1 minuto ────────────
var generalLimit = builder.Configuration.GetValue("RateLimit:GeneralPerMinute", 120);
var writeLimit = builder.Configuration.GetValue("RateLimit:WritesPerMinute", 30);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
        PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
            IsHealth(ctx)
                ? RateLimitPartition.GetNoLimiter("health")
                : RateLimitPartition.GetFixedWindowLimiter($"general:{PartitionKey(ctx)}", _ => FixedMinute(generalLimit))),
        PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
            IsHealth(ctx) || !IsWrite(ctx.Request.Method)
                ? RateLimitPartition.GetNoLimiter("not-write")
                : RateLimitPartition.GetFixedWindowLimiter($"write:{PartitionKey(ctx)}", _ => FixedMinute(writeLimit))));
    options.OnRejected = async (ctx, ct) =>
    {
        ctx.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        var retryAfter = ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var ra) ? (int)Math.Ceiling(ra.TotalSeconds) : 60;
        ctx.HttpContext.Response.Headers.RetryAfter = retryAfter.ToString(CultureInfo.InvariantCulture);
        await ctx.HttpContext.Response.WriteAsJsonAsync(
            new ApiError("Muitas requisições. Aguarde um instante e tente de novo.", "LIMITE_EXCEDIDO"), ct);
    };
});

// ── Atrás do proxy do Render, o IP real vem em X-Forwarded-For ───────────────
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});

// ── OpenTelemetry ────────────────────────────────────────────────────────────
var otlpEndpoint = builder.Configuration["OTEL_EXPORTER_OTLP_ENDPOINT"];
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService(builder.Configuration["OTEL_SERVICE_NAME"] ?? "collabdocs-api", serviceVersion: "3.0.0"))
    .WithTracing(tracing =>
    {
        tracing
            .AddAspNetCoreInstrumentation(opts =>
            {
                opts.RecordException = true;
                opts.Filter = ctx => !ctx.Request.Path.StartsWithSegments("/health") && !ctx.Request.Path.StartsWithSegments("/api/health");
            })
            .AddHttpClientInstrumentation()
            .AddSource("CollabDocs.*");
        if (!string.IsNullOrEmpty(otlpEndpoint)) tracing.AddOtlpExporter();
    })
    .WithMetrics(metrics =>
    {
        metrics.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation();
        if (!string.IsNullOrEmpty(otlpEndpoint)) metrics.AddOtlpExporter();
    });

// ── Swagger ──────────────────────────────────────────────────────────────────
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "CollabDocs API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        In = ParameterLocation.Header,
        Description = "Token de API assinado pelo frontend",
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        BearerFormat = "JWT",
        Scheme = "bearer"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme { Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" } },
            Array.Empty<string>()
        }
    });
});

// ── CORS ─────────────────────────────────────────────────────────────────────
builder.Services.AddCors(options =>
    options.AddDefaultPolicy(policy =>
        policy.WithOrigins(builder.Configuration.GetSection("AllowedOrigins").Get<string[]>() ?? ["http://localhost:3000"])
            .AllowAnyHeader()
            .AllowAnyMethod()));

var app = builder.Build();

await MigrateWithRetryAsync(app);

app.UseForwardedHeaders();
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseCors();
app.UseAuthentication();
app.UseRateLimiter(); // depois da autenticação para particionar por sub
app.UseAuthorization();
app.UseMiddleware<IdentitySyncMiddleware>();
app.MapControllers();

app.Run();

// ── helpers ──────────────────────────────────────────────────────────────────
static bool IsHealth(HttpContext ctx) =>
    ctx.Request.Path.StartsWithSegments("/health") || ctx.Request.Path.StartsWithSegments("/api/health");

static bool IsWrite(string method) =>
    HttpMethods.IsPost(method) || HttpMethods.IsPut(method) || HttpMethods.IsPatch(method) || HttpMethods.IsDelete(method);

static string PartitionKey(HttpContext ctx) =>
    ctx.User.FindFirst("sub")?.Value is { Length: > 0 } sub
        ? $"sub:{sub}"
        : $"ip:{ctx.Connection.RemoteIpAddress}";

static FixedWindowRateLimiterOptions FixedMinute(int limit) => new()
{
    PermitLimit = limit,
    Window = TimeSpan.FromMinutes(1),
    QueueLimit = 0,
    AutoReplenishment = true
};

/// <summary>
/// Aplica as migrations na subida. Com o Neon dormindo a primeira conexão pode falhar:
/// tenta de novo com espera crescente e, se não der, segue de pé (liveness continua respondendo)
/// em vez de entrar em loop de reinício.
/// </summary>
static async Task MigrateWithRetryAsync(WebApplication app)
{
    var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Startup");
    const int maxAttempts = 6;

    for (var attempt = 1; attempt <= maxAttempts; attempt++)
    {
        try
        {
            using var scope = app.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            logger.LogInformation("Aplicando migrations (tentativa {Attempt}/{Max})", attempt, maxAttempts);
            await db.Database.MigrateAsync();
            logger.LogInformation("Migrations em dia");
            return;
        }
        catch (Exception ex) when (attempt < maxAttempts)
        {
            var delay = TimeSpan.FromSeconds(Math.Pow(2, attempt)); // 2, 4, 8, 16, 32
            logger.LogWarning(ex, "Banco indisponível (talvez acordando). Nova tentativa em {Delay}s", delay.TotalSeconds);
            await Task.Delay(delay);
        }
        catch (Exception ex)
        {
            logger.LogCritical(ex, "Migrations falharam após {Max} tentativas. A API segue no ar, mas as rotas com banco vão falhar até o banco responder", maxAttempts);
        }
    }
}


public partial class Program { } // para os testes de integração
