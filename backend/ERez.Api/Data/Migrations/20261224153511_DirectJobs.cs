using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERez.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class DirectJobs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "JobEmails",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<int>(
                name: "DirectContractorId",
                table: "JobRequests",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "DirectDeclined",
                table: "JobRequests",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<bool>(
                name: "IsDirect",
                table: "JobRequests",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_JobRequests_DirectContractorId",
                table: "JobRequests",
                column: "DirectContractorId");

            migrationBuilder.AddForeignKey(
                name: "FK_JobRequests_Users_DirectContractorId",
                table: "JobRequests",
                column: "DirectContractorId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_JobRequests_Users_DirectContractorId",
                table: "JobRequests");

            migrationBuilder.DropIndex(
                name: "IX_JobRequests_DirectContractorId",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "JobEmails",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "DirectContractorId",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "DirectDeclined",
                table: "JobRequests");

            migrationBuilder.DropColumn(
                name: "IsDirect",
                table: "JobRequests");
        }
    }
}
