
using System.Security.Claims;
using MediSyncApi.Data;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using MediSyncApi.Services;


var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        // Any invalid request body answers 400 with { message } holding the
        // first error, so every page can show it as plain text.
        options.InvalidModelStateResponseFactory = context =>
        {
            var errors = context.ModelState
                .Where(e => e.Value?.Errors.Count > 0)
                .ToDictionary(
                    e => e.Key,
                    e => e.Value!.Errors.Select(x => x.ErrorMessage).ToArray());

            var message = errors.Values
                .SelectMany(v => v)
                .FirstOrDefault(m => !string.IsNullOrWhiteSpace(m))
                ?? "Please check the information you entered.";

            return new BadRequestObjectResult(new { message, errors });
        };
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi();

// Gemini (Kimuel chatbot for patients + AI review for admins).
// The API key is read from Gemini:ApiKey (user-secrets or the Gemini__ApiKey
// environment variable) and is never sent to the browser.
builder.Services.AddHttpClient<GeminiService>(client =>
{
    client.BaseAddress = new Uri("https://generativelanguage.googleapis.com/");
    client.Timeout = TimeSpan.FromSeconds(45);
});

// Limits AI calls per signed-in user so a stuck button or a script cannot
// burn through the Gemini quota.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    options.AddPolicy("ai", context =>
        RateLimitPartition.GetFixedWindowLimiter(
            context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? context.Connection.RemoteIpAddress?.ToString()
                ?? "anonymous",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 15,
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0
            }));
});

builder.Services.AddDbContext<MediSyncContext>(options =>
    options.UseSqlite("Data Source=medisync.db"));

// Cookie Authentication
builder.Services.AddAuthentication(
    CookieAuthenticationDefaults.AuthenticationScheme
)
.AddCookie(options =>
{
    options.Cookie.Name = "MediSync.Auth";
    options.Cookie.HttpOnly = true;
    // Admin and user sites are served by this same app (same origin), so
    // Lax works and the cookie is still saved when running over plain
    // http://localhost:5136 (Secure + SameSite=None is rejected there).
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.Cookie.SameSite = SameSiteMode.Lax;

    options.ExpireTimeSpan = TimeSpan.FromDays(30);
    options.SlidingExpiration = true;

    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = 401;
        return Task.CompletedTask;
    };

    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = 403;
        return Task.CompletedTask;
    };
});

var app = builder.Build();

// Create the first admin account (only when Admin:Email and Admin:Password
// are configured and no account with that email exists yet).
// Run "dotnet ef database update" before starting, so the Users table
// already has the new columns.
using (var scope = app.Services.CreateScope())
{
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<MediSyncContext>();
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();

        var adminEmail = (config["Admin:UserId"] ?? config["Admin:Email"])
            ?.Trim().ToLowerInvariant();
        var adminPassword = config["Admin:Password"];

        if (!string.IsNullOrWhiteSpace(adminEmail) &&
            !string.IsNullOrWhiteSpace(adminPassword) &&
            !await db.Users.AnyAsync(u => u.Email == adminEmail))
        {
            var admin = new User
            {
                FullName = config["Admin:FullName"] ?? "Administrator",
                Email = adminEmail,
                Role = "Admin"
            };

            admin.PasswordHash = new PasswordHasher<User>()
                .HashPassword(admin, adminPassword);

            db.Users.Add(admin);
            await db.SaveChangesAsync();
        }
    }
    catch (Exception ex)
    {
        // Happens before the database is migrated, and when the EF tools
        // (dotnet ef) start the app only to read the model. Not fatal.
        app.Logger.LogWarning(
            "Admin account was not created: {Message}. " +
            "Run 'dotnet ef database update', then start the app again.",
            ex.Message
        );
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

app.UseDefaultFiles();
app.UseStaticFiles();

app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

// For every signed-in API request:
//  1. If the account was suspended (or deleted) after the cookie was issued,
//     sign it out right away.
//  2. Remember when the user was last active. The admin Analytics page uses
//     this for the Active Users graph. Writes are limited to once every
//     5 minutes per user.
app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated == true &&
        context.Request.Path.StartsWithSegments("/api") &&
        int.TryParse(
            context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
            out var userId))
    {
        var db = context.RequestServices.GetRequiredService<MediSyncContext>();

        var info = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.IsSuspended, u.Role, u.LastActiveAt })
            .FirstOrDefaultAsync();

        if (info == null || info.IsSuspended)
        {
            await context.SignOutAsync(
                CookieAuthenticationDefaults.AuthenticationScheme
            );

            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return;
        }

        var now = DateTime.UtcNow;

        // Admin activity is not counted as user activity
        if (info.Role != "Admin" &&
            (info.LastActiveAt == null ||
             now - info.LastActiveAt.Value > TimeSpan.FromMinutes(5)))
        {
            await db.Users
                .Where(u => u.Id == userId)
                .ExecuteUpdateAsync(s =>
                    s.SetProperty(u => u.LastActiveAt, (DateTime?)now));

            var hour = new DateTime(
                now.Year, now.Month, now.Day, now.Hour, 0, 0,
                DateTimeKind.Utc
            );

            var alreadyLogged = await db.UserActivities
                .AnyAsync(a => a.UserId == userId && a.HourUtc == hour);

            if (!alreadyLogged)
            {
                try
                {
                    db.UserActivities.Add(new UserActivity
                    {
                        UserId = userId,
                        HourUtc = hour
                    });

                    await db.SaveChangesAsync();
                }
                catch (DbUpdateException)
                {
                    // Two requests logged the same hour at once. Harmless,
                    // but drop the failed row so it is not retried later in
                    // this request.
                    db.ChangeTracker.Clear();
                }
            }
        }
    }

    await next();
});

// The admin site lives in wwwroot/front-end/admin. Older links and bookmarks
// point at /admin/..., so send them to the real location instead of a 404.
app.MapGet("/admin", () => Results.Redirect("/front-end/admin/html/admin.html"));
app.MapGet("/admin/{**path}", (string? path) =>
    Results.Redirect("/front-end/admin/" +
        (string.IsNullOrEmpty(path) ? "html/admin.html" : path)));

app.MapControllers();

app.Run();
