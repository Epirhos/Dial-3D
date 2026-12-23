// Application Windows : une fenêtre WebView2 et un serveur local qui remplace serve.py.
// Écrit pour le .NET Framework déjà présent dans Windows : rien d'autre à installer.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Dial 3D")]
[assembly: AssemblyProduct("Dial 3D")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program
{
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);

    [STAThread]
    static void Main()
    {
        bool first;
        using (new Mutex(true, @"Local\Dial3D-application", out first))
        {
            if (!first) { ShowRunningWindow(); return; }
            Application.EnableVisualStyles();
            try
            {
                var folders = new Folders();
                using (var server = new Server(folders)) Application.Run(new MainWindow(server.Address, folders));
            }
            catch (Exception error)
            {
                MessageBox.Show("Dial 3D n'a pas pu démarrer.\n\n" + error.Message, "Dial 3D", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    static void ShowRunningWindow()
    {
        var me = Process.GetCurrentProcess();
        foreach (var other in Process.GetProcessesByName(me.ProcessName).Where(p => p.Id != me.Id && p.MainWindowHandle != IntPtr.Zero))
        {
            ShowWindow(other.MainWindowHandle, 9); // restaurer
            SetForegroundWindow(other.MainWindowHandle);
        }
    }
}

// Trois dossiers : l'application (lecture seule), les programmes de l'étudiant, les fichiers temporaires.
class Folders
{
    public readonly string App = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
    public readonly string Work, Cache;

    public Folders()
    {
        var test = Environment.GetEnvironmentVariable("DIAL3D_HOME"); // utilisé par les essais automatiques
        Work = test != null ? Path.Combine(test, "programmes") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Dial 3D");
        Cache = test != null ? Path.Combine(test, "cache") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Dial 3D");
        Work = Path.GetFullPath(Work); // une seule écriture du chemin, comparée dans Server.Locate
        Cache = Path.GetFullPath(Cache);
        Directory.CreateDirectory(Cache);
        CopyMissing(Path.Combine(App, "firmware"), Work);
    }

    // Copie les programmes de départ sans jamais remplacer un fichier de l'étudiant.
    static void CopyMissing(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var file in Directory.GetFiles(from))
        {
            var target = Path.Combine(to, Path.GetFileName(file));
            if (!File.Exists(target)) File.Copy(file, target);
        }
        foreach (var folder in Directory.GetDirectories(from).Where(d => Path.GetFileName(d) != "tests")) CopyMissing(folder, Path.Combine(to, Path.GetFileName(folder)));
    }
}

class MainWindow : Form
{
    public MainWindow(string address, Folders folders)
    {
        Text = "Dial 3D";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleMode = AutoScaleMode.Dpi;
        MinimumSize = new Size(420, 600);
        var screen = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(1440, screen.Width * 9 / 10), Math.Min(900, screen.Height * 9 / 10));
        StartPosition = FormStartPosition.CenterScreen;
        var web = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(web);
        Load += async (sender, e) =>
        {
            try
            {
                var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(folders.Cache, "fenetre"));
                await web.EnsureCoreWebView2Async(environment);
                web.CoreWebView2.Settings.IsStatusBarEnabled = false;
                web.CoreWebView2.NavigationStarting += (s, n) => { if (!n.Uri.StartsWith(address)) n.Cancel = true; }; // jamais vers internet
                web.CoreWebView2.NewWindowRequested += (s, n) => { n.Handled = true; };
                web.CoreWebView2.Navigate(address);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show("Il manque Microsoft Edge WebView2, normalement fourni avec Windows.\n\nDemande à la personne qui gère ce PC d'installer « WebView2 Runtime » de Microsoft.", "Dial 3D", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Close();
            }
        };
    }
}

class Server : IDisposable
{
    const int MaxBody = 10000000, FirstPort = 47811;
    static readonly Dictionary<string, string> Types = new Dictionary<string, string> {
        { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
        { ".json", "application/json" }, { ".png", "image/png" }, { ".md", "text/plain; charset=utf-8" }, { ".svg", "image/svg+xml" }, { ".wasm", "application/wasm" }, { ".glb", "model/gltf-binary" },
        { ".py", "text/plain; charset=utf-8" }, { ".cpp", "text/plain; charset=utf-8" }, { ".h", "text/plain; charset=utf-8" }, { ".ttf", "font/ttf" } };

    readonly Folders folders;
    readonly Projects projects;
    readonly Clangd clangd;
    readonly Board board;
    readonly PcLink link;
    readonly HttpListener listener;
    readonly object buildLock = new object();
    public readonly string Address;

    public Server(Folders folders)
    {
        this.folders = folders;
        projects = new Projects(folders.Work);
        clangd = new Clangd(folders.App, folders.Cache);
        board = new Board(folders.App, folders.Cache);
        link = new PcLink(folders.App);
        // Port fixe, pour que la page retrouve ses réglages. Les suivants servent s'il est déjà pris.
        for (int port = FirstPort; ; port++)
        {
            Address = "http://localhost:" + port + "/"; // « localhost » : invisible depuis le réseau
            listener = new HttpListener();
            listener.Prefixes.Add(Address);
            try { listener.Start(); break; }
            catch (HttpListenerException) { if (port == FirstPort + 20) throw; }
        }
        Task.Run(() => Listen());
    }
    public void Dispose() { listener.Close(); clangd.Dispose(); board.Dispose(); link.Dispose(); }

    void Listen()
    {
        while (listener.IsListening)
        {
            HttpListenerContext context;
            try { context = listener.GetContext(); } catch (Exception) { return; } // serveur fermé
            Task.Run(() => Answer(context));
        }
    }

    void Answer(HttpListenerContext context)
    {
        var response = context.Response;
        response.Headers["Cache-Control"] = "no-store";
        response.Headers["Cross-Origin-Opener-Policy"] = "same-origin"; // mémoire partagée avec MicroPython
        response.Headers["Cross-Origin-Embedder-Policy"] = "require-corp";
        try
        {
            if (context.Request.HttpMethod == "POST") Act(context);
            else
            {
                var file = Locate(Uri.UnescapeDataString(context.Request.Url.AbsolutePath));
                if (file == null) response.StatusCode = 404;
                else
                {
                    string type;
                    response.ContentType = Types.TryGetValue(Path.GetExtension(file).ToLowerInvariant(), out type) ? type : "application/octet-stream";
                    Send(response, File.ReadAllBytes(file));
                }
            }
            response.Close();
        }
        catch (Exception)
        {
            try { response.StatusCode = 500; response.Close(); } catch (Exception) { } // la page est partie
        }
    }
    static void Send(HttpListenerResponse response, byte[] data)
    {
        response.ContentLength64 = data.Length;
        response.OutputStream.Write(data, 0, data.Length);
    }

    // Traduit une adresse en fichier. Rien n'est servi en dehors des dossiers prévus.
    string Locate(string path)
    {
        if (path == "/") path = "/index.html";
        string root = folders.App, rest = path.Substring(1);
        if (path == "/build/firmware.wasm") { root = folders.Cache; rest = "firmware.wasm"; }
        var full = Path.GetFullPath(Path.Combine(root, rest));
        return full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) && File.Exists(full) ? full : null;
    }

    void Act(HttpListenerContext context)
    {
        var request = context.Request;
        // Empêche un site ouvert dans un navigateur d'agir ici.
        if (request.Headers["X-Dial-Bench"] != "1") { context.Response.StatusCode = 404; return; }
        if (request.ContentLength64 < 0 || request.ContentLength64 > MaxBody) { context.Response.StatusCode = 413; return; }
        string body;
        using (var reader = new StreamReader(request.InputStream, Encoding.UTF8)) body = reader.ReadToEnd();
        object answer;
        try
        {
            var values = new JavaScriptSerializer { MaxJsonLength = MaxBody * 2 }.Deserialize<Dictionary<string, string>>(body);
            Func<string, string> get = key => { string value; if (!values.TryGetValue(key, out value) || value == null) throw new ArgumentException(key); return value; };
            switch (request.Url.AbsolutePath)
            {
                case "/api/projects": answer = projects.List(); break;
                case "/api/open": answer = projects.Open(get("project")); break;
                case "/api/create": answer = projects.Create(get("project"), get("language"), get("kind"), get("files")); break;
                case "/api/rename": answer = projects.Rename(get("project"), get("to")); break;
                case "/api/delete": answer = projects.Delete(get("project")); break;
                case "/api/save": answer = projects.Save(get("project"), get("path"), get("text"), values.ContainsKey("before") ? get("before") : null); break;
                case "/api/move": answer = projects.Move(get("project"), get("path"), get("to")); break;
                case "/api/remove": answer = projects.Remove(get("project"), get("path")); break;
                case "/api/keep": answer = projects.Keep(get("project"), get("label")); break;
                case "/api/versions": answer = projects.Versions(get("project")); break;
                case "/api/version": answer = projects.Version(get("project"), get("version")); break;
                case "/api/restore": answer = projects.Restore(get("project"), get("version")); break;
                case "/api/build": answer = Build(projects.PlatformIO(get("project"))); break;
                case "/api/lsp-start": { var root = projects.PlatformIO(get("project")); answer = clangd.Start(root, projects.Existing(get("project")), Layout(root).Item2); break; }
                case "/api/lsp-send": answer = clangd.Send(get("session"), get("message")); break;
                case "/api/lsp-read": answer = clangd.Box.Read(get("session")); break;
                case "/api/ports": answer = board.Ports(); break;
                case "/api/serial-open": answer = board.SerialOpen(get("port")); break;
                case "/api/serial-write": answer = board.SerialWrite(get("session"), get("data")); break;
                case "/api/serial-read": answer = board.SerialBox.Read(get("session")); break;
                case "/api/serial-close": answer = board.SerialClose(); break;
                case "/api/link-open": answer = link.Open(); break;
                case "/api/link-read": answer = link.Box.Read(get("session")); break;
                case "/api/link-write": answer = link.Write(get("session"), get("data")); break;
                case "/api/link-drop": answer = link.Drop(); break;
                case "/api/link-close": answer = link.Close(); break;
                case "/api/board-install": answer = board.Install(); break;
                case "/api/board-compile": answer = board.Compile(projects.PlatformIO(get("project")), values.ContainsKey("port") ? get("port") : ""); break;
                case "/api/board-read": answer = board.JobBox.Read(get("session")); break;
                case "/api/board-stop": answer = board.StopJob(); break;
                default: context.Response.StatusCode = 404; return;
            }
        }
        catch (Exception error)
        {
            if (!(error is ArgumentException || error is InvalidOperationException || error is KeyNotFoundException || error is FormatException || error is IOException || error is UnauthorizedAccessException)) throw;
            context.Response.StatusCode = 400;
            return;
        }
        context.Response.ContentType = "application/json";
        Send(context.Response, Encoding.UTF8.GetBytes(new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(answer)));
    }

    // Fichiers à compiler et dossiers d'en-têtes d'un projet : src, include et lib. Même travail que bench/build.py.
    static readonly string[] Code = { ".c", ".cpp", ".cc" }, NotBuilt = { "test", "tests", "example", "examples" };
    static void Walk(string folder, List<string> files, List<string> directories)
    {
        if (!Directory.Exists(folder)) return;
        files.AddRange(Directory.GetFiles(folder).Where(f => Code.Contains(Path.GetExtension(f).ToLowerInvariant()) && !Path.GetFileName(f).StartsWith(".")));
        foreach (var child in Directory.GetDirectories(folder).Where(d => !Path.GetFileName(d).StartsWith(".") && !NotBuilt.Contains(Path.GetFileName(d).ToLowerInvariant())))
        {
            directories.Add(child);
            Walk(child, files, directories);
        }
    }
    static Tuple<List<string>, List<string>> Layout(string project)
    {
        string source = Path.Combine(project, "src"), library = Path.Combine(project, "lib");
        var files = new List<string>();
        var libraryFolders = new List<string>();
        if (Directory.Exists(source)) Walk(source, files, new List<string>());
        else files.AddRange(Directory.GetFiles(project).Where(f => Code.Contains(Path.GetExtension(f).ToLowerInvariant())));
        Walk(library, files, libraryFolders);
        return Tuple.Create(files, new[] { Path.Combine(project, "include"), source, project, library }.Concat(libraryFolders).Where(Directory.Exists).ToList());
    }

    object Build(string project)
    {
        lock (buildLock)
        {
            try
            {
                string output = Path.Combine(folders.Cache, "firmware.wasm"), partial = output + ".tmp";
                var layout = Layout(project);
                var arguments = new List<string> { "c++" };
                arguments.AddRange(File.ReadAllLines(Path.Combine(folders.App, @"bench\compiler_flags.txt")).Where(line => line != ""));
                arguments.AddRange(layout.Item2.Select(d => "-I" + d));
                arguments.Add("bench/entry.cpp");
                arguments.AddRange(layout.Item1);
                arguments.Add("-o");
                arguments.Add(partial);
                var start = new ProcessStartInfo(Path.Combine(folders.App, @"compiler\zig.exe"), string.Join(" ", arguments.Select(a => "\"" + a + "\""))) {
                    WorkingDirectory = folders.App, UseShellExecute = false, CreateNoWindow = true, RedirectStandardError = true, StandardErrorEncoding = Encoding.UTF8 };
                start.EnvironmentVariables["ZIG_GLOBAL_CACHE_DIR"] = Path.Combine(folders.Cache, "compilateur");
                start.EnvironmentVariables["ZIG_LOCAL_CACHE_DIR"] = Path.Combine(folders.Cache, "compilateur");
                using (var process = Process.Start(start))
                {
                    var reading = process.StandardError.ReadToEndAsync();
                    if (!process.WaitForExit(300000)) { process.Kill(); return new { ok = false, messages = "La compilation dure trop longtemps. Elle a été arrêtée." }; }
                    var messages = reading.Result.Replace(project + "\\", "").Trim();
                    if (process.ExitCode != 0) return new { ok = false, messages };
                    File.Delete(output);
                    File.Move(partial, output);
                    return new { ok = true, messages };
                }
            }
            catch (Exception error) { return new { ok = false, messages = "Compilation impossible : " + error.Message }; }
        }
    }
}
