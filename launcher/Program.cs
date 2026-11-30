namespace BlitzLauncher;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Contains("--prepare"))
            return Prepare.Run(args);
        if (args.Length == 2 && args[0] == "--test-cancel")
        {
            // Starts a real setup from args[1], cancels it a tenth of the way in, and checks that
            // nothing is left behind and an existing "game" folder is untouched. Exit 0 = passed.
            bool hadGame = GameSetup.GameReady;
            using var cts = new CancellationTokenSource();
            try
            {
                GameSetup.Run(args[1], new SyncProgress<(double Fraction, string Text)>(p => { if (p.Fraction >= 0.10) cts.Cancel(); }), cts.Token);
                Console.Error.WriteLine("Setup finished instead of being cancelled.");
                return 1;
            }
            catch (OperationCanceledException) { }
            bool clean = !Directory.Exists(GameSetup.GameDir + ".partial") && GameSetup.GameReady == hadGame;
            Console.WriteLine(clean ? "cancel ok: no partial files, game folder unchanged" : "cancel left files behind");
            return clean ? 0 : 1;
        }
        if (args.Contains("--list-gpus"))
        {
            // The indexes are the values for d3d12_adapter.
            foreach (var adapter in GraphicsAdapters.List()) Console.WriteLine($"{adapter.Index}  {adapter.Name}");
            return 0;
        }

        ApplicationConfiguration.Initialize();
        if (args.Length == 2 && args[0] == "--preview")
        {
            // Renders the window to a PNG without showing it, for documentation screenshots.
            LauncherForm.SavePreview(args[1]);
            return 0;
        }
        Application.Run(new LauncherForm());
        return 0;
    }
}
