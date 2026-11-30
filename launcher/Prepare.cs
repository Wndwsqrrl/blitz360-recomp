namespace BlitzLauncher;

/// <summary>
/// Windowless setup for RecompLauncher: "--prepare --game=&lt;package or folder&gt;" does the same
/// as "Set up game". It prints "progress &lt;0..1&gt; &lt;text&gt;" lines and exits with 0 on success,
/// 2 for a missing argument, 3 for a package that is not NFL Blitz, 4 for an unsupported or
/// damaged revision and 1 for anything else.
/// </summary>
static class Prepare
{
    public static int Run(string[] args)
    {
        string? input = null;
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i].StartsWith("--game=")) input = args[i]["--game=".Length..];
            else if (args[i] == "--game" && i + 1 < args.Length) input = args[++i];
        }
        if (string.IsNullOrEmpty(input))
            return Fail(2, "No game given. Pass --game=<your XBLA package or its folder>.");

        int lastStep = -1;
        string lastText = "";
        var progress = new SyncProgress<(double Fraction, string Text)>(p =>
        {
            // One line per percent, or when the phase changes.
            int step = (int)(p.Fraction * 100);
            string phase = p.Text.Split(' ')[0];
            if (step == lastStep && phase == lastText) return;
            lastStep = step;
            lastText = phase;
            Console.WriteLine(FormattableString.Invariant($"progress {p.Fraction:0.00} {p.Text}"));
        });
        try
        {
            GameSetup.Run(input, progress, CancellationToken.None);
            return 0;
        }
        catch (SetupException ex)
        {
            return Fail(ex.Code, ex.Message);
        }
        catch (Exception ex)
        {
            return Fail(1, "Setup failed: " + ex.Message);
        }
    }

    static int Fail(int code, string message)
    {
        Console.Error.WriteLine(message);
        return code;
    }
}
