using ERez.Api.Dtos;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>Straničenje popisa: popisi se vraćaju u dijelovima, najviše MaxSize zapisa odjednom.</summary>
public static class Paging
{
    public const int DefaultSize = 20;
    public const int MaxSize = 50;

    public static int Size(int take) => Math.Clamp(take, 1, MaxSize);

    /// <summary>Dohvaća jedan zapis više od traženog, da se zna ima li ih još bez zasebnog brojanja.</summary>
    public static async Task<PageDto<T>> ToPageAsync<T>(this IQueryable<T> query, int take)
    {
        var size = Size(take);
        var items = await query.Take(size + 1).ToListAsync();
        return new PageDto<T>(items.Take(size).ToList(), items.Count > size);
    }
}
