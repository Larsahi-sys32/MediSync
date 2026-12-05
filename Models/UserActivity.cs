namespace MediSyncApi.Models;

// One row per user per UTC hour in which the user made a request.
// Powers the Active Users graph (daily / monthly) on the admin Analytics page.
public class UserActivity
{
    public int Id { get; set; }

    public int UserId { get; set; }

    // Start of the UTC hour (minutes and seconds zeroed)
    public DateTime HourUtc { get; set; }
}
