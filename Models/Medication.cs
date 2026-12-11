
namespace MediSyncApi.Models;

public class Medication
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Dosage { get; set; } = string.Empty;

    public string Instructions { get; set; } = string.Empty;

    public DateTime ReminderTime { get; set; }

    public bool IsActive { get; set; } = true;

    // Medication information
    public string Strength { get; set; } = string.Empty;

    public string Form { get; set; } = string.Empty;

    public string DoseAmount { get; set; } = string.Empty;

    public int? QuantityAvailable { get; set; }

    // Schedule information
    public string ScheduleType { get; set; } = "daily";

    public string Frequency { get; set; } = string.Empty;

    public int? TakeEvery { get; set; }

    public string ReminderTimes { get; set; } = "[]";

    public DateTime? StartDate { get; set; }

    public DateTime? EndDate { get; set; }

    // Prescription information
    public string PrescribingDoctor { get; set; } = string.Empty;

    public string? Image { get; set; }

    // Dose reminder alerts on/off for this medication (Calendar toggle)
    public bool NotificationEnabled { get; set; } = true;

    // The user who owns this medication
    public int? UserId { get; set; }

    public User? User { get; set; }
}
