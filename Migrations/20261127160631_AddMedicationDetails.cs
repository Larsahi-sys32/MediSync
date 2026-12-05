using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace MediSyncApi.Migrations;

/// <inheritdoc />
public partial class _20261127160631_AddMedicationDetails : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "DoseAmount",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<DateTime>(
            name: "EndDate",
            table: "Medications",
            type: "TEXT",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "Form",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "Frequency",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "PrescribingDoctor",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<int>(
            name: "QuantityAvailable",
            table: "Medications",
            type: "INTEGER",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "ReminderTimes",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<string>(
            name: "ScheduleType",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<DateTime>(
            name: "StartDate",
            table: "Medications",
            type: "TEXT",
            nullable: true);

        migrationBuilder.AddColumn<string>(
            name: "Strength",
            table: "Medications",
            type: "TEXT",
            nullable: false,
            defaultValue: "");

        migrationBuilder.AddColumn<int>(
            name: "TakeEvery",
            table: "Medications",
            type: "INTEGER",
            nullable: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "DoseAmount",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "EndDate",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "Form",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "Frequency",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "PrescribingDoctor",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "QuantityAvailable",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "ReminderTimes",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "ScheduleType",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "StartDate",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "Strength",
            table: "Medications");

        migrationBuilder.DropColumn(
            name: "TakeEvery",
            table: "Medications");
    }
}
