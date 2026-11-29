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
}