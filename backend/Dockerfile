FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props Studio.slnx ./
COPY Studio.Api/Studio.Api.csproj Studio.Api/
RUN dotnet restore Studio.Api/Studio.Api.csproj
COPY Studio.Api/ Studio.Api/
RUN dotnet publish Studio.Api/Studio.Api.csproj -c Release -o /app --no-restore
RUN mkdir /keys

FROM mcr.microsoft.com/dotnet/aspnet:11.0-resolute-chiseled
WORKDIR /app
COPY --from=build /app .
COPY --from=build --chown=$APP_UID:$APP_UID /keys /keys
USER $APP_UID
ENV ASPNETCORE_HTTP_PORTS=8080 \
    DataProtection__Path=/keys
EXPOSE 8080
ENTRYPOINT ["dotnet", "Studio.Api.dll"]
