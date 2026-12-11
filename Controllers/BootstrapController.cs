using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

// Everything the user site needs to draw a page, in one request:
// the signed-in user, their settings, their care connections, and the
// medications + recorded doses of every profile they may open.
// js/store.js loads this once at the start of each page.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class BootstrapController : ControllerBase
{
    private readonly MediSyncContext _context;

    public BootstrapController(MediSyncContext context)
    {
        _context = context;
    }

    // GET: api/Bootstrap
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        if (!int.TryParse(
                User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
                out var userId))
        {
            return Unauthorized();
        }

        var me = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (me == null)
        {
            return Unauthorized();
        }

        Response.Headers["Cache-Control"] = "no-store";

        var profiles = new Dictionary<string, object>
        {
            ["self"] = await BuildProfileAsync(me.Id, true)
        };

        var connections = await _context.CareConnections
            .AsNoTracking()
            .Where(c =>
                c.CaregiverId == me.Id &&
                c.Status == "Connected" &&
                c.PatientId != null)
            .ToListAsync();

        foreach (var c in connections)
        {
            var patient = await CareAccess.GetSettingsAsync(
                _context, c.PatientId!.Value);

            var medication = CareAccess.Effective(c, patient, "medication");
            var schedule = CareAccess.Effective(c, patient, "schedule");
            var reports = CareAccess.Effective(c, patient, "reports");

            if (medication == "disabled" &&
                schedule == "disabled" &&
                reports == "disabled")
            {
                continue;
            }

            profiles[c.Id.ToString()] = await BuildProfileAsync(
                c.PatientId.Value,
                schedule != "disabled" || reports != "disabled"
            );
        }

        return Ok(new
        {
            user = new
            {
                id = me.Id,
                fullName = me.FullName,
                email = me.Email,
                role = me.Role,
                birthDate = me.BirthDate,
                phoneNumber = me.PhoneNumber,
                sex = me.Sex,
                profilePicturePath = me.ProfilePicturePath
            },
            settings = await CareAccess.BuildSettingsAsync(_context, me.Id),
            care = await CareAccess.BuildCareAsync(_context, me),
            profiles
        });
    }

    private async Task<object> BuildProfileAsync(int ownerId, bool includeDoses)
    {
        var medications = await _context.Medications
            .AsNoTracking()
            .Where(m => m.UserId == ownerId)
            .OrderByDescending(m => m.Id)
            .ToListAsync();

        var doses = new List<object>();

        if (includeDoses && medications.Count > 0)
        {
            var medicationIds = medications.Select(m => m.Id).ToList();

            var histories = await _context.MedicationHistories
                .AsNoTracking()
                .Where(h => medicationIds.Contains(h.MedicationId))
                .ToListAsync();

            foreach (var h in histories)
            {
                if (h.Status != "Taken" &&
                    h.Status != "Late" &&
                    h.Status != "Missed")
                {
                    continue;
                }

                doses.Add(new
                {
                    medicationId = h.MedicationId.ToString(),
                    scheduledTime = h.ScheduledTime
                        .ToString("yyyy-MM-dd'T'HH:mm:ss"),
                    status = h.Status.ToLowerInvariant(),
                    recordedBy = h.RecordedBy,
                    recordedAt = h.TakenAt.HasValue
                        ? DateTime.SpecifyKind(h.TakenAt.Value, DateTimeKind.Utc)
                        : (DateTime?)null
                });
            }
        }

        return new
        {
            medications = medications.Select(MedicationResponseDto.From).ToList(),
            doses
        };
    }
}
