using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERez.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class OfferChanges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "AcceptedAt",
                table: "Offers",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ChangedAt",
                table: "Offers",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AcceptedAt",
                table: "Offers");

            migrationBuilder.DropColumn(
                name: "ChangedAt",
                table: "Offers");
        }
    }
}
