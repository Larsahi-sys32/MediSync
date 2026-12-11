using System;
using MediSyncApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediSyncApi.Migrations;

/// <inheritdoc />
[DbContext(typeof(MediSyncContext))]
[Migration("20261210000000_AddUserSideIntegration")]
public partial class _20261210000000_AddUserSideIntegration : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>(
            name: "NotificationEnabled",
            table: "Medications",
            type: "INTEGER",
            nullable: false,
            defaultValue: true);

        migrationBuilder.AddColumn<string>(
            name: "RecordedBy",
            table: "MedicationHistories",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.CreateTable(
            name: "UserSettings",
            columns: table => new
            {
                UserId = table.Column<int>(type: "INTEGER", nullable: false),
                GraceMinutes = table.Column<int>(type: "INTEGER", nullable: false),
                MedicationReminders = table.Column<bool>(type: "INTEGER", nullable: false),
                MissedDoseAlerts = table.Column<bool>(type: "INTEGER", nullable: false),
                RefillReminders = table.Column<bool>(type: "INTEGER", nullable: false),
                ConnectionRequests = table.Column<bool>(type: "INTEGER", nullable: false),
                DefaultMedicationAccess = table.Column<string>(type: "TEXT", nullable: false),
                DefaultScheduleAccess = table.Column<string>(type: "TEXT", nullable: false),
                DefaultReportsAccess = table.Column<string>(type: "TEXT", nullable: false),
                DefaultExportReports = table.Column<bool>(type: "INTEGER", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_UserSettings", x => x.UserId);
            });

        migrationBuilder.CreateTable(
            name: "CareConnections",
            columns: table => new
            {
                Id = table.Column<int>(type: "INTEGER", nullable: false)
                    .Annotation("Sqlite:Autoincrement", true),
                RequesterId = table.Column<int>(type: "INTEGER", nullable: false),
                RequesterRole = table.Column<string>(type: "TEXT", nullable: false),
                TargetEmail = table.Column<string>(type: "TEXT", nullable: false),
                ProfileName = table.Column<string>(type: "TEXT", nullable: false),
                Relation = table.Column<string>(type: "TEXT", nullable: false),
                Nickname = table.Column<string>(type: "TEXT", nullable: false),
                Status = table.Column<string>(type: "TEXT", nullable: false),
                CaregiverId = table.Column<int>(type: "INTEGER", nullable: true),
                PatientId = table.Column<int>(type: "INTEGER", nullable: true),
                MedicationAccess = table.Column<string>(type: "TEXT", nullable: true),
                ScheduleAccess = table.Column<string>(type: "TEXT", nullable: true),
                ReportsAccess = table.Column<string>(type: "TEXT", nullable: true),
                ExportReports = table.Column<bool>(type: "INTEGER", nullable: true),
                CreatedAt = table.Column<DateTime>(type: "TEXT", nullable: false),
                RespondedAt = table.Column<DateTime>(type: "TEXT", nullable: true)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_CareConnections", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_CareConnections_RequesterId",
            table: "CareConnections",
            column: "RequesterId");

        migrationBuilder.CreateIndex(
            name: "IX_CareConnections_TargetEmail",
            table: "CareConnections",
            column: "TargetEmail");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "CareConnections");

        migrationBuilder.DropTable(name: "UserSettings");

        migrationBuilder.DropColumn(
            name: "RecordedBy",
            table: "MedicationHistories");

        migrationBuilder.DropColumn(
            name: "NotificationEnabled",
            table: "Medications");
    }
}
