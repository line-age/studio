using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Studio.Api.Chats.Data;

public sealed class ChatsDbFactory : IDesignTimeDbContextFactory<ChatsDb>
{
    public ChatsDb CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<ChatsDb>().UseNpgsql().UseSnakeCaseNamingConvention().Options);
}
