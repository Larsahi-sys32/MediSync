using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class CreateMedicationHistoryDto
{
    [Required]
    public int MedicationId { get; set; }

    [Required]
    public DateTime ScheduledTime { get; set; }

    public DateTime? TakenAt { get; set; }

    public string Status { get; set; } = "Pending";
}