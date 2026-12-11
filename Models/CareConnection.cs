namespace MediSyncApi.Models;

// One row for every "person I care for" entry shown in Settings > People I Care For.
//
//  Pending       a request sent by email, waiting for the other person
//  Connected     accepted: CaregiverId looks after PatientId
//  Disconnected  the caregiver ended it (kept as an archived profile)
//  NotConnected  a profile the caregiver created for someone without an
//                account (no medications, just a record)
//
// No foreign keys to Users on purpose (same as UserActivity and
// DeletionRequest): AdminController removes these rows when it deletes a user.
public class CareConnection
{
    public int Id { get; set; }

    // The user who sent the request / created the profile
    public int RequesterId { get; set; }

    // "Caregiver" or "Patient": the role the requester takes in the connection
    public string RequesterRole { get; set; } = "Caregiver";

    // Email of the other person (request target or optional profile email)
    public string TargetEmail { get; set; } = string.Empty;

    // Only used by NotConnected profiles (no account to read the name from)
    public string ProfileName { get; set; } = string.Empty;

    // How the patient is related to the caregiver (Mother, Father, ...)
    public string Relation { get; set; } = string.Empty;

    // The caregiver's own nickname for the patient
    public string Nickname { get; set; } = string.Empty;

    public string Status { get; set; } = "Pending";

    // Both are set once the request is accepted
    public int? CaregiverId { get; set; }

    public int? PatientId { get; set; }

    // What the PATIENT lets this caregiver do.
    // null = use the patient's default (UserSettings.Default*Access).
    // Values: "manage", "view", "disabled"
    public string? MedicationAccess { get; set; }

    public string? ScheduleAccess { get; set; }

    public string? ReportsAccess { get; set; }

    public bool? ExportReports { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public DateTime? RespondedAt { get; set; }
}
