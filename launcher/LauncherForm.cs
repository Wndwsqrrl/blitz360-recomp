using System.Diagnostics;

namespace BlitzLauncher;

public sealed class LauncherForm : Form
{
    static readonly Color Ink = Color.FromArgb(28, 32, 42);
    static readonly Color Muted = Color.FromArgb(104, 110, 124);
    static readonly Color Field = Color.FromArgb(238, 240, 245);
    static readonly Color Line = Color.FromArgb(206, 211, 222);

    readonly string _baseDir = AppContext.BaseDirectory;
    readonly LauncherSettings _settings = LauncherSettings.Load();
    readonly List<GraphicsAdapters.Adapter> _adapters = GraphicsAdapters.List();

    readonly TextBox _source = new();
    readonly Button _browse = new() { Text = "Browse..." };
    readonly Label _sourceHint = new();
    readonly ComboBox _display = new(), _vsync = new(), _gpu = new(), _scale = new();
    readonly ProgressBar _progress = new();
    readonly Label _status = new();
    readonly Button _play = new() { Text = "▶  PLAY" };
    readonly Button _cancel = new() { Text = "Cancel setup", Visible = false };
    readonly Button _logs = new() { Text = "Open logs" };
    readonly Button _saves = new() { Text = "Open saves" };

    CancellationTokenSource? _setup;
    Process? _game;
    bool _closeAfterSetup;

    public LauncherForm()
    {
        Text = "NFL Blitz Launcher";
        Font = new Font("Segoe UI", 10f);
        // Layout below is in 96-DPI pixels; scale it to the display.
        AutoScaleDimensions = new SizeF(96f, 96f);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(820, 590);
        MinimumSize = new Size(780, 630);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(248, 249, 252);
        ForeColor = Ink;
        DoubleBuffered = true;
        try { Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!); } catch { }

        var body = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(30, 18, 30, 8), ColumnCount = 3 };
        body.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 150));
        body.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        body.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 108));
        foreach (int h in new[] { 40, 30, 42, 42, 42, 42, 14, 40 }) body.RowStyles.Add(new RowStyle(SizeType.Absolute, h));

        AddLabel(body, "Your game", 0);
        _source.BorderStyle = BorderStyle.FixedSingle; _source.Dock = DockStyle.Top; _source.Margin = new Padding(0, 4, 8, 0);
        body.Controls.Add(_source, 1, 0);
        StyleButton(_browse); _browse.Dock = DockStyle.Top; _browse.Height = 30; _browse.Margin = new Padding(0, 3, 0, 0);
        body.Controls.Add(_browse, 2, 0);
        _sourceHint.AutoSize = true; _sourceHint.ForeColor = Muted; _sourceHint.Margin = new Padding(0, 2, 0, 0);
        body.Controls.Add(_sourceHint, 1, 1); body.SetColumnSpan(_sourceHint, 2);

        AddLabel(body, "Display", 2);
        AddCombo(body, _display, 2, "Fullscreen", "Windowed");
        AddLabel(body, "V-Sync", 3);
        AddCombo(body, _vsync, 3, "On (no tearing)", "Off");
        AddLabel(body, "Graphics card", 4);
        AddCombo(body, _gpu, 4, new[] { "Automatic" }.Concat(_adapters.Select(a => a.Name)).ToArray());
        AddLabel(body, "Rendering scale", 5);
        AddCombo(body, _scale, 5, "Native (recommended)", "2× (experimental: stutters, turbo-meter flashing)");

        _progress.Dock = DockStyle.Fill; _progress.Margin = new Padding(0, 4, 0, 0);
        body.Controls.Add(_progress, 0, 6); body.SetColumnSpan(_progress, 3);
        _status.Dock = DockStyle.Fill; _status.AutoEllipsis = true; _status.UseMnemonic = false; _status.Margin = new Padding(0, 10, 0, 0);
        body.Controls.Add(_status, 0, 7); body.SetColumnSpan(_status, 3);

        var footer = new Panel { Dock = DockStyle.Bottom, Height = 76, BackColor = Color.White, Padding = new Padding(26, 15, 26, 15) };
        footer.Paint += (_, e) => { using var pen = new Pen(Line); e.Graphics.DrawLine(pen, 0, 0, footer.Width, 0); };
        var left = new FlowLayoutPanel { Dock = DockStyle.Left, AutoSize = true, WrapContents = false };
        foreach (var b in new[] { _logs, _saves }) { StyleButton(b); b.Size = new Size(112, 40); b.Margin = new Padding(0, 3, 10, 0); left.Controls.Add(b); }
        var right = new FlowLayoutPanel { Dock = DockStyle.Right, AutoSize = true, FlowDirection = FlowDirection.RightToLeft, WrapContents = false };
        _play.Size = new Size(150, 46); _play.Margin = Padding.Empty;
        _play.FlatStyle = FlatStyle.Flat; _play.FlatAppearance.BorderSize = 0;
        _play.BackColor = BrandHeader.Accent; _play.ForeColor = Color.White; _play.Font = new Font(Font.FontFamily, 11f, FontStyle.Bold);
        _play.Cursor = Cursors.Hand;
        StyleButton(_cancel); _cancel.Size = new Size(130, 46); _cancel.Margin = new Padding(0, 0, 10, 0);
        right.Controls.Add(_play); right.Controls.Add(_cancel);
        footer.Controls.Add(right); footer.Controls.Add(left);

        Controls.Add(body); Controls.Add(footer); Controls.Add(new BrandHeader());
        AcceptButton = _play;

        _browse.Click += (_, _) => Browse();
        _play.Click += async (_, _) => await PlayAsync();
        _cancel.Click += (_, _) => { _setup?.Cancel(); _status.Text = "Stopping setup..."; };
        _logs.Click += (_, _) => OpenFolder(Path.Combine(_baseDir, "logs"));
        _saves.Click += (_, _) => OpenFolder(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "blitz360"));
        _source.TextChanged += (_, _) => UpdateSourceHint();
        FormClosing += OnClosing;

        LoadChoices();
        UpdateSourceHint();
        _status.Text = GameSetup.GameReady ? "Ready to play." : "Choose your copy of the game, then select Play.";
    }

    static void AddLabel(TableLayoutPanel panel, string text, int row) =>
        panel.Controls.Add(new Label { Text = text, AutoSize = true, Margin = new Padding(0, 8, 6, 0) }, 0, row);

    static void AddCombo(TableLayoutPanel panel, ComboBox combo, int row, params string[] items)
    {
        combo.DropDownStyle = ComboBoxStyle.DropDownList; combo.FlatStyle = FlatStyle.Flat; combo.BackColor = Field;
        combo.Dock = DockStyle.Top; combo.Margin = new Padding(0, 4, 0, 0);
        combo.Items.AddRange(items);
        panel.Controls.Add(combo, 1, row); panel.SetColumnSpan(combo, 2);
    }

    static void StyleButton(Button b)
    {
        b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderColor = Line; b.BackColor = Color.White; b.Cursor = Cursors.Hand;
    }

    void LoadChoices()
    {
        string found = _settings.GameSource;
        if (string.IsNullOrEmpty(found) && !GameSetup.GameReady) found = GameSetup.FindPackage(_baseDir) ?? "";
        _source.Text = found;
        _display.SelectedIndex = _settings.Fullscreen ? 0 : 1;
        _vsync.SelectedIndex = _settings.VSync ? 0 : 1;
        int gpu = _adapters.FindIndex(a => a.Index == _settings.Adapter);
        _gpu.SelectedIndex = gpu < 0 ? 0 : gpu + 1;
        _scale.SelectedIndex = _settings.RenderScale > 1 ? 1 : 0;
    }

    void SaveChoices()
    {
        _settings.GameSource = _source.Text.Trim();
        _settings.Fullscreen = _display.SelectedIndex == 0;
        _settings.VSync = _vsync.SelectedIndex == 0;
        _settings.Adapter = _gpu.SelectedIndex > 0 ? _adapters[_gpu.SelectedIndex - 1].Index : -1;
        _settings.RenderScale = _scale.SelectedIndex == 1 ? 2 : 1;
        _settings.Save();
    }

    void UpdateSourceHint()
    {
        string source = _source.Text.Trim();
        _sourceHint.Text = GameSetup.GameReady && (source.Length == 0 || GameSetup.IsSetUpFrom(source))
            ? "✔ Set up and checked against the supported version."
            : "The XBLA package (in 58411235\\000D0000), its folder, or an extracted folder.";
        _sourceHint.ForeColor = _sourceHint.Text.StartsWith('✔') ? Color.FromArgb(32, 128, 72) : Muted;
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
            _source.Text = Path.GetDirectoryName(picked)!;
            return;
        }
        using var pkg = StfsPackage.TryOpen(picked);
        if (pkg == null) { _status.Text = "That file is not an Xbox 360 package."; return; }
        if (pkg.TitleId != GameSetup.TitleId) { _status.Text = $"That package is \"{pkg.DisplayName}\" (title {pkg.TitleId:X8}), not NFL Blitz."; return; }
        _source.Text = picked;
        _status.Text = "Package found. Select Play to set it up.";
    }

    void SetBusy(bool busy)
    {
        _play.Enabled = !busy;
        _browse.Enabled = _source.Enabled = _display.Enabled = _vsync.Enabled = _gpu.Enabled = _scale.Enabled = !busy;
    }

    async Task PlayAsync()
    {
        if (!File.Exists(Path.Combine(_baseDir, GameSetup.GameExe))) { _status.Text = $"{GameSetup.GameExe} is missing from this folder."; return; }
        if (Process.GetProcessesByName("blitz360").Length != 0) { _status.Text = "The game is already running."; return; }
        string source = _source.Text.Trim();
        // A game set up earlier keeps working if its package has since been moved.
        bool needSetup = !GameSetup.GameReady || (source.Length > 0 && Path.Exists(source) && !GameSetup.IsSetUpFrom(source));
        if (needSetup && source.Length == 0) { _status.Text = "Choose your copy of the game first."; return; }
        SaveChoices();
        SetBusy(true);

        if (needSetup)
        {
            _setup = new CancellationTokenSource();
            _cancel.Visible = true;
            _progress.Value = 0;
            var progress = new Progress<(double Fraction, string Text)>(p =>
            {
                _progress.Value = Math.Clamp((int)(p.Fraction * 100), 0, 100);
                _status.Text = p.Text + "...";
            });
            try
            {
                var token = _setup.Token;
                await Task.Run(() => GameSetup.Run(source, progress, token));
            }
            catch (OperationCanceledException)
            {
                _status.Text = "Setup cancelled. Nothing was changed.";
                _progress.Value = 0;
                SetBusy(false);
                return;
            }
            catch (Exception ex)
            {
                _status.Text = ex.Message;
                _progress.Value = 0;
                SetBusy(false);
                return;
            }
            finally
            {
                _cancel.Visible = false;
                _setup.Dispose(); _setup = null;
                UpdateSourceHint();
                if (_closeAfterSetup) Close();
            }
            if (_closeAfterSetup) return;
        }

        try
        {
            var start = new ProcessStartInfo(Path.Combine(_baseDir, GameSetup.GameExe)) { WorkingDirectory = _baseDir, UseShellExecute = false };
            foreach (string arg in _settings.GameArguments()) start.ArgumentList.Add(arg);
            _game = Process.Start(start)!;
            _game.EnableRaisingEvents = true;
            _game.Exited += (_, _) => BeginInvoke(GameExited);
            _progress.Value = 100;
            _status.Text = "Game is running. Close it to change settings.";
        }
        catch (Exception ex)
        {
            _status.Text = "Could not start the game: " + ex.Message;
            SetBusy(false);
        }
    }

    void GameExited()
    {
        int code = _game?.ExitCode ?? 0;
        _game?.Dispose(); _game = null;
        _progress.Value = 0;
        SetBusy(false);
        _status.Text = code == 0 ? "The game has closed. Ready to play again." : $"The game closed with an error ({code}). Open logs for details.";
    }

    void OnClosing(object? sender, FormClosingEventArgs e)
    {
        if (_setup != null)
        {
            // Let setup clean up its partial files before the window goes away.
            e.Cancel = true;
            _closeAfterSetup = true;
            _setup.Cancel();
            _status.Text = "Stopping setup...";
            return;
        }
        if (_game == null) SaveChoices();
    }

    void OpenFolder(string folder)
    {
        try
        {
            Directory.CreateDirectory(folder);
            Process.Start(new ProcessStartInfo(folder) { UseShellExecute = true });
        }
        catch (Exception ex) { _status.Text = "Could not open the folder: " + ex.Message; }
    }

    /// <summary>Renders the window to a PNG without showing it (used for README screenshots).</summary>
    internal static void SavePreview(string path)
    {
        using var form = new LauncherForm();
        form.CreateControl();
        foreach (Control c in All(form)) { _ = c.Handle; c.PerformLayout(); }
        using var image = new Bitmap(form.Width, form.Height);
        form.DrawToBitmap(image, new Rectangle(Point.Empty, form.Size));
        image.Save(path);
    }

    static IEnumerable<Control> All(Control root)
    {
        foreach (Control c in root.Controls) { yield return c; foreach (var d in All(c)) yield return d; }
    }
}
