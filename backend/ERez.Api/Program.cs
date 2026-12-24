using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using ERez.Api.Controllers;
using ERez.Api.Data;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

const string DefaultJwtKey = "promijeni-ovaj-kljuc-u-produkciji-najmanje-32-znaka";
var jwtKey = builder.Configuration["Jwt:Key"] ?? "";
if (!builder.Environment.IsDevelopment() && !builder.Environment.IsEnvironment("Testing")
    && (jwtKey.Length < 32 || jwtKey == DefaultJwtKey))
    throw new InvalidOperationException("U produkciji Jwt:Key mora biti postavljen na tajni ključ od barem 32 znaka.");

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(builder.Configuration.GetConnectionString("Default")));

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<ITokenService, TokenService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddScoped<EmailCodeService>();
builder.Services.AddScoped<EmailConfirmationService>();
builder.Services.AddScoped<VerificationNotifier>();
builder.Services.AddScoped<JobAnnouncer>();
builder.Services.AddSingleton<EmailQueue>();
builder.Services.AddHostedService(s => s.GetRequiredService<EmailQueue>());
builder.Services.AddScoped<AccountDeletionService>();
builder.Services.AddScoped<PasswordService>();
builder.Services.AddSingleton<IEmailSender, SmtpEmailSender>();
builder.Services.AddScoped<MarketplaceService>();
builder.Services.AddScoped<ProfileService>();
builder.Services.AddScoped<TrustService>();
builder.Services.AddScoped<PhotoService>();
builder.Services.AddScoped<StatisticsService>();
builder.Services.AddSingleton<INotifier, SignalRNotifier>();
builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

builder.Services.AddControllers(o =>
    {
        o.ModelMetadataDetailsProviders.Add(new CroatianValidationMessages());
        o.Filters.Add<ConfirmedEmailFilter>();
    })
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddProblemDetails();

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };
        // WebSocket veza ne može slati zaglavlje Authorization, pa SignalR token šalje u parametru access_token.
        o.Events = new JwtBearerEvents
        {
            OnMessageReceived = ctx =>
            {
                var token = ctx.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(token) && ctx.HttpContext.Request.Path.StartsWithSegments(NotificationsHub.Path))
                    ctx.Token = token;
                return Task.CompletedTask;
            }
        };
    });
builder.Services.AddAuthorization();

// Ograničenje prijava i registracija po IP adresi. Računi se ne zaključavaju, a granica je toliko visoka
// da je osoba ne može dosegnuti tipkanjem; zaustavlja samo programe koji pogađaju lozinke.
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = (ctx, ct) => new ValueTask(ctx.HttpContext.Response.WriteAsJsonAsync(
        new { message = "Previše zahtjeva. Pričekajte minutu pa pokušajte ponovno." }, ct));
    o.AddPolicy(AuthController.RateLimitPolicy, http => RateLimitPartition.GetFixedWindowLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "nepoznato",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = builder.Configuration.GetValue("RateLimiting:AuthPerMinute", 100),
            Window = TimeSpan.FromMinutes(1)
        }));
});

// API je iza Nginxa: stvarna IP adresa klijenta stiže u zaglavlju X-Forwarded-For.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? Array.Empty<string>())
    .AllowAnyHeader()
    .AllowAnyMethod()
    .AllowCredentials()));

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "ERez API", Version = "v1", Description = "Platforma za povezivanje klijenata i majstora" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header
    });
    c.AddSecurityRequirement(doc => new OpenApiSecurityRequirement { [new OpenApiSecuritySchemeReference("Bearer", doc)] = [] });
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (db.Database.IsRelational()) await db.Database.MigrateAsync();
    if (app.Configuration.GetValue<bool>("SeedDemoData")) await DemoSeeder.SeedAsync(db);
    await DemoSeeder.EnsureAdminAsync(db, app.Configuration);
}

app.UseForwardedHeaders();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}
else
{
    // U produkciji se detalji iznimke ne šalju klijentu, samo opći ProblemDetails odgovor.
    app.UseExceptionHandler();
}

app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<NotificationsHub>(NotificationsHub.Path);

app.Run();

public partial class Program { }
