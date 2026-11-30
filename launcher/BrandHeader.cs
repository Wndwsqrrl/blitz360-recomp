using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Reflection;

namespace BlitzLauncher;

/// <summary>Title banner: the game logo, name, version and a red accent bar.</summary>
sealed class BrandHeader : Panel
{
    internal static readonly Color Accent = Color.FromArgb(200, 32, 44);   // Blitz red
    internal static readonly Color Gold = Color.FromArgb(242, 186, 58);

    const int DesignHeight = 190;
    readonly Image _logo;

    internal static string VersionText
    {
        get
        {
            var v = Assembly.GetExecutingAssembly().GetName().Version ?? new Version(0, 1, 0);
            return $"{v.Major}.{v.Minor}.{v.Build}";
        }
    }

    public BrandHeader()
    {
        Dock = DockStyle.Top;
        Height = DesignHeight;
        DoubleBuffered = true;
        ResizeRedraw = true;
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("blitz-logo.png")
            ?? throw new FileNotFoundException("The launcher logo is missing.");
        using var image = Image.FromStream(stream);
        _logo = new Bitmap(image);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        // Lay out in 96-DPI units scaled to the banner's actual height, so drawing and
        // window scaling always agree; fonts are sized in pixels for the same reason.
        float s = Height / (float)DesignHeight;

        using (var fill = new LinearGradientBrush(ClientRectangle, Color.FromArgb(38, 40, 50), Color.FromArgb(10, 11, 15), 15f))
            g.FillRectangle(fill, ClientRectangle);

        // Faint slanted yard lines on the right, like the broadcast camera's view of the field.
        using (var line = new Pen(Color.FromArgb(16, 255, 255, 255), 2f * s))
        {
            for (int i = 0; i < 6; i++)
            {
                float x = Width - 300 * s + i * 58 * s;
                g.DrawLine(line, x, Height, x + 52 * s, 0);
            }
        }

        // Logo, scaled to the banner height and kept to its aspect ratio.
        float logoH = Height - 24 * s, logoW = logoH * _logo.Width / _logo.Height;
        g.DrawImage(_logo, 14 * s, 10 * s, logoW, logoH);

        float x0 = 14 * s + logoW + 16 * s;
        using var title = new Font("Segoe UI", 24f * s, FontStyle.Bold, GraphicsUnit.Pixel);
        using var tag = new Font("Segoe UI", 13.5f * s, FontStyle.Bold, GraphicsUnit.Pixel);
        using var text = new Font("Segoe UI", 13.5f * s, GraphicsUnit.Pixel);
        using var gold = new SolidBrush(Gold);
        using var muted = new SolidBrush(Color.FromArgb(196, 202, 214));
        using var pill = new SolidBrush(Color.FromArgb(50, 53, 66));
        g.DrawString("NFL BLITZ", title, Brushes.White, x0, 34 * s);
        g.DrawString("R E C O M P", tag, gold, x0 + 3 * s, 74 * s);
        g.DrawString("The Xbox 360 arcade game, native on Windows.", text, muted, x0 + 3 * s, 104 * s);
        string badge = "PC PORT  /  " + VersionText;
        var size = g.MeasureString(badge, text);
        g.FillRectangle(pill, x0 + 3 * s, 138 * s, size.Width + 18 * s, 28 * s);
        g.DrawString(badge, text, gold, x0 + 12 * s, 142 * s);

        using var bar = new SolidBrush(Accent);
        g.FillRectangle(bar, 0, Height - 4 * s, Width, 4 * s);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) _logo.Dispose();
        base.Dispose(disposing);
    }
}
