using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace MediSyncApi.Services;

// One conversation turn. Role is "user" or "model" (Gemini's word for the assistant).
public record GeminiTurn(string Role, string Text);

public class GeminiException : Exception
{
    public GeminiException(string message, Exception? inner = null)
        : base(message, inner) { }
}

// Thin wrapper around the Gemini REST API (generateContent).
// The API key is read from configuration (Gemini:ApiKey) and is only ever
// sent from the server, never to the browser.
public class GeminiService
{
    private readonly HttpClient _http;
    private readonly ILogger<GeminiService> _logger;
    private readonly string? _apiKey;

    public string Model { get; }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    public GeminiService(
        HttpClient http,
        IConfiguration config,
        ILogger<GeminiService> logger)
    {
        _http = http;
        _logger = logger;
        _apiKey = config["Gemini:ApiKey"];

        var model = config["Gemini:Model"];
        Model = string.IsNullOrWhiteSpace(model) ? "gemini-3.5-flash-lite" : model.Trim();
    }

    public async Task<string> GenerateAsync(
        string systemPrompt,
        IEnumerable<GeminiTurn> turns,
        int maxOutputTokens = 1024,
        bool json = false,
        JsonNode? responseSchema = null,
        CancellationToken ct = default)
    {
        if (!IsConfigured)
        {
            throw new GeminiException("The Gemini API key is not configured.");
        }

        var contents = new JsonArray();

        foreach (var turn in turns)
        {
            contents.Add(new JsonObject
            {
                ["role"] = turn.Role == "model" ? "model" : "user",
                ["parts"] = new JsonArray(new JsonObject { ["text"] = turn.Text })
            });
        }

        var generationConfig = new JsonObject
        {
            ["maxOutputTokens"] = maxOutputTokens
        };

        if (json)
        {
            generationConfig["responseMimeType"] = "application/json";

            // Makes Gemini follow the exact JSON shape we expect
            if (responseSchema != null)
            {
                generationConfig["responseSchema"] = responseSchema;
            }
        }

        var body = new JsonObject
        {
            ["systemInstruction"] = new JsonObject
            {
                ["parts"] = new JsonArray(new JsonObject { ["text"] = systemPrompt })
            },
            ["contents"] = contents,
            ["generationConfig"] = generationConfig
        };

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"v1beta/models/{Model}:generateContent")
        {
            Content = new StringContent(
                body.ToJsonString(), Encoding.UTF8, "application/json")
        };

        request.Headers.Add("x-goog-api-key", _apiKey);

        HttpResponseMessage response;

        try
        {
            response = await _http.SendAsync(request, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            throw new GeminiException("Could not reach Gemini.", ex);
        }

        using (response)
        {
            var raw = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "Gemini returned {Status}: {Body}",
                    (int)response.StatusCode,
                    raw.Length > 500 ? raw[..500] : raw);

                throw new GeminiException(
                    $"Gemini returned HTTP {(int)response.StatusCode}.");
            }

            JsonNode? root;

            try
            {
                root = JsonNode.Parse(raw);
            }
            catch (JsonException ex)
            {
                throw new GeminiException("Gemini sent an unreadable response.", ex);
            }

            var blockReason = root?["promptFeedback"]?["blockReason"]?.ToString();

            if (!string.IsNullOrEmpty(blockReason))
            {
                throw new GeminiException($"Gemini blocked the request ({blockReason}).");
            }

            var candidate = root?["candidates"]?[0];
            var text = new StringBuilder();

            if (candidate?["content"]?["parts"] is JsonArray parts)
            {
                foreach (var part in parts)
                {
                    // Skip "thinking" parts, keep only the answer text
                    if (part?["thought"]?.ToString() == "true") continue;

                    var piece = part?["text"]?.ToString();

                    if (!string.IsNullOrEmpty(piece)) text.Append(piece);
                }
            }

            var finishReason = candidate?["finishReason"]?.ToString();

            // A JSON answer that was cut off cannot be read, so say so clearly
            if (json && finishReason == "MAX_TOKENS")
            {
                throw new GeminiException("Gemini's answer was cut off. Please try again.");
            }

            var result = text.ToString().Trim();

            if (result.Length == 0)
            {
                throw new GeminiException(
                    $"Gemini returned no text (finish reason: {candidate?["finishReason"]}).");
            }

            return result;
        }
    }
}
