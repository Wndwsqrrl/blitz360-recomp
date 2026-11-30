using System.Security.Cryptography;
using System.Text.Json;

namespace BlitzLauncher;

/// <summary>A setup step failed; Code is the --prepare exit code.</summary>
sealed class SetupException(int code, string message) : Exception(message)
{
    public int Code { get; } = code;
}

/// <summary>
/// Sets the game up in the "game" folder next to the launcher, from an XBLA package, the folder
/// holding it, or a folder of already extracted files. Everything is built in "game.partial" and
/// checked against the one supported revision before it replaces "game", so a failed or
/// interrupted setup never breaks a working one. Used by both the window and --prepare.
/// </summary>
static class GameSetup
{
    internal const uint TitleId = 0x58411235;  // NFL Blitz (XBLA)
    internal const string GameExe = "blitz360.exe";

    static string BaseDir => AppContext.BaseDirectory;
    internal static string GameDir => Path.Combine(BaseDir, "game");
    internal static bool GameReady => File.Exists(Path.Combine(GameDir, "default.xex"));

    sealed record RevisionFile(string path, long size, string sha256);
    sealed record Revision(int schema_version, string title_id, RevisionFile[] files);

    static readonly Lazy<Revision> SupportedRevision = new(() =>
    {
        using var stream = typeof(GameSetup).Assembly.GetManifestResourceStream("game-revision.json")
            ?? throw new InvalidOperationException("The supported game revision is missing from the launcher.");
        return JsonSerializer.Deserialize<Revision>(stream)
            ?? throw new InvalidOperationException("The supported game revision could not be read.");
    });

    /// <summary>Runs setup. Progress reports (fraction 0..1, text). Returns false if "game" was
    /// already set up from this same copy and nothing needed doing.</summary>
    public static bool Run(string input, IProgress<(double Fraction, string Text)> progress, CancellationToken cancel)
    {
        string staging = GameDir + ".partial";
        // Which copy "game" was made from; written last, so a setup that stops part way never matches.
        string stamp = GameDir + ".source";
        progress.Report((0, "Checking your copy"));
        string source = SourceId(input);
        if (GameReady && File.Exists(stamp) && File.ReadAllText(stamp) == source)
        {
            progress.Report((1, "Already set up"));
            return false;
        }
        try
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
            if (Directory.Exists(input) && File.Exists(Path.Combine(input, "default.xex")))
            {
                CopyRevisionFiles(input, staging, (f, t) => progress.Report((0.05 + 0.45 * f, t)), cancel);
            }
            else
            {
                string? package = Directory.Exists(input) ? FindPackage(input) : input;
                if (package == null)
                    throw new SetupException(3, "No NFL Blitz package was found in that folder.");
                using var pkg = StfsPackage.TryOpen(package)
                    ?? throw new SetupException(3, "That file is not an Xbox 360 package.");
                if (pkg.TitleId != TitleId)
                    throw new SetupException(3, $"That package is \"{pkg.DisplayName}\" (title {pkg.TitleId:X8}), not NFL Blitz.");
                pkg.ExtractAll(staging, new SyncProgress<(long Done, long Total)>(p =>
                    progress.Report((0.05 + 0.45 * Fraction(p.Done, p.Total),
                                     $"Unpacking {p.Done >> 20} / {p.Total >> 20} MB"))), cancel);
            }

            Verify(staging, (f, t) => progress.Report((0.5 + 0.48 * f, t)), cancel);

            if (File.Exists(stamp)) File.Delete(stamp);
            if (Directory.Exists(GameDir)) Directory.Delete(GameDir, true);
            Directory.Move(staging, GameDir);
            File.WriteAllText(stamp, source);
            progress.Report((1, "Game set up"));
            return true;
        }
        catch
        {
            try { if (Directory.Exists(staging)) Directory.Delete(staging, true); } catch { }
            throw;
        }
    }

    /// <summary>True when "game" is set up and was made from this same copy.</summary>
    internal static bool IsSetUpFrom(string input)
    {
        string stamp = GameDir + ".source";
        try { return GameReady && File.Exists(stamp) && File.ReadAllText(stamp) == SourceId(input); }
        catch (Exception) { return false; }
    }

    /// <summary>Checks every file of the supported revision by size and SHA-256.</summary>
    static void Verify(string dir, Action<double, string> report, CancellationToken cancel)
    {
        var files = SupportedRevision.Value.files;
        long total = files.Sum(f => f.size), done = 0;
        var buffer = new byte[1 << 20];
        foreach (var file in files)
        {
            string path = Path.Combine(dir, file.path);
            var info = new FileInfo(path);
            if (!info.Exists)
                throw new SetupException(4, $"{file.path} is missing. This copy is not the supported NFL Blitz revision.");
            if (info.Length != file.size)
                throw new SetupException(4, $"{file.path} has a different size. This copy is not the supported NFL Blitz revision (an update or another version).");
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            using (var stream = File.OpenRead(path))
            {
                int n;
                while ((n = stream.Read(buffer, 0, buffer.Length)) > 0)
                {
                    cancel.ThrowIfCancellationRequested();
                    hash.AppendData(buffer, 0, n);
                    done += n;
                    report(Fraction(done, total), $"Checking {done >> 20} / {total >> 20} MB");
                }
            }
            if (!Convert.ToHexString(hash.GetHashAndReset()).Equals(file.sha256, StringComparison.OrdinalIgnoreCase))
                throw new SetupException(4, $"{file.path} does not match the supported NFL Blitz revision. The file may be damaged or from another version.");
        }
    }

    /// <summary>Copies the revision's files from an already extracted folder.</summary>
    static void CopyRevisionFiles(string from, string to, Action<double, string> report, CancellationToken cancel)
    {
        Directory.CreateDirectory(to);
        var files = SupportedRevision.Value.files;
        for (int i = 0; i < files.Length; i++)
        {
            cancel.ThrowIfCancellationRequested();
            string src = Path.Combine(from, files[i].path);
            if (!File.Exists(src))
                throw new SetupException(4, $"{files[i].path} is missing from that folder.");
            File.Copy(src, Path.Combine(to, files[i].path));
            report((double)(i + 1) / files.Length, $"Copying {i + 1} / {files.Length} files");
        }
    }

    /// <summary>Looks for the game's STFS package in a folder and a few levels below it.</summary>
    internal static string? FindPackage(string root)
    {
        var options = new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 4, IgnoreInaccessible = true };
        foreach (string file in Directory.EnumerateFiles(root, "*", options))
        {
            if (Path.GetExtension(file).Length > 0) continue;  // packages have no extension
            if (new FileInfo(file).Length < 1 << 20) continue;
            using var pkg = StfsPackage.TryOpen(file);
            if (pkg?.TitleId == TitleId) return file;
        }
        return null;
    }

    /// <summary>The picked copy's full path, size and time; a different copy, or a changed one, differs.</summary>
    static string SourceId(string input)
    {
        string full = Path.GetFullPath(input);
        if (File.Exists(full))
        {
            var info = new FileInfo(full);
            return FormattableString.Invariant($"{full}|{info.Length}|{info.LastWriteTimeUtc.Ticks}");
        }
        var xex = new FileInfo(Path.Combine(full, "default.xex"));
        return xex.Exists ? FormattableString.Invariant($"{full}|{xex.Length}|{xex.LastWriteTimeUtc.Ticks}") : full;
    }

    static double Fraction(long done, long total) => total == 0 ? 0 : (double)done / total;
}

/// <summary>Reports on the calling thread; Progress&lt;T&gt; would post to the thread pool.</summary>
sealed class SyncProgress<T>(Action<T> report) : IProgress<T>
{
    public void Report(T value) => report(value);
}
