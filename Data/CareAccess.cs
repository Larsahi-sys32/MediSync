using MediSyncApi.Models;
using Microsoft.EntityFrameworkCore;

namespace MediSyncApi.Data;

// Shared rules for "people I care for": who may see or change whose data,
// and the shapes the user site reads (settings + care connections).
public static class CareAccess
{
    private static readonly string[] Levels = { "manage", "view", "disabled" };

    public static bool IsLevel(string? value)
    {
        return value != null && Levels.Contains(value);
    }

    // The user's settings row (created with the defaults the first time).
    public static async Task<UserSettings> GetSettingsAsync(
        MediSyncContext db,
        int userId)
    {
        var settings = await db.UserSettings
            .FirstOrDefaultAsync(s => s.UserId == userId);

        if (settings != null)
        {
            return settings;
        }

        settings = new UserSettings { UserId = userId };
        db.UserSettings.Add(settings);

        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Two requests created it at the same moment: use the other one
            db.Entry(settings).State = EntityState.Detached;

            settings = await db.UserSettings
                .FirstAsync(s => s.UserId == userId);
        }

        return settings;
    }

    // What the patient lets this caregiver do in one area:
    // "medication", "schedule" or "reports".
    public static string Effective(
        CareConnection connection,
        UserSettings patient,
        string area)
    {
        string? custom;
        string fallback;

        switch (area)
        {
            case "medication":
                custom = connection.MedicationAccess;
                fallback = patient.DefaultMedicationAccess;
                break;
            case "schedule":
                custom = connection.ScheduleAccess;
                fallback = patient.DefaultScheduleAccess;
                break;
            default:
                custom = connection.ReportsAccess;
                fallback = patient.DefaultReportsAccess;
                break;
        }

        var value = custom ?? fallback;

        return IsLevel(value) ? value : "view";
    }

    public static bool EffectiveExport(
        CareConnection connection,
        UserSettings patient)
    {
        return connection.ExportReports ?? patient.DefaultExportReports;
    }

    // Finds whose data a request is for.
    //  profileId null / "self"  -> the signed-in user (always allowed)
    //  profileId = connection id -> the patient, only when the caller is a
    //                              connected caregiver with enough access
    // Returns null when the request is not allowed.
    public static async Task<int?> ResolveOwnerAsync(
        MediSyncContext db,
        int callerId,
        string? profileId,
        string area,
        bool needManage)
    {
        if (string.IsNullOrWhiteSpace(profileId) || profileId == "self")
        {
            return callerId;
        }

        if (!int.TryParse(profileId, out var connectionId))
        {
            return null;
        }

        var connection = await db.CareConnections
            .AsNoTracking()
            .FirstOrDefaultAsync(c =>
                c.Id == connectionId &&
                c.CaregiverId == callerId &&
                c.Status == "Connected" &&
                c.PatientId != null);

        if (connection == null)
        {
            return null;
        }

        var patientSettings = await GetSettingsAsync(
            db,
            connection.PatientId!.Value
        );

        var level = Effective(connection, patientSettings, area);

        if (level == "disabled" || (needManage && level != "manage"))
        {
            return null;
        }

        return connection.PatientId;
    }

    public static async Task<object> BuildSettingsAsync(
        MediSyncContext db,
        int userId)
    {
        var s = await GetSettingsAsync(db, userId);

        return new
        {
            graceMinutes = s.GraceMinutes,
            prefs = new
            {
                medicationReminders = s.MedicationReminders,
                missedDoseAlerts = s.MissedDoseAlerts,
                refillReminders = s.RefillReminders,
                connectionRequests = s.ConnectionRequests
            },
            accessDefaults = new
            {
                medication = s.DefaultMedicationAccess,
                schedule = s.DefaultScheduleAccess,
                reports = s.DefaultReportsAccess,
                exportReports = s.DefaultExportReports
            }
        };
    }

    // Everything Settings > People I Care For needs, from the point of view
    // of the signed-in user:
    //   people            profiles I look after (what they let me do)
    //   caregivers        people who look after me (what I let them do)
    //   incomingRequests  requests sent to my email
    //   outgoingRequests  requests I sent
    public static async Task<object> BuildCareAsync(
        MediSyncContext db,
        User me)
    {
        var rows = await db.CareConnections
            .AsNoTracking()
            .Where(c =>
                c.RequesterId == me.Id ||
                c.CaregiverId == me.Id ||
                c.PatientId == me.Id ||
                (c.Status == "Pending" && c.TargetEmail == me.Email))
            .OrderBy(c => c.Id)
            .ToListAsync();

        var userIds = new List<int>();

        foreach (var row in rows)
        {
            userIds.Add(row.RequesterId);

            if (row.CaregiverId.HasValue) userIds.Add(row.CaregiverId.Value);
            if (row.PatientId.HasValue) userIds.Add(row.PatientId.Value);
        }

        var users = await db.Users
            .AsNoTracking()
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new { u.Id, u.FullName, u.Email })
            .ToListAsync();

        string NameOf(int id)
        {
            var user = users.FirstOrDefault(u => u.Id == id);

            if (user == null) return "MediSync user";

            return string.IsNullOrWhiteSpace(user.FullName)
                ? user.Email
                : user.FullName;
        }

        string EmailOf(int id)
        {
            return users.FirstOrDefault(u => u.Id == id)?.Email ?? string.Empty;
        }

        var people = new List<object>();

        foreach (var c in rows)
        {
            if (c.Status == "NotConnected" && c.RequesterId == me.Id)
            {
                people.Add(new
                {
                    id = c.Id.ToString(),
                    name = c.ProfileName,
                    nickname = c.Nickname,
                    relation = c.Relation,
                    email = c.TargetEmail,
                    status = "not-connected",
                    source = "created",
                    permissions = (object?)null
                });

                continue;
            }

            if (c.CaregiverId != me.Id || !c.PatientId.HasValue ||
                (c.Status != "Connected" && c.Status != "Disconnected"))
            {
                continue;
            }

            object? permissions = null;

            if (c.Status == "Connected")
            {
                var patient = await GetSettingsAsync(db, c.PatientId.Value);

                permissions = new
                {
                    medication = Effective(c, patient, "medication"),
                    schedule = Effective(c, patient, "schedule"),
                    reports = Effective(c, patient, "reports"),
                    exportReports = EffectiveExport(c, patient)
                };
            }

            people.Add(new
            {
                id = c.Id.ToString(),
                name = NameOf(c.PatientId.Value),
                nickname = c.Nickname,
                relation = c.Relation,
                email = EmailOf(c.PatientId.Value),
                status = c.Status == "Connected" ? "connected" : "disconnected",
                source = "request",
                permissions
            });
        }

        var caregivers = rows
            .Where(c =>
                c.PatientId == me.Id &&
                c.Status == "Connected" &&
                c.CaregiverId.HasValue)
            .Select(c => new
            {
                id = c.Id.ToString(),
                name = NameOf(c.CaregiverId!.Value),
                email = EmailOf(c.CaregiverId.Value),
                permissionOverrides = new
                {
                    medication = c.MedicationAccess,
                    schedule = c.ScheduleAccess,
                    reports = c.ReportsAccess,
                    exportReports = c.ExportReports
                }
            })
            .ToList();

        var incoming = rows
            .Where(c =>
                c.Status == "Pending" &&
                c.TargetEmail == me.Email &&
                c.RequesterId != me.Id)
            .Select(c => new
            {
                id = c.Id.ToString(),
                name = NameOf(c.RequesterId),
                email = EmailOf(c.RequesterId),
                relation = c.Relation,
                direction = c.RequesterRole.ToLowerInvariant(),
                detail = c.RequesterRole == "Caregiver"
                    ? "Wants to look after your medication"
                    : "Wants to be looked after by you",
                createdAt = DateTime.SpecifyKind(c.CreatedAt, DateTimeKind.Utc)
            })
            .ToList();

        var outgoing = rows
            .Where(c => c.Status == "Pending" && c.RequesterId == me.Id)
            .Select(c => new
            {
                id = c.Id.ToString(),
                email = c.TargetEmail,
                direction = c.RequesterRole.ToLowerInvariant(),
                relation = c.Relation,
                status = "pending",
                detail = c.RequesterRole == "Caregiver"
                    ? "You want to look after this person"
                    : "You want this person to look after you"
            })
            .ToList();

        return new
        {
            people,
            caregivers,
            incomingRequests = incoming,
            outgoingRequests = outgoing
        };
    }
}
