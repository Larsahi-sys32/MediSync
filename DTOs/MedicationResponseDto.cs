
using System.Text.Json;
using MediSyncApi.Models;

namespace MediSyncApi.DTOs;

public class MedicationResponseDto
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Dosage { get; set; } = string.Empty;

    public string Instructions { get; set; } = string.Empty;

    public DateTime ReminderTime { get; set; }

    public bool IsActive { get; set; }

    public string Strength { get; set; } = string.Empty;

    public string Form { get; set; } = string.Empty;

    public string DoseAmount { get; set; } = string.Empty;

    public int? QuantityAvailable { get; set; }

    public string ScheduleType { get; set; } = "daily";

    public string Frequency { get; set; } = string.Empty;

    public int? TakeEvery { get; set; }

    public List<string> ReminderTimes { get; set; } = new();

    public DateTime? StartDate { get; set; }

    public DateTime? EndDate { get; set; }

    public string PrescribingDoctor { get; set; } = string.Empty;

    public string? Image { get; set; }

    public bool NotificationEnabled { get; set; } = true;

    public static MedicationResponseDto From(Medication m)
    {
        List<string> times;

        try
        {
            times = JsonSerializer.Deserialize<List<string>>(m.ReminderTimes)
                ?? new List<string>();
        }
        catch (JsonException)
        {
            times = new List<string>();
        }

        return new MedicationResponseDto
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
            ReminderTimes = times,
            StartDate = m.StartDate,
            EndDate = m.EndDate,
            PrescribingDoctor = m.PrescribingDoctor,
            Image = m.Image,
            NotificationEnabled = m.NotificationEnabled
        };
    }

}
