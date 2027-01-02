using System.ComponentModel.DataAnnotations;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERez.Api.Controllers;

/// <summary>
/// Slike s javnog profila majstora: njegovi radovi i slike koje su klijenti dodali uz recenzije.
/// Čitanje ne traži prijavu, kao ni sam profil.
/// </summary>
[Route("api")]
public class PublicPhotosController : ApiControllerBase
{
    private readonly PhotoService _photos;

    public PublicPhotosController(PhotoService photos) => _photos = photos;

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("contractors/me/works")]
    [RequestSizeLimit(PhotoService.MaxBytes + 64 * 1024)]
    public Task<IActionResult> AddWork(IFormFile file, [FromForm, MaxLength(WorkPhoto.CaptionMaxLength)] string? caption) => Run(async () =>
    {
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        var work = await _photos.AddWorkAsync(CurrentUserId, buffer.ToArray(), caption);
        return StatusCode(201, new WorkPhotoDto(work.Id, work.Caption));
    });

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPut("contractors/me/works/{id:int}")]
    public Task<IActionResult> ChangeCaption(int id, WorkCaptionRequest req) => Run(async () =>
    {
        await _photos.ChangeCaptionAsync(CurrentUserId, id, req.Caption);
        return NoContent();
    });

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpDelete("contractors/me/works/{id:int}")]
    public Task<IActionResult> DeleteWork(int id) => Run(async () =>
    {
        await _photos.DeleteWorkAsync(CurrentUserId, id);
        return NoContent();
    });

    [HttpGet("works/{id:int}")]
    public Task<IActionResult> Work(int id) => Run(async () => Image(await _photos.GetWorkAsync(id)));

    [HttpGet("works/{id:int}/small")]
    public Task<IActionResult> SmallWork(int id) => Run(async () => Image(await _photos.GetWorkAsync(id, small: true)));

    [HttpGet("reviews/photos/{id:int}")]
    public Task<IActionResult> ReviewPhoto(int id) => Run(async () => Image(await _photos.GetFromReviewAsync(IsAdmin, id)));

    [HttpGet("reviews/photos/{id:int}/small")]
    public Task<IActionResult> SmallReviewPhoto(int id) => Run(async () => Image(await _photos.GetFromReviewAsync(IsAdmin, id, small: true)));

    private bool IsAdmin => User.IsInRole(nameof(UserRole.Admin));

    /// <summary>Slika se ne pamti, da obrisana ili skrivena odmah prestane biti dostupna.</summary>
    private FileContentResult Image(byte[] data)
    {
        Response.Headers.CacheControl = "private, no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(data, "image/jpeg");
    }
}
