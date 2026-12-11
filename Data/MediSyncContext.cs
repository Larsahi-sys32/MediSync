using MediSyncApi.Models;
using Microsoft.EntityFrameworkCore;

namespace MediSyncApi.Data;

public class MediSyncContext : DbContext
{
    public MediSyncContext(DbContextOptions<MediSyncContext> options)
        : base(options)
    {
    }

    public DbSet<Medication> Medications { get; set; }

    public DbSet<MedicationHistory> MedicationHistories { get; set; }

    public DbSet<User> Users { get; set; }

    public DbSet<BugReport> BugReports { get; set; }

    public DbSet<DeletionRequest> DeletionRequests { get; set; }

    public DbSet<UserActivity> UserActivities { get; set; }

    public DbSet<UserSettings> UserSettings { get; set; }

    public DbSet<CareConnection> CareConnections { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Keep bug tickets when the reporter account is deleted
        modelBuilder.Entity<BugReport>()
            .HasOne(b => b.User)
            .WithMany()
            .HasForeignKey(b => b.UserId)
            .OnDelete(DeleteBehavior.SetNull);

        // At most one activity row per user per hour
        modelBuilder.Entity<UserActivity>()
            .HasIndex(a => new { a.UserId, a.HourUtc })
            .IsUnique();

        modelBuilder.Entity<UserActivity>()
            .HasIndex(a => a.HourUtc);

        modelBuilder.Entity<UserSettings>()
            .HasKey(s => s.UserId);

        modelBuilder.Entity<CareConnection>()
            .HasIndex(c => c.RequesterId);

        modelBuilder.Entity<CareConnection>()
            .HasIndex(c => c.TargetEmail);
    }
}
