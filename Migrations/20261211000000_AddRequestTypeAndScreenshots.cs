using MediSyncApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediSyncApi.Migrations;

/// <inheritdoc />
[DbContext(typeof(MediSyncContext))]
[Migration("20261211000000_AddRequestTypeAndScreenshots")]
public partial class _20261211000000_AddRequestTypeAndScreenshots : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "Type",
            table: "DeletionRequests",
            type: "TEXT",
            nullable: false,
            defaultValue: "Deletion");

        migrationBuilder.AddColumn<string>(
            name: "ScreenshotPaths",
            table: "BugReports",
            type: "TEXT",
            nullable: false,
            defaultValue: "[]");

        // Reports made before several images were allowed keep their image
        migrationBuilder.Sql(
            "UPDATE BugReports SET ScreenshotPaths = json_array(ScreenshotPath) " +
            "WHERE ScreenshotPath IS NOT NULL AND ScreenshotPath <> '';");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "ScreenshotPaths",
            table: "BugReports");

        migrationBuilder.DropColumn(
            name: "Type",
            table: "DeletionRequests");
    }
}
