using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

// User side: lets a signed-in user ask for their account to be deleted.
// An admin approves it under api/Admin/deletion-requests/{id}/approve.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DeletionRequestsController : ControllerBase
{
    private readonly MediSyncContext _context;

    public DeletionRequestsController(MediSyncContext context)
    {
        _context = context;
    }

    // POST: api/DeletionRequests
    [HttpPost]
    public async Task<IActionResult> Create(CreateDeletionRequestDto dto)
    {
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

        if (user.Role == "Admin")
        {
            return BadRequest(new
            {
                message = "Administrator accounts cannot be deleted this way."
            });
        }

        var alreadyPending = await _context.DeletionRequests.AnyAsync(r =>
            r.UserId == userId && r.Status == "Pending");

        if (alreadyPending)
        {
            return BadRequest(new
            {
                message = "You already have a deletion request awaiting review."
            });
        }

        var request = new DeletionRequest
        {
            UserId = user.Id,
            UserName = user.FullName,
            UserEmail = user.Email,
            Reason = dto.Reason.Trim(),
            Feedback = (dto.Feedback ?? string.Empty).Trim()
        };

        _context.DeletionRequests.Add(request);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Deletion request submitted for review.",
            request.Id
        });
    }
}
