using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class LoginUserDto
{
    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;

    // The "Remember me" box on the login page
    public bool RememberMe { get; set; } = true;
}
