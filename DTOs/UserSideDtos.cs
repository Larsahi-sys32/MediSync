using System.ComponentModel.DataAnnotations;

namespace MediSyncApi.DTOs;

public class VerifyPasswordDto
{
    [Required]
    public string Password { get; set; } = string.Empty;
}

public class ChangePasswordDto
{
    [Required]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required]
    [MinLength(8)]
    public string NewPassword { get; set; } = string.Empty;
}

// Every field is optional: only the ones that are sent are changed.
public class UpdateSettingsDto
{
    public int? GraceMinutes { get; set; }

    public bool? MedicationReminders { get; set; }

    public bool? MissedDoseAlerts { get; set; }

    public bool? RefillReminders { get; set; }

    public bool? ConnectionRequests { get; set; }

    // "manage", "view" or "disabled"
    public string? DefaultMedicationAccess { get; set; }

    public string? DefaultScheduleAccess { get; set; }

    public string? DefaultReportsAccess { get; set; }

    public bool? DefaultExportReports { get; set; }
}

public class RecordDoseDto
{
    [Required]
    public int MedicationId { get; set; }

    // The reminder time on the user's own clock (no time zone), for
    // example 2026-12-10T08:00:00
    [Required]
    public DateTime ScheduledTime { get; set; }

    // "Taken", "Late" or "Missed"
    [Required]
    public string Status { get; set; } = string.Empty;
}

public class UpdateNotificationDto
{
    public bool Enabled { get; set; } = true;
}

public class CreateConnectionRequestDto
{
    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    // "caregiver" = I want to look after this person
    // "patient"   = I want this person to look after me
    [Required]
    public string Direction { get; set; } = string.Empty;

    [Required]
    public string Relation { get; set; } = string.Empty;
}

public class CreateCareProfileDto
{
    [Required]
    public string Name { get; set; } = string.Empty;

    [Required]
    public string Relation { get; set; } = string.Empty;

    public string? Nickname { get; set; }

    [EmailAddress]
    public string? Email { get; set; }
}

public class UpdateCarePersonDto
{
    [Required]
    public string Relation { get; set; } = string.Empty;

    public string? Nickname { get; set; }
}

// null or "inherit" = use the default
public class UpdatePermissionsDto
{
    public string? Medication { get; set; }

    public string? Schedule { get; set; }

    public string? Reports { get; set; }

    public bool? ExportReports { get; set; }
}
