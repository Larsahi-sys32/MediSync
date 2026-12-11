
using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MedicationHistoriesController : ControllerBase
{
    private readonly MediSyncContext _context;

    public MedicationHistoriesController(MediSyncContext context)
    {
        _context = context;
    }

    private int GetUserId()
    {
        return int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)!.Value
        );
    }

    // GET: api/MedicationHistories
    [HttpGet]
    public async Task<IActionResult> GetHistory()
    {
        var userId = GetUserId();

        var histories = await _context.MedicationHistories
            .Where(h => h.Medication != null &&
                        h.Medication.UserId == userId)
            .Select(h => new
            {
                h.Id,
                h.MedicationId,
                MedicationName = h.Medication!.Name,
                h.ScheduledTime,
                h.TakenAt,
                h.Status
            })
            .ToListAsync();

        return Ok(histories);
    }

    // POST: api/MedicationHistories
    [HttpPost]
    public async Task<IActionResult> CreateHistory(
        CreateMedicationHistoryDto dto)
    {
        var userId = GetUserId();

        var medication = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == dto.MedicationId &&
                m.UserId == userId);

        if (medication == null)
        {
            return NotFound("Medication not found.");
        }

        var allowedStatuses = new[]
        {
            "Pending",
            "Taken",
            "Late",
            "Skipped",
            "Missed"
        };

        if (!allowedStatuses.Contains(dto.Status))
        {
            return BadRequest("Invalid medication status.");
        }

        var history = new MedicationHistory
        {
            MedicationId = dto.MedicationId,
            ScheduledTime = dto.ScheduledTime,
            TakenAt = dto.TakenAt,
            Status = dto.Status
        };

        _context.MedicationHistories.Add(history);

        await _context.SaveChangesAsync();

        return Ok(history);
    }

    // PUT: api/MedicationHistories/dose?profileId=3
    // Records one dose from the Calendar / Adherence "Mark as" menu.
    // One record per medication + reminder time: sending it again changes it.
    [HttpPut("dose")]
    public async Task<IActionResult> RecordDose(
        RecordDoseDto dto,
        [FromQuery] string? profileId)
    {
        var userId = GetUserId();

        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, userId, profileId, "schedule", true);

        if (ownerId == null)
        {
            return StatusCode(403, new
            {
                message = "You have view-only access to this profile's schedule."
            });
        }

        var allowedStatuses = new[] { "Taken", "Late", "Missed" };

        if (!allowedStatuses.Contains(dto.Status))
        {
            return BadRequest(new { message = "Unknown dose status." });
        }

        var medication = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == dto.MedicationId && m.UserId == ownerId);

        if (medication == null)
        {
            return NotFound(new { message = "Medication not found." });
        }

        // Keep the user's own clock time, down to the minute
        var t = dto.ScheduledTime;
        var scheduled = new DateTime(
            t.Year, t.Month, t.Day, t.Hour, t.Minute, 0,
            DateTimeKind.Unspecified
        );

        var user = await _context.Users.FindAsync(userId);

        var recordedBy = user == null || string.IsNullOrWhiteSpace(user.FullName)
            ? user?.Email ?? string.Empty
            : user.FullName;

        var history = await _context.MedicationHistories
            .FirstOrDefaultAsync(h =>
                h.MedicationId == medication.Id &&
                h.ScheduledTime == scheduled);

        if (history == null)
        {
            history = new MedicationHistory
            {
                MedicationId = medication.Id,
                ScheduledTime = scheduled
            };

            _context.MedicationHistories.Add(history);
        }

        history.Status = dto.Status;
        history.TakenAt = dto.Status == "Missed" ? null : DateTime.UtcNow;
        history.RecordedBy = recordedBy;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            history.Id,
            history.MedicationId,
            history.Status,
            history.RecordedBy
        });
    }

    // PUT: api/MedicationHistories/1/taken
    [HttpPut("{id}/taken")]
    public async Task<IActionResult> MarkAsTaken(int id)
    {
        var userId = GetUserId();

        var history = await _context.MedicationHistories
            .FirstOrDefaultAsync(h =>
                h.Id == id &&
                h.Medication != null &&
                h.Medication.UserId == userId);

        if (history == null)
        {
            return NotFound();
        }

        history.Status = "Taken";
        history.TakenAt = DateTime.Now;

        await _context.SaveChangesAsync();

        return Ok(history);
    }

    // PUT: api/MedicationHistories/1/skipped
    [HttpPut("{id}/skipped")]
    public async Task<IActionResult> MarkAsSkipped(int id)
    {
        var userId = GetUserId();

        var history = await _context.MedicationHistories
            .FirstOrDefaultAsync(h =>
                h.Id == id &&
                h.Medication != null &&
                h.Medication.UserId == userId);

        if (history == null)
        {
            return NotFound();
        }

        history.Status = "Skipped";
        history.TakenAt = null;

        await _context.SaveChangesAsync();

        return Ok(history);
    }

    // PUT: api/MedicationHistories/1/missed
    [HttpPut("{id}/missed")]
    public async Task<IActionResult> MarkAsMissed(int id)
    {
        var userId = GetUserId();

        var history = await _context.MedicationHistories
            .FirstOrDefaultAsync(h =>
                h.Id == id &&
                h.Medication != null &&
                h.Medication.UserId == userId);

        if (history == null)
        {
            return NotFound();
        }

        history.Status = "Missed";
        history.TakenAt = null;

        await _context.SaveChangesAsync();

        return Ok(history);
    }

    // GET: api/MedicationHistories/medication/2
    [HttpGet("medication/{medicationId}")]
    public async Task<IActionResult> GetHistoryByMedication(
        int medicationId)
    {
        var userId = GetUserId();

        var histories = await _context.MedicationHistories
            .Where(h =>
                h.MedicationId == medicationId &&
                h.Medication != null &&
                h.Medication.UserId == userId)
            .Select(h => new
            {
                h.Id,
                h.MedicationId,
                MedicationName = h.Medication!.Name,
                h.ScheduledTime,
                h.TakenAt,
                h.Status
            })
            .ToListAsync();

        return Ok(histories);
    }
}
