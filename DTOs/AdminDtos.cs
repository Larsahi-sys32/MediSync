using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class AdminLoginDto
{
    // The admin User ID. This can be an email or a simple name like "admin123".
    [Required]
    public string UserId { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}

public class UpdateBugStatusDto
{
    // "open", "in-progress" or "resolved" (the values the admin page uses)
    [Required]
    public string Status { get; set; } = string.Empty;
}

public class CreateDeletionRequestDto
{
    [Required]
    [MaxLength(100)]
    public string Reason { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Feedback { get; set; } = string.Empty;
}
