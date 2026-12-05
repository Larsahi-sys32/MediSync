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

    public string? ScreenshotPath { get; set; }

    // Open, InProgress, Resolved
    public string Status { get; set; } = "Open";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
