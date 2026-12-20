using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using ERez.Api.Models;
using Microsoft.IdentityModel.Tokens;

namespace ERez.Api.Services;

public interface ITokenService
{
    /// <summary>Kratkotrajni pristupni JWT s ulogom korisnika.</summary>
    (string Token, DateTime ExpiresAt) CreateToken(User user);
}

public class TokenService : ITokenService
{
    private readonly IConfiguration _config;
    private readonly TimeProvider _time;

    public TokenService(IConfiguration config, TimeProvider time)
    {
        _config = config;
        _time = time;
    }

    public (string Token, DateTime ExpiresAt) CreateToken(User user)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_config["Jwt:Key"]!));
        var claims = new List<Claim>
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, $"{user.FirstName} {user.LastName}"),
            new Claim(ClaimTypes.Role, user.Role.ToString())
        };
        if (user.EmailConfirmed) claims.Add(new Claim(ConfirmedEmailFilter.Claim, "true"));
        var now = _time.GetUtcNow().UtcDateTime;
        var expires = now.AddMinutes(_config.GetValue("Jwt:AccessTokenMinutes", 15));
        var token = new JwtSecurityToken(
            issuer: _config["Jwt:Issuer"],
            audience: _config["Jwt:Audience"],
            claims: claims,
            notBefore: now,
            expires: expires,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }
}
