namespace MediSyncApi.Models;

// Per-user settings from Settings > Notifications and
// Settings > People I Care For > Access Permissions.
// One row per user, created the first time it is needed.
public class UserSettings
{
    // Same value as Users.Id (no separate key)
    public int UserId { get; set; }

    // Missed-dose grace period in minutes
    public int GraceMinutes { get; set; } = 60;

    public bool MedicationReminders { get; set; } = true;

    public bool MissedDoseAlerts { get; set; } = true;

    public bool RefillReminders { get; set; } = true;

    public bool ConnectionRequests { get; set; } = true;

    // Default access for everyone who looks after this user
    // ("manage", "view" or "disabled")
    public string DefaultMedicationAccess { get; set; } = "manage";

    public string DefaultScheduleAccess { get; set; } = "view";

    public string DefaultReportsAccess { get; set; } = "view";

    public bool DefaultExportReports { get; set; } = false;
}
