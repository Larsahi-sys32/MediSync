# SINNA (Gemini) + admin AI review: setup

1. Get a key at https://aistudio.google.com/apikey
2. In the folder with MediSyncApi.csproj:
       dotnet user-secrets set "Gemini:ApiKey" "YOUR_KEY"
   (or set the environment variable Gemini__ApiKey)
3. Add the new Users.Sex column:
       dotnet ef database update
   (migration 20261211010000_AddUserSex is included. If "dotnet ef" is not
   found: dotnet tool install --global dotnet-ef)
4. dotnet run --launch-profile http

User side: sign in, then click "Ask SINNA" in the topbar (next to the profile
switcher). Admin side: Analytics page > "Generate AI Review".

Model defaults to gemini-3.5-flash-lite (appsettings.json, "Gemini:Model").
No key / quota used up: SINNA falls back to the built-in rules (sinna-rules.js)
and the admin review falls back to the in-browser summary.

Users who finished account setup before this update have no sex on file. They
can set it in Settings > Personal Information.
