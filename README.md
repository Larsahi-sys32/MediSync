<<<<<<< HEAD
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
   dotnet run --launch-profile https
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

## User site integration

`wwwroot/front-end/js/store.js` is the only data layer of the user site. It
loads `GET api/Bootstrap` once per page (user, settings, care connections,
medications and recorded doses of every profile the user may open) and sends
every change to the API. Nothing is stored in localStorage except notification
panel state.

After pulling these changes run `dotnet ef database update`
(migration `AddUserSideIntegration`).

| Endpoint | Used for |
| --- | --- |
| `GET api/Bootstrap` | everything a page needs, in one request |
| `POST api/Auth/login`, `register` | now accept `rememberMe` |
| `POST api/Auth/verify-password`, `PUT api/Auth/password` | Account Management |
| `POST api/Auth/profile-picture` | upload or colour avatar (`preset`) |
| `POST/PUT/DELETE api/Medicines[?profileId=]` | medications (and caregivers, per permission) |
| `PUT api/Medicines/{id}/notifications` | Calendar reminder switch |
| `PUT api/MedicationHistories/dose[?profileId=]` | Taken / Late / Missed |
| `PUT api/Settings` | grace period, notification switches, default access |
| `api/Care/...` | requests, profiles, permissions per caregiver |

`profileId` is omitted for the signed-in user, or the id of a person they care
for; the server checks that person's permissions (`Data/CareAccess.cs`).

### Account requests and bug reports

- `POST api/DeletionRequests` takes `type`: `Deletion` (default) or `Deactivation`.
  In Admin > User Management, approving a **Deletion** permanently removes the
  account; approving a **Deactivation** suspends it (reactivate it later from
  Registered Users). The Account Deletion Reasons chart counts deletions only.
- `POST api/BugReports` accepts the `image-upload` field several times (up to
  10 images, 5 MB each). `GET api/Admin/bug-reports` returns `screenshotPaths`
  (a list); the admin page shows every screenshot of a ticket.
=======
# MediSync
Application Development&amp; Event Driven Project.
>>>>>>> bd3a4bcd49b09307a2e3c543a50748c4dbcbf28e
