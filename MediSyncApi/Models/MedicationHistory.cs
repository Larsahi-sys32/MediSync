namespace MediSyncApi.Models;

public class MedicationHistory
{
    public int Id { get; set; }

    public int MedicationId { get; set; }

    public DateTime ScheduledTime { get; set; }

    public DateTime? TakenAt { get; set; }

    public string Status { get; set; } = "Pending";

    public Medication? Medication { get; set; }
}