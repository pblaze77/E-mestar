using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERez.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class PasswordReset : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_EmailCodes",
                table: "EmailCodes");

            migrationBuilder.AddColumn<int>(
                name: "Purpose",
                table: "EmailCodes",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddPrimaryKey(
                name: "PK_EmailCodes",
                table: "EmailCodes",
                columns: new[] { "UserId", "Purpose" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_EmailCodes",
                table: "EmailCodes");

            migrationBuilder.DropColumn(
                name: "Purpose",
                table: "EmailCodes");

            migrationBuilder.AddPrimaryKey(
                name: "PK_EmailCodes",
                table: "EmailCodes",
                column: "UserId");
        }
    }
}
