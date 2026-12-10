
using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class UpdateProfileDto
{
    public string? FullName { get; set; }

    [EmailAddress]
    public string? Email { get; set; }

    public DateTime? BirthDate { get; set; }

    public string? PhoneNumber { get; set; }

    // "Male" or "Female"
    public string? Sex { get; set; }
}
