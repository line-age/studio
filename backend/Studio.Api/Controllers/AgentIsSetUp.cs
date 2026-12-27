using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Options;
using Studio.Api.Common;
using Studio.Api.Config;

namespace Studio.Api.Controllers;

public sealed class AgentIsSetUp(IOptions<UpstreamsConfig> upstreams) : IResourceFilter
{
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        if (!upstreams.Value.HasAgent())
            context.Result = new NotFoundObjectResult(new ErrorBody("the Agent is not set up here"));
    }

    public void OnResourceExecuted(ResourceExecutedContext context)
    {
    }
}
