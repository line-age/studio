using Microsoft.Extensions.Options;
using Studio.Api.Config;

namespace Studio.Api.Chats;

public sealed class AnswerFollower(IServiceScopeFactory scopes, IOptions<UpstreamsConfig> upstreams, TimeProvider time,
    ILogger<AnswerFollower> log) : BackgroundService
{
    public static readonly TimeSpan Every = TimeSpan.FromSeconds(2);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!upstreams.Value.HasAgent()) return;

        using var timer = new PeriodicTimer(Every, time);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                await scope.ServiceProvider.GetRequiredService<AnswerSaver>().SaveFinished(stoppingToken);
            }
            catch (Exception failure) when (failure is not OperationCanceledException)
            {
                log.LogError(failure, "finished answers could not be saved; trying again");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
