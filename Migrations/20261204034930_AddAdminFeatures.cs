using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediSyncApi.Migrations;

/// <inheritdoc />
public partial class _20261204034930_AddAdminFeatures : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>(
            name: "IsSuspended",
            table: "Users",
            type: "INTEGER",
            nullable: false,
            defaultValue: false);

        migrationBuilder.AddColumn<DateTime>(
            name: "LastActiveAt",
            table: "Users",
            type: "TEXT",
            nullable: true);

        migrationBuilder.CreateTable(
            name: "BugReports",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                UserId = table.Column<int>(type: "INTEGER", nullable: true),
                ReporterName = table.Column<string>(type: "TEXT", nullable: false),
                Message = table.Column<string>(type: "TEXT", nullable: false),
                ScreenshotPath = table.Column<string>(type: "TEXT", nullable: true),
                Status = table.Column<string>(type: "TEXT", nullable: false),
                CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_BugReports", x => x.Id);
                table.ForeignKey(
                    name: "FK_BugReports_Users_UserId",
                    column: x => x.UserId,
                    principalTable: "Users",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.SetNull);
            });

        migrationBuilder.CreateTable(
            name: "DeletionRequests",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                UserId = table.Column<int>(type: "INTEGER", nullable: false),
                UserName = table.Column<string>(type: "TEXT", nullable: false),
                UserEmail = table.Column<string>(type: "TEXT", nullable: false),
                Reason = table.Column<string>(type: "TEXT", nullable: false),
                Feedback = table.Column<string>(type: "TEXT", nullable: false),
                Status = table.Column<string>(type: "TEXT", nullable: false),
                RequestedAt = table.Column<DateTime>(type: "TEXT", nullable: false),
                ReviewedAt = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_DeletionRequests", x => x.Id);
            });

        migrationBuilder.CreateTable(
            name: "UserActivities",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                UserId = table.Column<int>(type: "INTEGER", nullable: false),
                HourUtc = table.Column<DateTime>(type: "TEXT", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_UserActivities", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_BugReports_UserId",
            table: "BugReports",
            column: "UserId");

        migrationBuilder.CreateIndex(
            name: "IX_UserActivities_HourUtc",
            table: "UserActivities",
            column: "HourUtc");

        migrationBuilder.CreateIndex(
            name: "IX_UserActivities_UserId_HourUtc",
            table: "UserActivities",
            columns: new[] { "UserId", "HourUtc" },
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "BugReports");

        migrationBuilder.DropTable(
            name: "DeletionRequests");

        migrationBuilder.DropTable(
            name: "UserActivities");

        migrationBuilder.DropColumn(
            name: "IsSuspended",
            table: "Users");

        migrationBuilder.DropColumn(
            name: "LastActiveAt",
            table: "Users");
    }
}
