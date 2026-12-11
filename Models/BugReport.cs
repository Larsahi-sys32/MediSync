namespace MediSyncApi.Models;

public class BugReport
{
    public int Id { get; set; }

    // Kept nullable so a ticket survives if the reporter account is deleted
    public int? UserId { get; set; }

    public User? User { get; set; }

    // Name (or email) at the time of reporting, shown in the admin ticket list
    public string ReporterName { get; set; } = string.Empty;

    public string Message { get; set; } = string.Empty;

    // Older single-screenshot field. New reports fill it with the first
    // image only; the full list is ScreenshotPaths.
    public string? ScreenshotPath { get; set; }

    // JSON array of every screenshot path, for example
    // ["/uploads/bug-reports/a.png","/uploads/bug-reports/b.png"]
    public string ScreenshotPaths { get; set; } = "[]";

    // Open, InProgress, Resolved
    public string Status { get; set; } = "Open";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
