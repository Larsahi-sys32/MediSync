using MediSyncApi.Data;
using MediSyncApi.DTOs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

// User site: notification switches, missed-dose grace period and the
// default access given to people who look after the user.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class SettingsController : ControllerBase
{
    private static readonly int[] GraceOptions = { 15, 30, 60, 120, 240 };

    private readonly MediSyncContext _context;

    public SettingsController(MediSyncContext context)
    {
        _context = context;
    }

    // PUT: api/Settings   (only the fields that are sent are changed)
    [HttpPut]
    public async Task<IActionResult> Update(UpdateSettingsDto dto)
    {
        if (!int.TryParse(
                User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
                out var userId))
        {
            return Unauthorized();
        }

        if (dto.GraceMinutes.HasValue &&
            !GraceOptions.Contains(dto.GraceMinutes.Value))
        {
            return BadRequest(new { message = "Unsupported grace period." });
        }

        foreach (var level in new[]
        {
            dto.DefaultMedicationAccess,
            dto.DefaultScheduleAccess,
            dto.DefaultReportsAccess
        })
        {
            if (level != null && !CareAccess.IsLevel(level))
            {
                return BadRequest(new { message = "Unknown access level." });
            }
        }

        var settings = await CareAccess.GetSettingsAsync(_context, userId);

        if (dto.GraceMinutes.HasValue)
            settings.GraceMinutes = dto.GraceMinutes.Value;

        if (dto.MedicationReminders.HasValue)
            settings.MedicationReminders = dto.MedicationReminders.Value;

        if (dto.MissedDoseAlerts.HasValue)
            settings.MissedDoseAlerts = dto.MissedDoseAlerts.Value;

        if (dto.RefillReminders.HasValue)
            settings.RefillReminders = dto.RefillReminders.Value;

        if (dto.ConnectionRequests.HasValue)
            settings.ConnectionRequests = dto.ConnectionRequests.Value;

        if (dto.DefaultMedicationAccess != null)
            settings.DefaultMedicationAccess = dto.DefaultMedicationAccess;

        if (dto.DefaultScheduleAccess != null)
            settings.DefaultScheduleAccess = dto.DefaultScheduleAccess;

        if (dto.DefaultReportsAccess != null)
            settings.DefaultReportsAccess = dto.DefaultReportsAccess;

        if (dto.DefaultExportReports.HasValue)
            settings.DefaultExportReports = dto.DefaultExportReports.Value;

        await _context.SaveChangesAsync();

        return Ok(await CareAccess.BuildSettingsAsync(_context, userId));
    }
}
