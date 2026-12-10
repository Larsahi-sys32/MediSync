
using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.Models;

public class User
{
    public int Id { get; set; }

    [Required]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    [Required]
    public string Role { get; set; } = "Patient";

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    // Account setup information
    public DateTime? BirthDate { get; set; }

    public string? PhoneNumber { get; set; }

    // "Male" or "Female" (chosen in account setup). Lets Kimuel skip pregnancy questions for males.
    public string? Sex { get; set; }

    public string? ProfilePicturePath { get; set; }

    // Admin: a suspended user cannot log in and loses any open session
    public bool IsSuspended { get; set; } = false;

    // Admin: last time this user made an authenticated request (UTC)
    public DateTime? LastActiveAt { get; set; }
}
