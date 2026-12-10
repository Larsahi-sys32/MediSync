# Gemini setup (MediSyncApi)

Copy the folders in here over your MediSyncApi project (same paths), then:

1. Get a key at https://aistudio.google.com/apikey
2. In the folder with MediSyncApi.csproj:
   dotnet user-secrets init
   dotnet user-secrets set "Gemini:ApiKey" "YOUR_KEY"
   (or set the environment variable Gemini__ApiKey)
3. dotnet run --launch-profile http
4. User side: sign in, open dashboard.html, click "Ask Kimuel".
   Admin side: Analytics page, "Generate AI Review".

Model defaults to gemini-3.5-flash-lite (appsettings.json, "Gemini:Model").
No key / quota used up: Kimuel falls back to the built-in rules, and the admin
review falls back to the in-browser summary.

## Sex field (male/female) - database change needed
After copying the files, in the folder with MediSyncApi.csproj run:
   dotnet ef migrations add AddUserSex
   dotnet ef database update
(If "dotnet ef" is not found: dotnet tool install --global dotnet-ef)
