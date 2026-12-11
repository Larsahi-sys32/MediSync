using MediSyncApi.Data;
using MediSyncApi.DTOs;
using MediSyncApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace MediSyncApi.Controllers;

// User site: Settings > People I Care For.
// Every endpoint answers with the user's full care state (the same shape as
// "care" in api/Bootstrap) so the page can simply redraw.
[ApiController]
[Route("api/[controller]")]
[Authorize]
public class CareController : ControllerBase
{
    private readonly MediSyncContext _context;

    public CareController(MediSyncContext context)
    {
        _context = context;
    }

    private async Task<User?> GetMeAsync()
    {
        if (!int.TryParse(
                User.FindFirst(ClaimTypes.NameIdentifier)?.Value,
                out var userId))
        {
            return null;
        }

        return await _context.Users.FindAsync(userId);
    }

    private async Task<IActionResult> CareState(User me)
    {
        return Ok(await CareAccess.BuildCareAsync(_context, me));
    }

    // GET: api/Care
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        return await CareState(me);
    }

    // POST: api/Care/requests
    [HttpPost("requests")]
    public async Task<IActionResult> SendRequest(CreateConnectionRequestDto dto)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var email = dto.Email.Trim().ToLowerInvariant();
        var direction = dto.Direction.Trim().ToLowerInvariant();

        if (direction != "caregiver" && direction != "patient")
        {
            return BadRequest(new { message = "Select a connection type." });
        }

        if (email == me.Email)
        {
            return BadRequest(new
            {
                message = "You cannot connect with your own email."
            });
        }

        var duplicate = await _context.CareConnections.AnyAsync(c =>
            c.Status == "Pending" &&
            ((c.RequesterId == me.Id && c.TargetEmail == email) ||
             (c.TargetEmail == me.Email &&
              _context.Users.Any(u => u.Id == c.RequesterId && u.Email == email))));

        if (duplicate)
        {
            return BadRequest(new
            {
                message = "You already sent a request to this email."
            });
        }

        var other = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Email == email);

        if (other != null)
        {
            var connected = await _context.CareConnections.AnyAsync(c =>
                c.Status == "Connected" &&
                ((c.CaregiverId == me.Id && c.PatientId == other.Id) ||
                 (c.CaregiverId == other.Id && c.PatientId == me.Id)));

            if (connected)
            {
                return BadRequest(new
                {
                    message = "You are already connected with this person."
                });
            }
        }

        _context.CareConnections.Add(new CareConnection
        {
            RequesterId = me.Id,
            RequesterRole = direction == "caregiver" ? "Caregiver" : "Patient",
            TargetEmail = email,
            Relation = dto.Relation.Trim(),
            Status = "Pending"
        });

        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // POST: api/Care/requests/5/accept
    [HttpPost("requests/{id:int}/accept")]
    public async Task<IActionResult> Accept(int id)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var request = await _context.CareConnections.FirstOrDefaultAsync(c =>
            c.Id == id &&
            c.Status == "Pending" &&
            c.TargetEmail == me.Email &&
            c.RequesterId != me.Id);

        if (request == null)
        {
            return NotFound(new { message = "Request not found." });
        }

        if (request.RequesterRole == "Caregiver")
        {
            request.CaregiverId = request.RequesterId;
            request.PatientId = me.Id;
        }
        else
        {
            request.CaregiverId = me.Id;
            request.PatientId = request.RequesterId;
        }

        request.Status = "Connected";
        request.RespondedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // POST: api/Care/requests/5/decline
    [HttpPost("requests/{id:int}/decline")]
    public async Task<IActionResult> Decline(int id)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var request = await _context.CareConnections.FirstOrDefaultAsync(c =>
            c.Id == id &&
            c.Status == "Pending" &&
            c.TargetEmail == me.Email &&
            c.RequesterId != me.Id);

        if (request == null)
        {
            return NotFound(new { message = "Request not found." });
        }

        _context.CareConnections.Remove(request);
        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // DELETE: api/Care/requests/5   (cancel a request I sent)
    [HttpDelete("requests/{id:int}")]
    public async Task<IActionResult> Cancel(int id)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var request = await _context.CareConnections.FirstOrDefaultAsync(c =>
            c.Id == id &&
            c.Status == "Pending" &&
            c.RequesterId == me.Id);

        if (request == null)
        {
            return NotFound(new { message = "Request not found." });
        }

        _context.CareConnections.Remove(request);
        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // POST: api/Care/profiles   (someone without a MediSync account)
    [HttpPost("profiles")]
    public async Task<IActionResult> CreateProfile(CreateCareProfileDto dto)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        _context.CareConnections.Add(new CareConnection
        {
            RequesterId = me.Id,
            CaregiverId = me.Id,
            RequesterRole = "Caregiver",
            ProfileName = dto.Name.Trim(),
            Relation = dto.Relation.Trim(),
            Nickname = (dto.Nickname ?? string.Empty).Trim(),
            TargetEmail = (dto.Email ?? string.Empty).Trim().ToLowerInvariant(),
            Status = "NotConnected"
        });

        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // The caregiver's own entry: a connected / disconnected person or a
    // profile they created.
    private Task<CareConnection?> FindMyPersonAsync(int id, int myId)
    {
        return _context.CareConnections.FirstOrDefaultAsync(c =>
            c.Id == id &&
            c.CaregiverId == myId &&
            (c.Status == "Connected" ||
             c.Status == "Disconnected" ||
             c.Status == "NotConnected"));
    }

    // PUT: api/Care/people/5
    [HttpPut("people/{id:int}")]
    public async Task<IActionResult> UpdatePerson(
        int id,
        UpdateCarePersonDto dto)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var person = await FindMyPersonAsync(id, me.Id);

        if (person == null)
        {
            return NotFound(new { message = "Profile not found." });
        }

        person.Relation = dto.Relation.Trim();
        person.Nickname = (dto.Nickname ?? string.Empty).Trim();

        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // POST: api/Care/people/5/disconnect
    [HttpPost("people/{id:int}/disconnect")]
    public async Task<IActionResult> Disconnect(int id)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var person = await FindMyPersonAsync(id, me.Id);

        if (person == null || person.Status != "Connected")
        {
            return NotFound(new { message = "Profile not found." });
        }

        person.Status = "Disconnected";

        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // DELETE: api/Care/people/5   (only archived or created profiles)
    [HttpDelete("people/{id:int}")]
    public async Task<IActionResult> RemovePerson(int id)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var person = await FindMyPersonAsync(id, me.Id);

        if (person == null)
        {
            return NotFound(new { message = "Profile not found." });
        }

        if (person.Status == "Connected")
        {
            return BadRequest(new
            {
                message = "Disconnect this profile before removing it."
            });
        }

        _context.CareConnections.Remove(person);
        await _context.SaveChangesAsync();

        return await CareState(me);
    }

    // PUT: api/Care/caregivers/5/permissions
    // The patient decides what one caregiver may do. null / "inherit" = use
    // the default from Settings > Access Permissions.
    [HttpPut("caregivers/{id:int}/permissions")]
    public async Task<IActionResult> UpdatePermissions(
        int id,
        UpdatePermissionsDto dto)
    {
        var me = await GetMeAsync();

        if (me == null) return Unauthorized();

        var connection = await _context.CareConnections.FirstOrDefaultAsync(c =>
            c.Id == id &&
            c.PatientId == me.Id &&
            c.Status == "Connected");

        if (connection == null)
        {
            return NotFound(new { message = "Connection not found." });
        }

        string? Clean(string? value)
        {
            return string.IsNullOrWhiteSpace(value) || value == "inherit"
                ? null
                : value;
        }

        var medication = Clean(dto.Medication);
        var schedule = Clean(dto.Schedule);
        var reports = Clean(dto.Reports);

        foreach (var level in new[] { medication, schedule, reports })
        {
            if (level != null && !CareAccess.IsLevel(level))
            {
                return BadRequest(new { message = "Unknown access level." });
            }
        }

        connection.MedicationAccess = medication;
        connection.ScheduleAccess = schedule;
        connection.ReportsAccess = reports;
        connection.ExportReports = dto.ExportReports;

        await _context.SaveChangesAsync();

        return await CareState(me);
    }
}
