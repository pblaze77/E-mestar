using System.Buffers.Binary;

namespace ERez.Api.Services;

/// <summary>
/// Provjerava je li sadržaj stvarno JPEG i uklanja metapodatke (EXIF, XMP, komentare). Fotografije s
/// mobitela u EXIF-u često nose GPS koordinate, a majstori ne smiju doznati točnu adresu klijenta
/// prije dogovora. Slika se ne dekodira: prepisuju se samo segmenti potrebni za prikaz.
/// </summary>
public static class JpegSanitizer
{
    public const int MaxDimension = 4096;

    /// <summary>Očišćena slika ili null ako sadržaj nije ispravan JPEG dopuštenih dimenzija.</summary>
    public static byte[]? Clean(byte[] data)
    {
        if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8) return null;

        using var output = new MemoryStream(data.Length);
        output.Write(data, 0, 2);
        var pos = 2;
        bool hasFrame = false, hasScan = false;

        while (true)
        {
            // oznaka segmenta: jedan ili više bajtova FF pa vrsta
            if (pos >= data.Length || data[pos] != 0xFF) return null;
            while (pos < data.Length && data[pos] == 0xFF) pos++;
            if (pos >= data.Length) return null;
            var marker = data[pos++];

            if (marker == 0xD9) // kraj slike; sve iza toga (npr. ugrađeni video) se odbacuje
            {
                if (!hasFrame || !hasScan) return null;
                output.Write(new byte[] { 0xFF, 0xD9 });
                return output.ToArray();
            }
            if (marker is 0x00 or 0x01 or (>= 0xD0 and <= 0xD8)) return null;

            if (pos + 2 > data.Length) return null;
            var length = BinaryPrimitives.ReadUInt16BigEndian(data.AsSpan(pos, 2));
            if (length < 2 || pos + length > data.Length) return null;
            var payload = data.AsSpan(pos + 2, length - 2);

            if (IsFrameHeader(marker))
            {
                if (payload.Length < 5) return null;
                var height = BinaryPrimitives.ReadUInt16BigEndian(payload.Slice(1, 2));
                var width = BinaryPrimitives.ReadUInt16BigEndian(payload.Slice(3, 2));
                if (width == 0 || height == 0 || width > MaxDimension || height > MaxDimension) return null;
                hasFrame = true;
            }

            if (Keep(marker, payload))
            {
                output.Write(new byte[] { 0xFF, marker });
                output.Write(data, pos, length);
            }
            pos += length;

            if (marker != 0xDA) continue;

            // Podaci slike traju do sljedeće stvarne oznake (FF00 i oznake RST dio su podataka).
            hasScan = true;
            var start = pos;
            while (pos + 1 < data.Length &&
                   !(data[pos] == 0xFF && data[pos + 1] != 0x00 && data[pos + 1] != 0xFF && data[pos + 1] is not (>= 0xD0 and <= 0xD7)))
                pos++;
            if (pos + 1 >= data.Length) return null;
            output.Write(data, start, pos - start);
        }
    }

    /// <summary>SOF segmenti sadrže dimenzije; C4, C8 i CC u istom rasponu imaju drugo značenje.</summary>
    private static bool IsFrameHeader(byte marker) =>
        marker is >= 0xC0 and <= 0xCF and not (0xC4 or 0xC8 or 0xCC);

    private static bool Keep(byte marker, ReadOnlySpan<byte> payload) => marker switch
    {
        0xE0 => payload.StartsWith("JFIF\0"u8),
        0xE2 => payload.StartsWith("ICC_PROFILE\0"u8), // profil boja
        0xEE => payload.StartsWith("Adobe"u8),         // način zapisa boja
        >= 0xE1 and <= 0xEF => false,                  // EXIF, XMP i ostali metapodaci
        0xFE => false,                                 // komentar
        _ => true
    };
}
