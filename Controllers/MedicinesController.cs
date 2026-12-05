
using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using System.Text.Json;

namespace MediSyncApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class MedicinesController : ControllerBase
{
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

    // GET: api/Medicines
    [HttpGet]
    public async Task<IActionResult> GetMedicines()
    {
        var userId = GetUserId();

        var medicines = await _context.Medications
            .Where(m => m.UserId == userId)
            .Select(m => new MedicationResponseDto
            {
                Id = m.Id,
                Name = m.Name,
                Dosage = m.Dosage,
                Instructions = m.Instructions,
                ReminderTime = m.ReminderTime,
                IsActive = m.IsActive,
                Strength = m.Strength,
                Form = m.Form,
                DoseAmount = m.DoseAmount,
                QuantityAvailable = m.QuantityAvailable,
                ScheduleType = m.ScheduleType,
                Frequency = m.Frequency,
                TakeEvery = m.TakeEvery,
                ReminderTimes = JsonSerializer.Deserialize<List<string>>(
                    m.ReminderTimes
                ) ?? new List<string>(),
                StartDate = m.StartDate,
                EndDate = m.EndDate,
        PrescribingDoctor = m.PrescribingDoctor,
        Image = m.Image
            })
            .ToListAsync();

        return Ok(medicines);
    }

    // POST: api/Medicines
    [HttpPost]
    public async Task<IActionResult> AddMedicine(
        CreateMedicationDto dto)
    {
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
             UserId = GetUserId()
        };

        _context.Medications.Add(medication);

        await _context.SaveChangesAsync();

        return Ok(medication);
    }

    // PUT: api/Medicines/1
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateMedicine(
        int id,
        UpdateMedicationDto dto)
    {
        var userId = GetUserId();

        var medicine = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == id && m.UserId == userId);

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

        if (dto.Image != null)
    {
         medicine.Image = dto.Image;
    }

        await _context.SaveChangesAsync();

        return Ok(medicine);
    }

    // DELETE: api/Medicines/1
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteMedicine(int id)
    {
        var userId = GetUserId();

        var medicine = await _context.Medications
            .FirstOrDefaultAsync(m =>
                m.Id == id && m.UserId == userId);

        if (medicine == null)
        {
            return NotFound();
        }

        _context.Medications.Remove(medicine);

        await _context.SaveChangesAsync();

        return NoContent();
    }
}
