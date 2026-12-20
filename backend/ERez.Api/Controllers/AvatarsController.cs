using ERez.Api.Dtos;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ERez.Api.Controllers;

/// <summary>
/// Profilne slike. Čitanje ne traži prijavu, kao ni popis majstora, ali je adresa nasumična:
/// doznaje je samo onaj tko korisnika vidi u aplikaciji.
/// </summary>
[AllowUnconfirmedEmail]
[Route("api/avatars")]
public class AvatarsController : ApiControllerBase
{
    private readonly PhotoService _photos;

    public AvatarsController(PhotoService photos) => _photos = photos;

    [HttpGet("{id:guid}")]
    public Task<IActionResult> Get(Guid id) => Run(async () =>
    {
        var data = await _photos.GetAvatarAsync(id);
        Response.Headers.CacheControl = "private, max-age=86400";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(data, "image/jpeg");
    });

    /// <summary>Postavlja profilnu sliku trenutnog korisnika i vraća njegove podatke.</summary>
    [Authorize]
    [HttpPost]
    [RequestSizeLimit(PhotoService.MaxAvatarBytes + 64 * 1024)]
    public Task<IActionResult> Set(IFormFile file) => Run(async () =>
    {
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        return Ok(UserDto.From(await _photos.SetAvatarAsync(CurrentUserId, buffer.ToArray())));
    });

    [Authorize]
    [HttpDelete]
    public Task<IActionResult> Remove() => Run(async () =>
        Ok(UserDto.From(await _photos.RemoveAvatarAsync(CurrentUserId))));
}
