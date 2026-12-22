// La vraie carte : ports série, puis compilation et envoi avec arduino-cli. Même travail que bench/board.py.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Ports;
using System.Linq;
using System.Management;
using System.Security.AccessControl;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

class Board : IDisposable
{
    const string Espressif = "VID_303A"; // le Dial se présente avec ce numéro USB
    readonly string app, home, exe;
    public readonly Mailbox SerialBox = new Mailbox(), JobBox = new Mailbox();
    volatile SerialPort port;
    volatile Process process;

    public Board(string app, string cache)
    {
        this.app = app;
        exe = Path.Combine(app, "arduino-cli", "arduino-cli.exe");
        home = Path.Combine(cache, "carte");
        // L'assembleur d'Espressif refuse les accents, fréquents dans un nom d'utilisateur Windows.
        if (home.Any(c => c > 126))
        {
            using (var hash = SHA256.Create())
                home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Dial3D-" + BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(home)), 0, 6).Replace("-", ""));
        }
    }
    public void Dispose() { StopJob(); SerialClose(); }

    // Dossier réservé à cette personne : dans ProgramData, un autre compte du PC pourrait sinon y glisser son propre compilateur.
    void PrivateHome()
    {
        var me = WindowsIdentity.GetCurrent().User;
        if (!Directory.Exists(home))
        {
            var rights = new DirectorySecurity();
            rights.SetOwner(me);
            rights.SetAccessRuleProtection(true, false);
            foreach (var who in new[] { me, new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null) })
                rights.AddAccessRule(new FileSystemAccessRule(who, FileSystemRights.FullControl, InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
            Directory.CreateDirectory(home, rights);
        }
        if (!me.Equals(Directory.GetAccessControl(home).GetOwner(typeof(SecurityIdentifier)))) throw new IOException("le dossier des outils appartient à un autre compte");
    }

    class Port { public string name, label; public bool dial; }
    static List<Port> Find()
    {
        var found = new List<Port>();
        using (var search = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_PnPEntity WHERE Name LIKE '%(COM%'"))
            foreach (ManagementObject item in search.Get())
            {
                string label = (string)item["Name"], id = item["PNPDeviceID"] as string ?? "";
                var match = Regex.Match(label, @"\((COM\d{1,3})\)");
                if (match.Success) found.Add(new Port { name = match.Groups[1].Value, label = label, dial = id.IndexOf(Espressif, StringComparison.OrdinalIgnoreCase) >= 0 });
            }
        return found.OrderBy(p => !p.dial).ThenBy(p => p.name, StringComparer.Ordinal).ToList();
    }
    public object Ports() { return new { ports = Find().Select(p => new { p.name, p.label, p.dial }).ToArray(), tools = Tools() }; }

    // ---------- Port série ----------
    public object SerialOpen(string name)
    {
        SerialClose();
        var chosen = Find().FirstOrDefault(p => p.name == name);
        if (chosen == null) throw new ArgumentException("port inconnu");
        // DtrEnable et RtsEnable : sur une autre carte, ces lignes la redémarreraient.
        var link = new SerialPort(name, 115200) { WriteTimeout = 5000, DtrEnable = chosen.dial, RtsEnable = chosen.dial };
        link.Open();
        port = link;
        var session = SerialBox.Open();
        Task.Factory.StartNew(() => Listen(link, session), TaskCreationOptions.LongRunning);
        return new { session };
    }
    void Listen(SerialPort link, string session)
    {
        try
        {
            var data = new byte[4096];
            for (int count; (count = link.BaseStream.Read(data, 0, data.Length)) > 0;) SerialBox.Post(session, Convert.ToBase64String(data, 0, count));
        }
        catch (Exception) { } // port fermé ou carte débranchée
        SerialBox.Close(session);
    }
    public object SerialWrite(string session, string data)
    {
        var link = port;
        if (session != SerialBox.Session || link == null) return new { ok = false };
        var bytes = Convert.FromBase64String(data);
        try { link.Write(bytes, 0, bytes.Length); }
        catch (TimeoutException) { throw new IOException("la carte ne lit plus"); }
        return new { ok = true };
    }
    public object SerialClose()
    {
        var link = port;
        port = null;
        SerialBox.Close(null);
        if (link != null) try { link.Close(); } catch (IOException) { } // déjà débranchée
        return new { ok = true };
    }

    // ---------- Outils C et C++ ----------
    // « absent » : arduino-cli manque. « a-installer » : le compilateur n'est pas encore téléchargé.
    string Tools() { return !File.Exists(exe) ? "absent" : File.Exists(Path.Combine(home, "installe.txt")) ? "pret" : "a-installer"; }
    public object Install() { return Job("install", new Dictionary<string, string>(), () => File.WriteAllText(Path.Combine(home, "installe.txt"), "1"), ""); }

    // Compile une copie du projet. Avec « target », l'envoie ensuite sur la carte.
    public object Compile(string project, string target)
    {
        if (Tools() != "pret" || target != "" && !Regex.IsMatch(target, @"^COM\d{1,3}\z")) throw new ArgumentException("outils ou port");
        PrivateHome();
        StopJob();
        foreach (var name in new[] { "projet", "sketch" }) if (Directory.Exists(Path.Combine(home, name))) Directory.Delete(Path.Combine(home, name), true);
        Copy(Path.Combine(project, "include"), Path.Combine(home, "projet", "include"));
        Copy(Path.Combine(project, "lib"), Path.Combine(home, "projet", "lib"));
        Copy(Path.Combine(project, "src"), Path.Combine(home, "sketch", "src"));
        File.WriteAllText(Path.Combine(home, "sketch", "sketch.ino"), "// Le programme est dans src.\n");
        if (target != "") SerialClose();
        Func<string, string> at = name => Path.Combine(home, name).Replace('\\', '/');
        return Job("compile", new Dictionary<string, string> { { "project", at("projet") }, { "sketch", at("sketch") }, { "build", at("build") }, { "port", target } }, null, target != "" ? "upload" : "");
    }
    static void Copy(string from, string to)
    {
        Directory.CreateDirectory(to);
        if (!Directory.Exists(from)) return;
        foreach (var file in Directory.GetFiles(from).Where(f => !Path.GetFileName(f).StartsWith("."))) File.Copy(file, Path.Combine(to, Path.GetFileName(file)));
        foreach (var folder in Directory.GetDirectories(from).Where(d => !Path.GetFileName(d).StartsWith("."))) Copy(folder, Path.Combine(to, Path.GetFileName(folder)));
    }
    object Job(string name, Dictionary<string, string> values, Action done, string then)
    {
        StopJob();
        PrivateHome();
        var index = Path.Combine(home, "package_dial_index.json");
        File.Copy(Path.Combine(app, @"bench\board\package_dial_index.json"), index, true);
        var json = new JavaScriptSerializer();
        File.WriteAllText(Path.Combine(home, "arduino-cli.yaml"), json.Serialize(new { // le JSON est aussi du YAML
            board_manager = new { additional_urls = new[] { new Uri(index).AbsoluteUri } },
            directories = new { data = Path.Combine(home, "data"), downloads = Path.Combine(home, "downloads"), user = Path.Combine(home, "user") },
            updater = new { enable_notification = false }, metrics = new { enabled = false } }), new UTF8Encoding(false));
        var every = json.Deserialize<Dictionary<string, string[][]>>(File.ReadAllText(Path.Combine(app, @"bench\board\commands.json")));
        var commands = every[name].Concat(then != "" ? every[then] : new string[0][])
            .Select(c => c.Select(part => values.Aggregate(part, (text, v) => text.Replace("{" + v.Key + "}", v.Value))).ToArray()).ToArray();
        var session = JobBox.Open();
        Task.Factory.StartNew(() => Run(session, commands, done), TaskCreationOptions.LongRunning);
        return new { session };
    }
    // Règle de Windows : un guillemet dans un paramètre s'écrit \".
    static string Quote(string part) { return "\"" + part.Replace("\"", "\\\"") + "\""; }
    void Run(string session, string[][] commands, Action done)
    {
        int code = 1;
        try
        {
            foreach (var command in commands)
            {
                var arguments = new[] { "--config-file", Path.Combine(home, "arduino-cli.yaml"), "--no-color" }.Concat(command).Select(Quote);
                var start = new ProcessStartInfo(exe, string.Join(" ", arguments)) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true,
                    RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8 };
                using (var current = Process.Start(start))
                {
                    process = current;
                    current.StandardInput.Close();
                    if (session != JobBox.Session) current.Kill();
                    DataReceivedEventHandler post = (s, e) => { if (e.Data != null) JobBox.Post(session, e.Data); };
                    current.OutputDataReceived += post;
                    current.ErrorDataReceived += post;
                    current.BeginOutputReadLine();
                    current.BeginErrorReadLine();
                    current.WaitForExit();
                    code = current.ExitCode;
                    process = null;
                }
                if (code != 0) break;
            }
            if (code == 0 && done != null) done();
        }
        catch (Exception error) { JobBox.Post(session, error.Message); code = 1; }
        JobBox.Post(session, "\0" + code); // dernière ligne : le résultat
        JobBox.Close(session);
    }
    public object StopJob()
    {
        var current = process;
        process = null;
        JobBox.Close(null);
        try
        {
            // arduino-cli lance d'autres programmes : on arrête toute la famille.
            if (current != null && !current.HasExited)
                using (var kill = Process.Start(new ProcessStartInfo("taskkill", "/PID " + current.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true })) kill.WaitForExit(5000);
        }
        catch (InvalidOperationException) { } // terminé entre-temps
        return new { ok = true };
    }
}
