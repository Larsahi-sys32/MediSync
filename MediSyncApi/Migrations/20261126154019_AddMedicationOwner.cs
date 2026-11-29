using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediSyncApi.Migrations;

/// <inheritdoc />
public partial class _20261126154019_AddMedicationOwner : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<int>(
            name: "UserId",
            table: "Medications",
            type: "INTEGER",
            nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Medications_UserId",
            table: "Medications",
            column: "UserId");

        migrationBuilder.AddForeignKey(
            name: "FK_Medications_Users_UserId",
            table: "Medications",
            column: "UserId",
            principalTable: "Users",
            principalColumn: "Id");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropForeignKey(
            name: "FK_Medications_Users_UserId",
            table: "Medications");

        migrationBuilder.DropIndex(
            name: "IX_Medications_UserId",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "UserId",
            table: "Medications");
    }
}
