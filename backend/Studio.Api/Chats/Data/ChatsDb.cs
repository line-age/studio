using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Studio.Api.Chats.Data;

public sealed class ChatsDb(DbContextOptions<ChatsDb> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Chat> Chats => Set<Chat>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<User>(Describe);
        model.Entity<Chat>(Describe);
    }

    static void Describe(EntityTypeBuilder<User> user)
    {
        user.ToTable("users");
        user.Property(u => u.Id).UseIdentityAlwaysColumn();
        user.HasIndex(u => u.GithubId).IsUnique();
    }

    static void Describe(EntityTypeBuilder<Chat> chat)
    {
        chat.ToTable("chats", table => table.HasCheckConstraint("ck_chats_title",
            $"title is null or (btrim(title) <> '' and char_length(title) <= {Chat.LongestTitle})"));
        chat.Property(c => c.Id).UseIdentityAlwaysColumn();
        chat.HasIndex(c => c.ThreadId).IsUnique();
        chat.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        chat.HasIndex(c => new { c.UserId, c.LastOpenedAt }).IsDescending(false, true);
    }
}
