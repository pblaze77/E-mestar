using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ERez.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class SmallPhotos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte[]>(
                name: "Small",
                table: "MessagePhotos",
                type: "bytea",
                nullable: true);

            migrationBuilder.AddColumn<byte[]>(
                name: "Small",
                table: "JobPhotos",
                type: "bytea",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Small",
                table: "MessagePhotos");

            migrationBuilder.DropColumn(
                name: "Small",
                table: "JobPhotos");
        }
    }
}
