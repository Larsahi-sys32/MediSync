
using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class UpdateMedicationDto
{
    [Required]
    public string Name { get; set; } = string.Empty;

    [Required]
    public string Dosage { get; set; } = string.Empty;

    public string Instructions { get; set; } = string.Empty;

    public DateTime ReminderTime { get; set; }

    public bool IsActive { get; set; } = true;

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

}
