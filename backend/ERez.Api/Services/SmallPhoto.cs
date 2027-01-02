using SkiaSharp;

namespace ERez.Api.Services;

/// <summary>Mala inačica fotografije za popise i sličice: kraća strana ima najviše 360 px.</summary>
public static class SmallPhoto
{
    public const int Side = 360;

    /// <summary>Umanjeni JPEG, ili null ako se slika ne može pročitati.</summary>
    public static byte[]? Create(byte[] jpeg)
    {
        using var data = SKData.CreateCopy(jpeg);
        using var codec = SKCodec.Create(data);
        if (codec is null) return null;

        var scale = Math.Min(1f, (float)Side / Math.Min(codec.Info.Width, codec.Info.Height));
        // JPEG se može odmah pročitati umanjen, pa velika slika ne zauzima memoriju u punoj veličini.
        var read = codec.GetScaledDimensions(Math.Min(1f, scale * 2));
        using var srgb = SKColorSpace.CreateSrgb();
        using var bitmap = new SKBitmap(new SKImageInfo(read.Width, read.Height, SKColorType.Rgba8888, SKAlphaType.Opaque, srgb));
        if (codec.GetPixels(bitmap.Info, bitmap.GetPixels()) != SKCodecResult.Success) return null;

        var size = new SKSizeI(Math.Max(1, (int)Math.Round(codec.Info.Width * scale)), Math.Max(1, (int)Math.Round(codec.Info.Height * scale)));
        using var small = bitmap.Resize(size, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));
        if (small is null) return null;
        using var image = SKImage.FromBitmap(small);
        using var encoded = image.Encode(SKEncodedImageFormat.Jpeg, 80);
        // Već mala slika ponovnim zapisom zna narasti.
        return encoded is null ? null : encoded.Size < jpeg.Length ? encoded.ToArray() : jpeg;
    }
}
