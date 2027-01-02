using System.Security.Claims;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERez.Api.Controllers;

/// <summary>Fotografije kvara. Prima se i vraća samo JPEG, bez EXIF metapodataka.</summary>
[Authorize]
[Route("api")]
public class PhotosController : ApiControllerBase
{
    private readonly PhotoService _photos;

    public PhotosController(PhotoService photos) => _photos = photos;

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("jobs/{jobId:int}/photos")]
    [RequestSizeLimit(PhotoService.MaxBytes + 64 * 1024)]
    public Task<IActionResult> Add(int jobId, IFormFile file) => Run(async () =>
    {
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        var photo = await _photos.AddAsync(CurrentUserId, jobId, buffer.ToArray());
        return StatusCode(201, new PhotoDto(photo.Id));
    });

    [HttpGet("photos/{id:int}")]
    public Task<IActionResult> Get(int id) => Read(id, small: false);

    /// <summary>Umanjena fotografija za popise i sličice.</summary>
    [HttpGet("photos/{id:int}/small")]
    public Task<IActionResult> GetSmall(int id) => Read(id, small: true);

    private Task<IActionResult> Read(int id, bool small) => Run(async () =>
    {
        var role = Enum.Parse<UserRole>(User.FindFirstValue(ClaimTypes.Role)!);
        var data = await _photos.GetAsync(CurrentUserId, role, id, small);
        Response.Headers.CacheControl = "private, no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(data, "image/jpeg");
    });

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpDelete("photos/{id:int}")]
    public Task<IActionResult> Delete(int id) => Run(async () =>
    {
        await _photos.DeleteAsync(CurrentUserId, id);
        return NoContent();
    });
}
