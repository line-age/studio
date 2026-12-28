using Studio.Api.Auth;
using Studio.Api.Extensions;

var builder = WebApplication.CreateBuilder(args);

builder.RegisterConfigs();
builder.Services.RegisterAuth();
builder.Services.RegisterAppServices();
builder.Services.RegisterProxy();
builder.Services.RegisterDatabase();
builder.Services.AddControllers();
builder.Services.AddHealthChecks();

var app = builder.Build();

await app.ValidateSettings();
await app.PrepareDatabase();

app.UsePublicAddress();
app.UseHttpLogging();
app.UseWhen(FromStudioCheck.Guards, branch => branch.UseMiddleware<FromStudioCheck>());
app.UseAuthentication();
app.UseAuthorization();

app.MapHealthChecks("/healthz").AllowAnonymous();
app.MapControllers().RequireAuthorization();
app.MapStudioProxy();

await app.RunAsync();
