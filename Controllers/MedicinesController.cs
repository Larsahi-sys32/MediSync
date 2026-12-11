using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Text.Json;

namespace MediSyncApi.Controllers;

// profileId (query string) is "self" / missing for the signed-in user, or the
// id of a person they care for. Caregivers can only do what that person's
// permissions allow (see CareAccess).
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MedicinesController : ControllerBase
{
    private const int MaxImageLength = 2_000_000;

    private readonly MediSyncContext _context;

    public MedicinesController(MediSyncContext context)
    {
        _context = context;
    }

    private int GetUserId()
    {
        return int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)!.Value
        );
    }

    private IActionResult NoAccess()
    {
        return StatusCode(403, new
        {
            message = "You do not have permission to do that for this profile."
        });
    }

    // GET: api/Medicines
    [HttpGet]
    public async Task<IActionResult> GetMedicines(
        [FromQuery] string? profileId)
    {
        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, GetUserId(), profileId, "medication", false);

        if (ownerId == null)
        {
            return NoAccess();
        }

        var medicines = await _context.Medications
            .AsNoTracking()
            .Where(m => m.UserId == ownerId)
            .OrderByDescending(m => m.Id)
            .ToListAsync();

        return Ok(medicines.Select(MedicationResponseDto.From));
    }

    // POST: api/Medicines
    [HttpPost]
    public async Task<IActionResult> AddMedicine(
        CreateMedicationDto dto,
        [FromQuery] string? profileId)
    {
        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, GetUserId(), profileId, "medication", true);

        if (ownerId == null)
        {
            return NoAccess();
        }

        if (dto.Image != null && dto.Image.Length > MaxImageLength)
        {
            return BadRequest(new { message = "The image is too large." });
        }

        var reminderTimes = dto.ReminderTimes ?? new List<string>();

        var medication = new Medication
        {
            Name = dto.Name,
            Dosage = dto.Dosage,
            Instructions = dto.Instructions,
            ReminderTime = dto.ReminderTime,
            IsActive = dto.IsActive,
            Strength = dto.Strength,
            Form = dto.Form,
            DoseAmount = dto.DoseAmount,
            QuantityAvailable = dto.QuantityAvailable,
            ScheduleType = dto.ScheduleType,
            Frequency = dto.Frequency,
            TakeEvery = dto.TakeEvery,
            ReminderTimes = JsonSerializer.Serialize(reminderTimes),
            StartDate = dto.StartDate,
            EndDate = dto.EndDate,
            PrescribingDoctor = dto.PrescribingDoctor,
            Image = dto.Image,
            NotificationEnabled = dto.NotificationEnabled,
            UserId = ownerId
        };

        _context.Medications.Add(medication);

        await _context.SaveChangesAsync();

        return Ok(MedicationResponseDto.From(medication));
    }

    // PUT: api/Medicines/1
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateMedicine(
        int id,
        UpdateMedicationDto dto,
        [FromQuery] string? profileId)
    {
        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, GetUserId(), profileId, "medication", true);

        if (ownerId == null)
        {
            return NoAccess();
        }

        if (dto.Image != null && dto.Image.Length > MaxImageLength)
        {
            return BadRequest(new { message = "The image is too large." });
        }

        var medicine = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == id && m.UserId == ownerId);

        if (medicine == null)
        {
            return NotFound();
        }

        medicine.Name = dto.Name;
        medicine.Dosage = dto.Dosage;
        medicine.Instructions = dto.Instructions;
        medicine.ReminderTime = dto.ReminderTime;
        medicine.IsActive = dto.IsActive;
        medicine.Strength = dto.Strength;
        medicine.Form = dto.Form;
        medicine.DoseAmount = dto.DoseAmount;
        medicine.QuantityAvailable = dto.QuantityAvailable;
        medicine.ScheduleType = dto.ScheduleType;
        medicine.Frequency = dto.Frequency;
        medicine.TakeEvery = dto.TakeEvery;
        medicine.ReminderTimes = JsonSerializer.Serialize(
            dto.ReminderTimes ?? new List<string>()
        );
        medicine.StartDate = dto.StartDate;
        medicine.EndDate = dto.EndDate;
        medicine.PrescribingDoctor = dto.PrescribingDoctor;
        medicine.NotificationEnabled = dto.NotificationEnabled;

        if (dto.Image != null)
        {
            medicine.Image = dto.Image;
        }

        await _context.SaveChangesAsync();

        return Ok(MedicationResponseDto.From(medicine));
    }

    // PUT: api/Medicines/1/notifications
    // The Calendar's reminder switch. It needs schedule access, not
    // medication access, so it has its own endpoint.
    [HttpPut("{id}/notifications")]
    public async Task<IActionResult> UpdateNotifications(
        int id,
        UpdateNotificationDto dto,
        [FromQuery] string? profileId)
    {
        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, GetUserId(), profileId, "schedule", true);

        if (ownerId == null)
        {
            return NoAccess();
        }

        var medicine = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == id && m.UserId == ownerId);

        if (medicine == null)
        {
            return NotFound();
        }

        medicine.NotificationEnabled = dto.Enabled;

        await _context.SaveChangesAsync();

        return Ok(MedicationResponseDto.From(medicine));
    }

    // DELETE: api/Medicines/1
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteMedicine(
        int id,
        [FromQuery] string? profileId)
    {
        var ownerId = await CareAccess.ResolveOwnerAsync(
            _context, GetUserId(), profileId, "medication", true);

        if (ownerId == null)
        {
            return NoAccess();
        }

        var medicine = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == id && m.UserId == ownerId);

        if (medicine == null)
        {
            return NotFound();
        }

        // Dose records go with the medication
        await _context.MedicationHistories
            .Where(h => h.MedicationId == id)
            .ExecuteDeleteAsync();

        _context.Medications.Remove(medicine);

        await _context.SaveChangesAsync();

        return NoContent();
    }
}
