using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Studio.Api.Chats.Data;

public sealed class ChatsDb(DbContextOptions<ChatsDb> options) : DbContext(options)
{
    public DbSet<Person> People => Set<Person>();
    public DbSet<Chat> Chats => Set<Chat>();
    public DbSet<Turn> Turns => Set<Turn>();
    public DbSet<Answer> Answers => Set<Answer>();
    public DbSet<AgentState> AgentStates => Set<AgentState>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Person>(Describe);
        model.Entity<Chat>(Describe);
        model.Entity<Turn>(Describe);
        model.Entity<TurnItem>(Describe);
        model.Entity<TurnTag>(Describe);
        model.Entity<TagItem>(Describe);
        model.Entity<Press>(Describe);
        model.Entity<Answer>(Describe);
        model.Entity<AgentState>(Describe);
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

    static void Describe(EntityTypeBuilder<Turn> turn)
    {
        turn.ToTable("turn", table => table.HasCheckConstraint("ck_turn_position", "position >= 0"));
        turn.Property(t => t.Id).ValueGeneratedNever();
        turn.Property(t => t.Screen).HasColumnType("json");
        turn.HasOne(t => t.Chat).WithMany(c => c.Turns).HasForeignKey(t => t.ChatId).OnDelete(DeleteBehavior.Cascade);
        turn.HasIndex(t => new { t.ChatId, t.Position }).IsUnique();
    }

    static void Describe(EntityTypeBuilder<TurnItem> item)
    {
        item.ToTable("turn_item", table =>
        {
            table.HasCheckConstraint("ck_turn_item_position", "position >= 0");
            table.HasCheckConstraint("ck_turn_item_kind", OneOf("kind", TurnItem.Kinds));
        });
        item.HasKey(i => new { i.TurnId, i.Position });
        item.HasOne<Turn>().WithMany(t => t.Items).HasForeignKey(i => i.TurnId).OnDelete(DeleteBehavior.Cascade);
    }

    static void Describe(EntityTypeBuilder<TurnTag> tag)
    {
        tag.ToTable("turn_tag", table =>
        {
            table.HasCheckConstraint("ck_turn_tag_position", "position >= 0");
            table.HasCheckConstraint("ck_turn_tag_kind", OneOf("kind", TurnTag.Kinds));
            table.HasCheckConstraint("ck_turn_tag_place", "starts_at >= 0 and ends_at > starts_at");
        });
        tag.HasKey(t => new { t.TurnId, t.Position });
        tag.HasOne<Turn>().WithMany(t => t.Tags).HasForeignKey(t => t.TurnId).OnDelete(DeleteBehavior.Cascade);
    }

    static void Describe(EntityTypeBuilder<TagItem> named)
    {
        named.ToTable("turn_tag_item");
        named.HasKey(n => new { n.TurnId, n.TagPosition, n.ItemPosition });
        named.HasOne<TurnTag>().WithMany(t => t.Names).HasForeignKey(n => new { n.TurnId, n.TagPosition })
            .OnDelete(DeleteBehavior.Cascade);
        named.HasOne<TurnItem>().WithMany().HasForeignKey(n => new { n.TurnId, n.ItemPosition })
            .OnDelete(DeleteBehavior.Cascade);
    }

    static void Describe(EntityTypeBuilder<Press> press)
    {
        press.ToTable("press", table =>
        {
            table.HasCheckConstraint("ck_press_action", OneOf("action", Press.Actions));
            table.HasCheckConstraint("ck_press_outcome", $"outcome is null or {OneOf("outcome", Press.Outcomes)}");
        });
        press.HasKey(p => p.TurnId);
        press.HasOne<Turn>().WithOne(t => t.Press).HasForeignKey<Press>(p => p.TurnId).OnDelete(DeleteBehavior.Cascade);
    }

    static void Describe(EntityTypeBuilder<Answer> answer)
    {
        answer.ToTable("answer", table =>
        {
            table.HasCheckConstraint("ck_answer_state", OneOf("state", [.. Enum.GetValues<AnswerState>().Select(Name)]));
            table.HasCheckConstraint("ck_answer_done_has_reply", "state <> 'done' or reply is not null");
            table.HasCheckConstraint("ck_answer_finished_unless_running", "(state = 'running') = (finished_at is null)");
        });
        answer.HasKey(a => a.TurnId);
        answer.Property(a => a.State).HasColumnType("text")
            .HasConversion(state => Name(state), name => Enum.Parse<AnswerState>(name, true));
        answer.Property(a => a.Reply).HasColumnType("json");
        answer.HasOne(a => a.Turn).WithOne(t => t.Answer).HasForeignKey<Answer>(a => a.TurnId)
            .OnDelete(DeleteBehavior.Cascade);
        answer.HasIndex(a => a.State).HasFilter("state = 'running'").HasDatabaseName("ix_answer_running");
    }

    static void Describe(EntityTypeBuilder<AgentState> state)
    {
        state.ToTable("agent_state");
        state.HasKey(s => s.ChatId);
        state.Property(s => s.Cite).HasColumnType("json");
        state.HasOne<Chat>().WithOne(c => c.AgentState).HasForeignKey<AgentState>(s => s.ChatId)
            .OnDelete(DeleteBehavior.Cascade);
    }

    static string Name(AnswerState state) => state.ToString().ToLowerInvariant();

    static string OneOf(string column, string[] values) =>
        $"{column} in ({string.Join(", ", values.Select(value => $"'{value}'"))})";
}
