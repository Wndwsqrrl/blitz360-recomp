using System.Diagnostics;

namespace BlitzLauncher;

public sealed class LauncherForm : Form
{
    readonly string _baseDir = AppContext.BaseDirectory;

    readonly Label _status = new() { AutoSize = true, MaximumSize = new Size(520, 0) };
    readonly TextBox _packagePath = new() { ReadOnly = true, Width = 420 };
    readonly Button _browse = new() { Text = "Browse...", AutoSize = true };
    readonly Button _setup = new() { Text = "Set up game", AutoSize = true };
    readonly Button _play = new() { Text = "Play", AutoSize = true, Font = new Font(SystemFonts.MessageBoxFont!.FontFamily, 12f, FontStyle.Bold) };
    readonly ProgressBar _progress = new() { Width = 520, Visible = false };

    public LauncherForm()
    {
        Text = "NFL Blitz";
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoSize = true;
        AutoSizeMode = AutoSizeMode.GrowAndShrink;
        Padding = new Padding(16);

        var layout = new FlowLayoutPanel
        {
            FlowDirection = FlowDirection.TopDown,
            AutoSize = true,
            WrapContents = false,
        };
        layout.Controls.Add(new Label
        {
            Text = "NFL Blitz",
            AutoSize = true,
            Font = new Font(SystemFonts.MessageBoxFont!.FontFamily, 16f, FontStyle.Bold),
        });
        layout.Controls.Add(new Label
        {
            Text = "Your XBLA package (the file inside 58411235\\000D0000), or a folder with default.xex:",
            AutoSize = true,
            Margin = new Padding(0, 12, 0, 2),
        });
        var pathRow = new FlowLayoutPanel { AutoSize = true, WrapContents = false, Margin = Padding.Empty };
        pathRow.Controls.Add(_packagePath);
        pathRow.Controls.Add(_browse);
        layout.Controls.Add(pathRow);
        layout.Controls.Add(_setup);
        layout.Controls.Add(_progress);
        layout.Controls.Add(_status);
        _play.Margin = new Padding(0, 12, 0, 0);
        layout.Controls.Add(_play);
        Controls.Add(layout);

        _browse.Click += (_, _) => Browse();
        _setup.Click += async (_, _) => await SetupAsync();
        _play.Click += (_, _) => Play();

        if (!GameSetup.GameReady)
        {
            string? found = GameSetup.FindPackage(_baseDir);
            if (found != null) _packagePath.Text = found;
        }
        UpdateState();
    }

    bool HaveGameExe => File.Exists(Path.Combine(_baseDir, GameSetup.GameExe));

    void UpdateState(string? message = null)
    {
        bool ready = GameSetup.GameReady;
        _play.Enabled = ready && HaveGameExe;
        _setup.Enabled = _packagePath.Text.Length > 0;
        _setup.Text = ready ? "Set up again" : "Set up game";
        _status.Text = message
            ?? (!HaveGameExe ? $"{GameSetup.GameExe} is missing from this folder."
            : ready ? "Ready to play."
            : _packagePath.Text.Length > 0 ? "Package found. Click \"Set up game\" to unpack and check it."
            : "Put your XBLA package next to this launcher, or click Browse.");
    }

    void Browse()
    {
        using var dialog = new OpenFileDialog
        {
            Title = "Select your NFL Blitz XBLA package, or default.xex in an extracted folder",
            Filter = "All files (*.*)|*.*",
        };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        string picked = dialog.FileName;
        if (Path.GetFileName(picked).Equals("default.xex", StringComparison.OrdinalIgnoreCase))
        {
            _packagePath.Text = Path.GetDirectoryName(picked)!;
            UpdateState();
            return;
        }
        using var pkg = StfsPackage.TryOpen(picked);
        if (pkg == null)
        {
            UpdateState("That file is not an Xbox 360 package.");
            return;
        }
        if (pkg.TitleId != GameSetup.TitleId)
        {
            UpdateState($"That package is \"{pkg.DisplayName}\" (title {pkg.TitleId:X8}), not NFL Blitz.");
            return;
        }
        _packagePath.Text = picked;
        UpdateState();
    }

    async Task SetupAsync()
    {
        string input = _packagePath.Text;
        _setup.Enabled = _browse.Enabled = _play.Enabled = false;
        _progress.Visible = true;
        _progress.Value = 0;
        var progress = new Progress<(double Fraction, string Text)>(p =>
        {
            _progress.Value = Math.Clamp((int)(p.Fraction * 100), 0, 100);
            _status.Text = p.Text + "...";
        });
        try
        {
            bool changed = await Task.Run(() => GameSetup.Run(input, progress, CancellationToken.None));
            UpdateState(changed ? "Game set up. Ready to play." : "Already set up from this copy. Ready to play.");
        }
        catch (Exception ex)
        {
            UpdateState("Setup failed: " + ex.Message);
        }
        finally
        {
            _progress.Visible = false;
            _browse.Enabled = true;
            _setup.Enabled = _packagePath.Text.Length > 0;
            _play.Enabled = GameSetup.GameReady && HaveGameExe;
        }
    }

    void Play()
    {
        try
        {
            Process.Start(new ProcessStartInfo(Path.Combine(_baseDir, GameSetup.GameExe)) { WorkingDirectory = _baseDir });
            Close();
        }
        catch (Exception ex)
        {
            UpdateState("Could not start the game: " + ex.Message);
        }
    }
}
