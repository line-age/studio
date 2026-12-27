using Npgsql;
using Testcontainers.PostgreSql;

namespace Studio.Tests.Harness;

public static class TestDatabase
{
    static readonly Lazy<Task<PostgreSqlContainer>> Server = new(Start);

    static async Task<PostgreSqlContainer> Start()
    {
        var server = new PostgreSqlBuilder("postgres:16-alpine").WithCommand("-c", "max_connections=500").Build();
        await server.StartAsync();
        return server;
    }

    public static async Task<string> New()
    {
        var server = (await Server.Value).GetConnectionString();
        var name = $"studio_{Guid.NewGuid():n}";
        await Run(server, $"create database {name}");
        return new NpgsqlConnectionStringBuilder(server) { Database = name, MaxPoolSize = 10 }.ConnectionString;
    }

    public static async Task Run(string database, string sql)
    {
        await using var connection = new NpgsqlConnection(database);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }

    public static async Task<T?> Ask<T>(string database, string sql)
    {
        await using var connection = new NpgsqlConnection(database);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        return await command.ExecuteScalarAsync() is T found ? found : default;
    }

    [After(Assembly)]
    public static async Task Stop()
    {
        if (Server.IsValueCreated) await (await Server.Value).DisposeAsync();
    }
}
