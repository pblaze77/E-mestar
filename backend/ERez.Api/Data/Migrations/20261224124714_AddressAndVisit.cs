using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERez.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddressAndVisit : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "VisitAt",
                table: "Offers",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Address",
                table: "JobRequests",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ProposedVisitAt",
                table: "JobRequests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VisitAt",
                table: "JobRequests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "VisitProposedByClient",
                table: "JobRequests",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "VisitAt",
                table: "Offers");

            migrationBuilder.DropColumn(
                name: "Address",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "ProposedVisitAt",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "VisitAt",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "VisitProposedByClient",
                table: "JobRequests");
        }
    }
}
