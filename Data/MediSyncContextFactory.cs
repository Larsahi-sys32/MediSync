using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace MediSyncApi.Data;

public class MediSyncContextFactory : IDesignTimeDbContextFactory<MediSyncContext>
{
    public MediSyncContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<MediSyncContext>();

        optionsBuilder.UseSqlite("Data Source=medisync.db");

        return new MediSyncContext(optionsBuilder.Options);
    }
}