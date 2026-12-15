/**
 * @license
 * SPDX-License-Identifier: MIT
 */

namespace KabmoDesktop;

/// <summary>
/// The chime a notification plays: a selected built-in preset or an uploaded WAV.
///
/// `ask` falls back to the attention cue and everything else to the completion
/// cue when the console sends no known choice (an older console or a malformed
/// payload). The names are the resources the Windows shell embeds from
/// `assets/notification-sound/`.
/// </summary>
public static class NotificationChime
{
    public const string Completion = "kabmo_notification.wav";
    public const string Attention = "kabmo_attention.wav";
    public const string CustomPrefix = "custom:";

    public static string FileNameFor(string? kind, string? sound = null)
    {
        switch ((sound ?? "").Trim())
        {
            case "classic": return Completion;
            case "attention": return Attention;
            case "soft-bell": return "kabmo_soft_bell.wav";
            case "bright-arpeggio": return "kabmo_bright_arpeggio.wav";
            case "deep-settle": return "kabmo_deep_settle.wav";
            case "double-pulse": return "kabmo_double_pulse.wav";
            case "glass-tap": return "kabmo_glass_tap.wav";
            case "warm-call": return "kabmo_warm_call.wav";
            case "echo-ping": return "kabmo_echo_ping.wav";
            case "closing-chord": return "kabmo_closing_chord.wav";
        }
        return kind == "ask" ? Attention : Completion;
    }

    /// <summary>The id in <c>custom:&lt;id&gt;</c>, or null for a preset/unknown choice.</summary>
    public static string? CustomSoundId(string? sound)
    {
        var value = (sound ?? "").Trim();
        if (!value.StartsWith(CustomPrefix, StringComparison.Ordinal)) return null;
        var id = value[CustomPrefix.Length..].Trim();
        return id.Length == 0 ? null : id;
    }

    /// <summary>A stable WAV filename for an upload; unsafe characters become `_`.</summary>
    public static string CustomFileName(string id)
    {
        var builder = new System.Text.StringBuilder();
        foreach (var character in id)
        {
            if (builder.Length >= 80) break;
            builder.Append(char.IsAsciiLetterOrDigit(character) || character == '-' || character == '_'
                ? character
                : '_');
        }
        return $"kabmo_custom_{(builder.Length == 0 ? "sound" : builder.ToString())}.wav";
    }

    /// <summary>True for the WAV header <c>PlaySound</c> needs.</summary>
    public static bool IsWav(ReadOnlySpan<byte> bytes) =>
        bytes.Length >= 12
        && bytes[0] == (byte)'R' && bytes[1] == (byte)'I' && bytes[2] == (byte)'F' && bytes[3] == (byte)'F'
        && bytes[8] == (byte)'W' && bytes[9] == (byte)'A' && bytes[10] == (byte)'V' && bytes[11] == (byte)'E';
}
