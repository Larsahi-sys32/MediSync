using MediSyncApi.Data;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

// User side: lets a signed-in user submit a bug report.
// Admins review these under api/Admin/bug-reports.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BugReportsController : ControllerBase
{
    private const long MaxImageBytes = 5 * 1024 * 1024;
    private const int MaxImages = 10;

    private readonly MediSyncContext _context;
    private readonly IWebHostEnvironment _environment;

    public BugReportsController(
        MediSyncContext context,
        IWebHostEnvironment environment)
    {
        _context = context;
        _environment = environment;
    }

    // POST: api/BugReports   (multipart/form-data)
    // Field names match the Report a Bug form in settings.html:
    //   message       -> the textarea
    //   image-upload  -> the optional images (send the field once per image)
    [HttpPost]
    public async Task<IActionResult> Create(
        [FromForm] string message,
        [FromForm(Name = "image-upload")] List<IFormFile>? images)
    {
        if (string.IsNullOrWhiteSpace(message))
        {
            return BadRequest(new { message = "Please describe the bug." });
        }

        if (!int.TryParse(
                User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
                out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FindAsync(userId);

        if (user == null)
        {
            return Unauthorized();
        }

        var files = (images ?? new List<IFormFile>())
            .Where(f => f.Length > 0)
            .ToList();

        if (files.Count > MaxImages)
        {
            return BadRequest(new
            {
                message = $"You can attach up to {MaxImages} images."
            });
        }

        // Check every image first so nothing is saved for a rejected report
        var allowedTypes = new[] { "image/jpeg", "image/png", "image/webp" };

        foreach (var file in files)
        {
            if (!allowedTypes.Contains(file.ContentType))
            {
                return BadRequest(new
                {
                    message = "Please attach JPG, PNG, or WEBP images."
                });
            }

            if (file.Length > MaxImageBytes)
            {
                return BadRequest(new
                {
                    message = "Each image must be 5 MB or smaller."
                });
            }
        }

        var screenshotPaths = new List<string>();

        if (files.Count > 0)
        {
            var uploadsFolder = Path.Combine(
                _environment.WebRootPath,
                "uploads",
                "bug-reports"
            );

            Directory.CreateDirectory(uploadsFolder);

            foreach (var file in files)
            {
                var fileName = $"{Guid.NewGuid()}{Path.GetExtension(file.FileName)}";

                using (var stream = new FileStream(
                    Path.Combine(uploadsFolder, fileName),
                    FileMode.Create))
                {
                    await file.CopyToAsync(stream);
                }

                screenshotPaths.Add($"/uploads/bug-reports/{fileName}");
            }
        }

        var report = new BugReport
        {
            UserId = user.Id,
            ReporterName = string.IsNullOrWhiteSpace(user.FullName)
                ? user.Email
                : user.FullName,
            Message = message.Trim(),
            ScreenshotPath = screenshotPaths.FirstOrDefault(),
            ScreenshotPaths = System.Text.Json.JsonSerializer.Serialize(screenshotPaths)
        };

        _context.BugReports.Add(report);

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Bug report submitted.",
            report.Id
        });
    }
}
