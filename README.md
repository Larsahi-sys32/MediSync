# MediSync API

ASP.NET Core web app (.NET 11, SQLite, cookie login) that serves the MediSync
user site and the admin site.

## Requirements

- [.NET 11 SDK](https://dotnet.microsoft.com/download) (check with `dotnet --version`, it should start with `11.`)
- [Visual Studio Code](https://code.visualstudio.com/)
- VS Code extension: **C# Dev Kit** (installs the C# extension too)
- Git
- EF Core command-line tool (one time):

  ```
  dotnet tool install --global dotnet-ef
  ```

## Run it

1. Clone the repo and open the folder that contains `MediSyncApi.csproj` in VS Code.
2. Open a terminal in that folder and restore packages:

   ```
   dotnet restore
   ```

3. Create the database (needed when `medisync.db` is not in the repo):

   ```
   dotnet ef database update
   ```

4. Start the app:

   ```
   dotnet run --launch-profile http
   ```

5. Open in your browser:

   - User site: http://localhost:5136/front-end/html/index.html
   - Admin site: http://localhost:5136/front-end/admin/html/admin.html

## Admin login (development)

The first admin account is created on startup from `appsettings.Development.json`.
Use the User ID and Password written there. Log in on the **admin** page, not the user page.

## Troubleshooting

- `dotnet` is not recognized: install the .NET 11 SDK, then reopen VS Code.
- `dotnet ef` is not recognized: run the `dotnet tool install` command above, then reopen the terminal.
- "Unable to open the database file": make sure you ran the command from the folder with `MediSyncApi.csproj`.
- Port already in use: close the other running copy of the app.
- Login page loops back: clear the `MediSync.Auth` cookie or use a private window.
