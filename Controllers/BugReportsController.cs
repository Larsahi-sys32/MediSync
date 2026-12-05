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
    //   image-upload  -> the optional image
    [HttpPost]
    public async Task<IActionResult> Create(
        [FromForm] string message,
        [FromForm(Name = "image-upload")] IFormFile? image)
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

        string? screenshotPath = null;

        if (image != null && image.Length > 0)
        {
            var allowedTypes = new[] { "image/jpeg", "image/png", "image/webp" };

            if (!allowedTypes.Contains(image.ContentType))
            {
                return BadRequest(new
                {
                    message = "Please attach a JPG, PNG, or WEBP image."
                });
            }

            if (image.Length > MaxImageBytes)
            {
                return BadRequest(new
                {
                    message = "The image must be 5 MB or smaller."
                });
            }

            var uploadsFolder = Path.Combine(
                _environment.WebRootPath,
                "uploads",
                "bug-reports"
            );

            Directory.CreateDirectory(uploadsFolder);

            var extension = Path.GetExtension(image.FileName);
            var fileName = $"{Guid.NewGuid()}{extension}";

            using (var stream = new FileStream(
                Path.Combine(uploadsFolder, fileName),
                FileMode.Create))
            {
                await image.CopyToAsync(stream);
            }

            screenshotPath = $"/uploads/bug-reports/{fileName}";
        }

        var report = new BugReport
        {
            UserId = user.Id,
            ReporterName = string.IsNullOrWhiteSpace(user.FullName)
                ? user.Email
                : user.FullName,
            Message = message.Trim(),
            ScreenshotPath = screenshotPath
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
