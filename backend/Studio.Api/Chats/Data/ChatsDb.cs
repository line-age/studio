using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Studio.Api.Chats.Data;

public sealed class ChatsDb(DbContextOptions<ChatsDb> options) : DbContext(options)
{
    public DbSet<Person> People => Set<Person>();
    public DbSet<Chat> Chats => Set<Chat>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Person>(Describe);
        model.Entity<Chat>(Describe);
    }

    static void Describe(EntityTypeBuilder<Person> person)
    {
        person.ToTable("person");
        person.HasIndex(p => p.GithubId).IsUnique();
    }

    static void Describe(EntityTypeBuilder<Chat> chat)
    {
        chat.ToTable("chat", table => table.HasCheckConstraint("ck_chat_title",
            $"title is null or (btrim(title) <> '' and char_length(title) <= {Chat.LongestTitle})"));
        chat.Property(c => c.Id).ValueGeneratedNever();
        chat.HasOne(c => c.Person).WithMany().HasForeignKey(c => c.PersonId).OnDelete(DeleteBehavior.Cascade);
        chat.HasIndex(c => new { c.PersonId, c.OpenedAt }).IsDescending(false, true);
    }
}
