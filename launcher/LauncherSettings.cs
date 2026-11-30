using System.Text.Json;

namespace BlitzLauncher;

/// <summary>The launcher's choices, kept in launcher-settings.json next to it (the release is portable).</summary>
sealed class LauncherSettings
{
    public string GameSource { get; set; } = "";
    public bool Fullscreen { get; set; } = true;
    public bool VSync { get; set; } = true;
    /// <summary>DXGI adapter index; -1 lets the game choose.</summary>
    public int Adapter { get; set; } = -1;
    /// <summary>Internal rendering scale, 1 (native) or 2.</summary>
    public int RenderScale { get; set; } = 1;

    static string FilePath => Path.Combine(AppContext.BaseDirectory, "launcher-settings.json");

    public static LauncherSettings Load()
    {
        try
        {
            if (File.Exists(FilePath))
                return JsonSerializer.Deserialize<LauncherSettings>(File.ReadAllText(FilePath)) ?? new();
        }
        catch (Exception) { }  // A damaged file falls back to the defaults.
        return new();
    }

    public void Save()
    {
        try { File.WriteAllText(FilePath, JsonSerializer.Serialize(this, new JsonSerializerOptions { WriteIndented = true })); }
        catch (Exception) { }  // A read-only folder only loses the remembered choices.
    }

    /// <summary>Game flags for these choices; settings at their defaults add nothing, so blitz360.toml applies.</summary>
    public List<string> GameArguments()
    {
        var args = new List<string>();
        if (!Fullscreen) args.Add("--fullscreen=false");
        if (!VSync) args.Add("--vsync=false");
        if (Adapter >= 0) args.Add($"--d3d12_adapter={Adapter}");
        if (RenderScale > 1) { args.Add($"--draw_resolution_scale_x={RenderScale}"); args.Add($"--draw_resolution_scale_y={RenderScale}"); }
        return args;
    }
}
