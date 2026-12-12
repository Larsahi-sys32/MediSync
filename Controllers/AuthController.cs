
using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly MediSyncContext _context;
    private readonly PasswordHasher<User> _passwordHasher;
    private readonly IWebHostEnvironment _environment;

    public AuthController(
        MediSyncContext context,
        IWebHostEnvironment environment)
    {
        _context = context;
        _environment = environment;
        _passwordHasher = new PasswordHasher<User>();
    }

    // POST: api/Auth/register
    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterUserDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();

        var existingUser = await _context.Users
            .AnyAsync(u => u.Email == email);

        if (existingUser)
        {
            return BadRequest(new
            {
                message = "Email is already registered."
            });
        }

        var user = new User
        {
            FullName = string.Empty,
            Email = email,
            Role = "Patient"
        };

        user.PasswordHash = _passwordHasher.HashPassword(
            user,
            dto.Password
        );

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        await SignInUser(user, dto.RememberMe);

        return Ok(new
        {
            message = "Registration successful.",
            user = new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Role
            }
        });
    }

    // POST: api/Auth/login
    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginUserDto dto)
    {
        var email = dto.Email.Trim().ToLowerInvariant();

        var user = await _context.Users
            .FirstOrDefaultAsync(u => u.Email == email);

        if (user == null)
        {
            return Unauthorized("Invalid email or password.");
        }

        var result = _passwordHasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            dto.Password
        );

        if (result == PasswordVerificationResult.Failed)
        {
            return Unauthorized("Invalid email or password.");
        }

        // Admin can suspend an account from the admin site
        if (user.IsSuspended)
        {
            return StatusCode(403, new
            {
                message = "This account has been suspended."
            });
        }

        await SignInUser(user, dto.RememberMe);

        return Ok(new
        {
            message = "Login successful.",
            user = new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Role
            }
        });
    }

    // POST: api/Auth/account-setup
    [HttpPost("account-setup")]
    [Authorize]
    public async Task<IActionResult> AccountSetup(
        [FromForm] string fullName,
        [FromForm] DateTime birthDate,
        [FromForm] string phoneNumber,
        [FromForm] string? sex,
        [FromForm] IFormFile? profilePicture)
    {
        if (string.IsNullOrWhiteSpace(fullName))
        {
            return BadRequest(new
            {
                message = "Full name is required."
            });
        }

        if (string.IsNullOrWhiteSpace(phoneNumber))
        {
            return BadRequest(new
            {
                message = "Phone number is required."
            });
        }

        var normalizedSex = NormalizeSex(sex);

        if (normalizedSex == null)
        {
            return BadRequest(new
            {
                message = "Please select male or female."
            });
        }

        var userIdValue = User.FindFirst(
            ClaimTypes.NameIdentifier)?.Value;

        if (!int.TryParse(userIdValue, out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FindAsync(userId);

        if (user == null)
        {
            return NotFound(new
            {
                message = "User account not found."
            });
        }

        user.FullName = fullName.Trim();
        user.BirthDate = birthDate;
        user.PhoneNumber = phoneNumber.Trim();
        user.Sex = normalizedSex;

        if (profilePicture != null && profilePicture.Length > 0)
        {
            var allowedTypes = new[]
            {
                "image/jpeg",
                "image/png",
                "image/webp"
            };

            if (!allowedTypes.Contains(profilePicture.ContentType))
            {
                return BadRequest(new
                {
                    message = "Please select a JPG, PNG, or WEBP image."
                });
            }

            var uploadsFolder = Path.Combine(
                _environment.WebRootPath,
                "uploads",
                "profile-pictures"
            );

            Directory.CreateDirectory(uploadsFolder);

            var extension = Path.GetExtension(profilePicture.FileName);
            var fileName = $"{Guid.NewGuid()}{extension}";

            var filePath = Path.Combine(uploadsFolder, fileName);

            using (var stream = new FileStream(filePath, FileMode.Create))
            {
                await profilePicture.CopyToAsync(stream);
            }

            user.ProfilePicturePath =
                $"/uploads/profile-pictures/{fileName}";
        }

        await _context.SaveChangesAsync();

        await SignInUser(user);

        return Ok(new
        {
            message = "Account setup successful.",
            user = new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.Role,
                user.BirthDate,
                user.PhoneNumber,
                user.Sex,
                user.ProfilePicturePath
            }
        });
    }

  
// PUT: api/Auth/profile
[HttpPut("profile")]
[Authorize]
public async Task<IActionResult> UpdateProfile(
    [FromBody] UpdateProfileDto dto)
{
    var userIdValue = User.FindFirst(
        ClaimTypes.NameIdentifier)?.Value;

    if (!int.TryParse(userIdValue, out var userId))
    {
        return Unauthorized();
    }

    var user = await _context.Users.FindAsync(userId);

    if (user == null)
    {
        return NotFound(new
        {
            message = "User account not found."
        });
    }

    // The administrator's email is fixed (the admin Settings page shows it
    // as read-only), so a changed email is refused here too.
    if (dto.Email != null &&
        user.Role == "Admin" &&
        !string.Equals(dto.Email.Trim(), user.Email, StringComparison.OrdinalIgnoreCase))
    {
        return BadRequest(new
        {
            message = "The administrator email can't be changed."
        });
    }

    if (dto.Email != null)
    {
        var email = dto.Email.Trim().ToLowerInvariant();

        var emailExists = await _context.Users.AnyAsync(
            u => u.Email == email && u.Id != userId);

        if (emailExists)
        {
            return BadRequest(new
            {
                message = "Email is already registered."
            });
        }

        user.Email = email;
    }

    if (dto.FullName != null)
        user.FullName = dto.FullName.Trim();

    if (dto.BirthDate.HasValue)
        user.BirthDate = dto.BirthDate.Value;

    if (dto.PhoneNumber != null)
        user.PhoneNumber = dto.PhoneNumber.Trim();

    if (dto.Sex != null)
    {
        var normalizedSex = NormalizeSex(dto.Sex);

        if (normalizedSex == null)
        {
            return BadRequest(new
            {
                message = "Please select male or female."
            });
        }

        user.Sex = normalizedSex;
    }

    await _context.SaveChangesAsync();
    await SignInUser(user);

    return Ok(new
    {
        message = "Profile updated successfully.",
        fullName = user.FullName,
        email = user.Email,
        birthDate = user.BirthDate,
        phoneNumber = user.PhoneNumber,
        sex = user.Sex
    });
}




    // POST: api/Auth/verify-password
    // Settings asks for the current password before opening Account Management.
    [HttpPost("verify-password")]
    [Authorize]
    public async Task<IActionResult> VerifyPassword(VerifyPasswordDto dto)
    {
        var user = await GetSignedInUserAsync();

        if (user == null)
        {
            return Unauthorized();
        }

        var result = _passwordHasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            dto.Password
        );

        if (result == PasswordVerificationResult.Failed)
        {
            return BadRequest(new
            {
                message = "Incorrect password."
            });
        }

        return Ok(new { message = "Password verified." });
    }

    // PUT: api/Auth/password
    [HttpPut("password")]
    [Authorize]
    public async Task<IActionResult> ChangePassword(ChangePasswordDto dto)
    {
        var user = await GetSignedInUserAsync();

        if (user == null)
        {
            return Unauthorized();
        }

        var result = _passwordHasher.VerifyHashedPassword(
            user,
            user.PasswordHash,
            dto.CurrentPassword
        );

        if (result == PasswordVerificationResult.Failed)
        {
            return BadRequest(new
            {
                message = "Your current password is incorrect."
            });
        }

        user.PasswordHash = _passwordHasher.HashPassword(
            user,
            dto.NewPassword
        );

        await _context.SaveChangesAsync();

        return Ok(new { message = "Password updated." });
    }

    // POST: api/Auth/profile-picture   (multipart/form-data)
    //   profilePicture -> an uploaded image, or
    //   preset         -> one of the colour avatars ("orange", "red", "navy")
    [HttpPost("profile-picture")]
    [Authorize]
    public async Task<IActionResult> UpdateProfilePicture(
        [FromForm] IFormFile? profilePicture,
        [FromForm] string? preset)
    {
        var user = await GetSignedInUserAsync();

        if (user == null)
        {
            return Unauthorized();
        }

        var oldPath = user.ProfilePicturePath;

        if (profilePicture != null && profilePicture.Length > 0)
        {
            var allowedTypes = new[]
            {
                "image/jpeg",
                "image/png",
                "image/webp"
            };

            if (!allowedTypes.Contains(profilePicture.ContentType))
            {
                return BadRequest(new
                {
                    message = "Please select a JPG, PNG, or WEBP image."
                });
            }

            if (profilePicture.Length > 5 * 1024 * 1024)
            {
                return BadRequest(new
                {
                    message = "The image must be 5 MB or smaller."
                });
            }

            var uploadsFolder = Path.Combine(
                _environment.WebRootPath,
                "uploads",
                "profile-pictures"
            );

            Directory.CreateDirectory(uploadsFolder);

            var fileName = $"{Guid.NewGuid()}" +
                Path.GetExtension(profilePicture.FileName);

            using (var stream = new FileStream(
                Path.Combine(uploadsFolder, fileName),
                FileMode.Create))
            {
                await profilePicture.CopyToAsync(stream);
            }

            user.ProfilePicturePath = $"/uploads/profile-pictures/{fileName}";
        }
        else if (preset == "orange" || preset == "red" || preset == "navy")
        {
            user.ProfilePicturePath = $"preset:{preset}";
        }
        else
        {
            return BadRequest(new
            {
                message = "Choose a picture or an avatar."
            });
        }

        await _context.SaveChangesAsync();

        // Only files under wwwroot/uploads are ever removed
        if (!string.IsNullOrWhiteSpace(oldPath) &&
            oldPath.StartsWith("/uploads/profile-pictures/"))
        {
            var oldFile = Path.Combine(
                _environment.WebRootPath,
                oldPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar)
            );

            try
            {
                if (System.IO.File.Exists(oldFile))
                {
                    System.IO.File.Delete(oldFile);
                }
            }
            catch (IOException)
            {
                // A leftover file is not worth failing the request
            }
        }

        return Ok(new
        {
            message = "Profile picture updated.",
            profilePicturePath = user.ProfilePicturePath
        });
    }

    private async Task<User?> GetSignedInUserAsync()
    {
        if (!int.TryParse(
                User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
                out var userId))
        {
            return null;
        }

        return await _context.Users.FindAsync(userId);
    }


    // POST: api/Auth/logout
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await HttpContext.SignOutAsync(
            CookieAuthenticationDefaults.AuthenticationScheme
        );

        return Ok(new
        {
            message = "Logout successful."
        });
    }

    // GET: api/Auth/me
   [HttpGet("me")]
[Authorize]
public async Task<IActionResult> GetCurrentUser()
{
    var userIdValue = User.FindFirst(
        ClaimTypes.NameIdentifier)?.Value;

    if (!int.TryParse(userIdValue, out var userId))
    {
        return Unauthorized();
    }

    var user = await _context.Users.FindAsync(userId);

    if (user == null)
    {
        return NotFound();
    }

    return Ok(new
    {
        id = user.Id,
        fullName = user.FullName,
        email = user.Email,
        role = user.Role,
        birthDate = user.BirthDate,
        phoneNumber = user.PhoneNumber,
        sex = user.Sex,
        profilePicturePath = user.ProfilePicturePath
    });
}

    // Accepts "male"/"female" in any letter case; anything else returns null
    private static string? NormalizeSex(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            "male" => "Male",
            "female" => "Female",
            _ => null
        };
    }

    // persistent: true = "Remember me" (30 days), false = until the browser
    // closes. null keeps whatever the current session already uses (used when
    // the cookie is refreshed after a profile change).
    private async Task SignInUser(User user, bool? persistent = null)
    {
        if (persistent == null)
        {
            var current = await HttpContext.AuthenticateAsync(
                CookieAuthenticationDefaults.AuthenticationScheme
            );

            persistent = current.Properties?.IsPersistent ?? true;
        }

        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Role, user.Role)
        };

        var identity = new ClaimsIdentity(
            claims,
            CookieAuthenticationDefaults.AuthenticationScheme
        );

        var principal = new ClaimsPrincipal(identity);

        var properties = new AuthenticationProperties
        {
            IsPersistent = persistent.Value
        };

        if (persistent.Value)
        {
            properties.ExpiresUtc = DateTimeOffset.UtcNow.AddDays(30);
        }

        await HttpContext.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            principal,
            properties
        );
    }
}
