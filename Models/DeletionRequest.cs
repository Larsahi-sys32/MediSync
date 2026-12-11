namespace MediSyncApi.Models;

// A user request to delete or deactivate their account, reviewed by an admin.
// No foreign key to Users on purpose: once the admin approves, the user row is
// removed but the request (and its feedback) is kept for the admin history
// and the analytics page.
public class DeletionRequest
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public string UserName { get; set; } = string.Empty;

    public string UserEmail { get; set; } = string.Empty;

    public string Reason { get; set; } = string.Empty;

    public string Feedback { get; set; } = string.Empty;

    // Deletion = remove the account for good when approved
    // Deactivation = suspend the account when approved (the admin can
    // reactivate it later from Registered Users)
    public string Type { get; set; } = "Deletion";

    // Pending, Deleted (approved deletion), Deactivated (approved deactivation)
    public string Status { get; set; } = "Pending";

    public DateTime RequestedAt { get; set; } = DateTime.UtcNow;

    public DateTime? ReviewedAt { get; set; }
}
