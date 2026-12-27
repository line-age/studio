using Microsoft.Extensions.Options;
using Microsoft.Extensions.Primitives;
using Studio.Api.Config;
using Yarp.ReverseProxy.Configuration;
using Yarp.ReverseProxy.Forwarder;

namespace Studio.Api.Proxy;

public sealed class StudioProxyConfig(IOptions<UpstreamsConfig> upstreams) : IProxyConfigProvider
{
    public const string NameKey = "name";
    public const string PrefixKey = "prefix";
    public const string TokenKey = "token";

    sealed class Config(IReadOnlyList<RouteConfig> routes, IReadOnlyList<ClusterConfig> clusters) : IProxyConfig
    {
        public IReadOnlyList<RouteConfig> Routes => routes;
        public IReadOnlyList<ClusterConfig> Clusters => clusters;
        public IChangeToken ChangeToken { get; } = new CancellationChangeToken(CancellationToken.None);
    }

    public IProxyConfig GetConfig()
    {
        var config = upstreams.Value;
        List<RouteConfig> routes =
        [
            Route("store", "/store", "store", withToken: true),
            new()
            {
                RouteId = "pages",
                ClusterId = "frontend",
                Match = new RouteMatch { Path = "/{**rest}" },
                Order = 1000,
                AuthorizationPolicy = "anonymous",
                Metadata = new Dictionary<string, string> { [NameKey] = "Studio" },
            },
        ];
        List<ClusterConfig> clusters = [Cluster("store", config.Store), Cluster("frontend", config.Frontend)];

        if (config.Agent is { } agent)
        {
            routes.Add(Route("agent", "/agent", "the Agent", withToken: false));
            clusters.Add(Cluster("agent", agent) with
            {
                HttpRequest = new ForwarderRequestConfig { ActivityTimeout = TimeSpan.FromMinutes(10) },
            });
        }

        if (config.Scans is { } scans)
        {
            var route = Route("scans", "/scans", "the map scans' server", withToken: false);
            // The scans are only ever read.
            routes.Add(route with { Match = route.Match with { Methods = ["GET", "HEAD"] } });
            clusters.Add(Cluster("scans", scans));
        }

        return new Config(routes, clusters);
    }

    static RouteConfig Route(string id, string prefix, string name, bool withToken) => new()
    {
        RouteId = id,
        ClusterId = id,
        Match = new RouteMatch { Path = prefix + "/{**rest}" },
        AuthorizationPolicy = "default",
        Metadata = new Dictionary<string, string>
        {
            [NameKey] = name,
            [PrefixKey] = prefix,
            [TokenKey] = withToken ? "yes" : "no",
        },
    };

    static ClusterConfig Cluster(string id, string address) => new()
    {
        ClusterId = id,
        Destinations = new Dictionary<string, DestinationConfig> { [id] = new() { Address = address } },
    };
}
