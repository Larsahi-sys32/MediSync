namespace MediSyncApi.Models;

public class MedicationHistory
{
    public int Id { get; set; }

    public int MedicationId { get; set; }

    public DateTime ScheduledTime { get; set; }

    public DateTime? TakenAt { get; set; }

    // Pending, Taken, Late (taken but late), Skipped, Missed
    public string Status { get; set; } = "Pending";

    // Name of the person who recorded the dose (may be a caregiver)
    public string RecordedBy { get; set; } = string.Empty;

    public Medication? Medication { get; set; }
}