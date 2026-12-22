// Projets de l'étudiant. Mêmes règles que bench/projects.py : la page donne un nom et un chemin relatif, vérifiés ici.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

class Projects
{
    const int MaxFile = 1000000, MaxFiles = 300, MaxDepth = 6;
    static readonly Regex Name = new Regex(@"^[^\W_][\w \-]{0,39}\z");
    static readonly Regex Part = new Regex(@"^\w[\w .\-]{0,59}\z");
    static readonly Regex Reserved = new Regex(@"^(con|prn|aux|nul|com\d|lpt\d|corbeille)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    static readonly HashSet<string> TextFiles = new HashSet<string> { ".c", ".cpp", ".cc", ".h", ".hpp", ".py", ".json", ".csv", ".txt", ".md", ".ini" };
    static readonly Dictionary<string, string[]> Exercise = new Dictionary<string, string[]> { { "@python", new[] { "micropython", "python" } }, { "@cpp", new[] { "src", "cpp" } } };
    static readonly UTF8Encoding Strict = new UTF8Encoding(false, true), Plain = new UTF8Encoding(false);
    static readonly object Ok = new { ok = true }, No = new { ok = false };
    readonly string work, folder;

    public Projects(string work) { this.work = work; folder = Path.Combine(work, "projets"); }
    static JavaScriptSerializer Json { get { return new JavaScriptSerializer { MaxJsonLength = int.MaxValue }; } }

    // ---------- Noms et chemins ----------
    string Root(string project)
    {
        if (Exercise.ContainsKey(project)) return Path.Combine(work, Exercise[project][0]);
        if (!Name.IsMatch(project) || project != project.Trim() || Reserved.IsMatch(project)) throw new ArgumentException("nom refusé");
        return Path.Combine(folder, project);
    }
    public string Existing(string project)
    {
        var root = Root(project);
        if (!Directory.Exists(root)) throw new DirectoryNotFoundException(project);
        return root;
    }
    // Dossier qui contient src et lib. Pour l'exercice, c'est le dossier de travail.
    public string PlatformIO(string project) { return project == "@cpp" ? work : Existing(project); }

    static string FileIn(string root, string path)
    {
        var parts = path.Split('/');
        if (parts.Length > MaxDepth) throw new ArgumentException("fichier refusé");
        foreach (var part in parts)
            if (!Part.IsMatch(part) || part.EndsWith(" ") || part.EndsWith(".") || Reserved.IsMatch(part.Split('.')[0].Trim())) throw new ArgumentException("fichier refusé");
        if (!TextFiles.Contains(Path.GetExtension(path).ToLowerInvariant())) throw new ArgumentException("fichier refusé");
        var target = root;
        foreach (var part in parts)
        {
            target = Path.Combine(target, part);
            // Un raccourci Windows (jonction ou lien) peut mener hors du projet.
            if ((Directory.Exists(target) || File.Exists(target)) && (File.GetAttributes(target) & FileAttributes.ReparsePoint) != 0) throw new ArgumentException("fichier refusé");
        }
        return target;
    }

    // ---------- Projets ----------
    public object List()
    {
        AdoptPrograms();
        var projects = Directory.GetDirectories(folder).Select(Path.GetFileName).Where(n => Name.IsMatch(n) && !Reserved.IsMatch(n))
            .OrderBy(n => n, StringComparer.CurrentCultureIgnoreCase)
            .Select(n => { var info = Info(Path.Combine(folder, n)); return new { name = n, language = info[0], kind = info[1] }; });
        return new { projects = projects.Where(p => p.language != "").ToArray() };
    }
    // Langage et usage. Un dossier déposé à la main est reconnu à ses fichiers.
    static string[] Info(string root)
    {
        try
        {
            var saved = Json.Deserialize<Dictionary<string, string>>(File.ReadAllText(Path.Combine(root, ".dial", "projet.json")));
            if ((saved["language"] == "python" || saved["language"] == "cpp") && (saved["kind"] == "cours" || saved["kind"] == "personnel")) return new[] { saved["language"], saved["kind"] };
        }
        catch (Exception error) { if (!(error is IOException || error is ArgumentException || error is InvalidOperationException || error is KeyNotFoundException || error is UnauthorizedAccessException || error is NullReferenceException)) throw; }
        bool isCpp = File.Exists(Path.Combine(root, "platformio.ini")) || Directory.Exists(Path.Combine(root, "src"));
        return new[] { isCpp ? "cpp" : File.Exists(Path.Combine(root, "main.py")) ? "python" : "", "personnel" };
    }
    public object Open(string project)
    {
        var root = Existing(project);
        var info = Exercise.ContainsKey(project) ? new[] { Exercise[project][1], "cours" } : Info(root);
        var skipped = new List<string>();
        return new { language = info[0], kind = info[1], files = Read(root, skipped), skipped };
    }
    static Dictionary<string, string> Read(string root, List<string> skipped)
    {
        var files = new Dictionary<string, string>();
        foreach (var path in Visible(root).OrderBy(p => p, StringComparer.OrdinalIgnoreCase))
        {
            var name = path.Substring(root.Length + 1).Replace('\\', '/');
            try
            {
                FileIn(root, name);
                if (files.Count >= MaxFiles || new FileInfo(path).Length > MaxFile) throw new ArgumentException("trop gros");
                files[name] = Strict.GetString(File.ReadAllBytes(path)).Replace("\r\n", "\n");
            }
            catch (ArgumentException) { skipped.Add(name); } // comprend le texte illisible en UTF-8
        }
        return files;
    }
    static IEnumerable<string> Visible(string root)
    {
        return Directory.GetFiles(root).Where(f => !Path.GetFileName(f).StartsWith("."))
            .Concat(Directory.GetDirectories(root).Where(d => !Path.GetFileName(d).StartsWith(".") && (File.GetAttributes(d) & FileAttributes.ReparsePoint) == 0).SelectMany(Visible));
    }
    // « files » : {chemin: texte} en JSON. Un projet existant n'est jamais remplacé.
    public object Create(string project, string language, string kind, string files)
    {
        var root = Root(project);
        var texts = Json.Deserialize<Dictionary<string, string>>(files);
        if (Exercise.ContainsKey(project) || language != "python" && language != "cpp" || kind != "cours" && kind != "personnel" || texts.Count > MaxFiles) throw new ArgumentException("projet refusé");
        var targets = texts.ToDictionary(f => FileIn(root, f.Key), f => f.Value ?? "");
        if (Directory.Exists(root)) return No;
        foreach (var target in targets) Write(target.Key, target.Value);
        Write(Path.Combine(root, ".dial", "projet.json"), Json.Serialize(new { language, kind }));
        return Ok;
    }
    public object Rename(string project, string to)
    {
        string root = Existing(project), target = Root(to);
        bool sameName = string.Equals(project, to, StringComparison.OrdinalIgnoreCase);
        if (Exercise.ContainsKey(project) || Exercise.ContainsKey(to) || Directory.Exists(target) && !sameName) return No;
        if (project == to) return Ok;
        if (sameName) { Directory.Move(root, root + ".tmp"); root += ".tmp"; } // .NET refuse de ne changer que la casse
        Directory.Move(root, target);
        return Ok;
    }
    // Rien n'est détruit : le dossier va dans projets\corbeille.
    public object Delete(string project)
    {
        var root = Existing(project);
        if (Exercise.ContainsKey(project)) return No;
        Discard(root, Path.Combine(folder, "corbeille", project));
        return Ok;
    }

    // ---------- Fichiers ----------
    // « before » : texte attendu sur le disque. S'il a changé ailleurs, rien n'est écrit et « disk » le contient.
    public object Save(string project, string path, string text, string before)
    {
        var target = FileIn(Existing(project), path);
        var disk = File.Exists(target) ? Plain.GetString(File.ReadAllBytes(target)).Replace("\r\n", "\n") : null;
        if (before == null && disk != null) return No;
        if (disk != null && disk != before && disk != text) return new { ok = false, disk };
        if (disk != text) Write(target, text);
        return Ok;
    }
    public object Move(string project, string path, string to)
    {
        var root = Existing(project);
        string source = FileIn(root, path), target = FileIn(root, to);
        if (File.Exists(target) && !string.Equals(path, to, StringComparison.OrdinalIgnoreCase)) return No;
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        File.Move(source, target);
        Prune(Path.GetDirectoryName(source), root);
        return Ok;
    }
    public object Remove(string project, string path)
    {
        var root = Existing(project);
        var source = FileIn(root, path);
        Discard(source, Path.Combine(root, ".dial", "corbeille", Path.GetFileName(source)));
        Prune(Path.GetDirectoryName(source), root);
        return Ok;
    }

    // ---------- Versions : une copie des textes, dans .dial\versions ----------
    public object Keep(string project, string label)
    {
        var root = Existing(project);
        var stamp = DateTime.Now.ToString("yyyy-MM-dd HH-mm-ss-ffffff", System.Globalization.CultureInfo.InvariantCulture);
        Write(Path.Combine(root, ".dial", "versions", stamp + ".json"), Json.Serialize(new { label = label.Substring(0, Math.Min(80, label.Length)), files = Read(root, new List<string>()) }));
        return Ok;
    }
    class Saved { public string label { get; set; } public Dictionary<string, string> files { get; set; } }
    Saved ReadVersion(string project, string version)
    {
        if (!Regex.IsMatch(version, @"^[0-9 \-]{26}\z")) throw new ArgumentException("version refusée");
        return Json.Deserialize<Saved>(File.ReadAllText(Path.Combine(Existing(project), ".dial", "versions", version + ".json")));
    }
    public object Versions(string project)
    {
        var versions = Path.Combine(Existing(project), ".dial", "versions");
        var ids = Directory.Exists(versions) ? Directory.GetFiles(versions, "*.json").Select(Path.GetFileNameWithoutExtension) : new string[0];
        return new { versions = ids.OrderByDescending(id => id, StringComparer.Ordinal).Select(id => new { id, ReadVersion(project, id).label }).ToArray() };
    }
    public object Version(string project, string version) { return new { ReadVersion(project, version).files }; }
    // Revient à une version. L'état actuel est gardé d'abord : ce retour s'annule aussi.
    public object Restore(string project, string version)
    {
        var root = Existing(project);
        var files = ReadVersion(project, version).files;
        var targets = files.ToDictionary(f => FileIn(root, f.Key), f => f.Value);
        Keep(project, "Avant le retour à une version");
        foreach (var path in Read(root, new List<string>()).Keys.Where(p => !files.ContainsKey(p))) Remove(project, path);
        foreach (var target in targets) Write(target.Key, target.Value);
        return Ok;
    }

    // ---------- Programmes de l'ancienne version ----------
    // Copie chaque ancien programme dans un projet, une seule fois. L'original reste à sa place.
    void AdoptPrograms()
    {
        Directory.CreateDirectory(folder);
        string old = Path.Combine(work, "programmes"), listFile = Path.Combine(folder, "programmes-repris.txt");
        if (!Directory.Exists(old)) return;
        var done = File.Exists(listFile) ? File.ReadAllLines(listFile) : new string[0];
        foreach (var source in Directory.GetFiles(old).Where(f => f.EndsWith(".cpp") || f.EndsWith(".py")).OrderBy(f => f, StringComparer.Ordinal).Where(f => !done.Contains(Path.GetFileName(f))))
        {
            bool python = source.EndsWith(".py");
            var stem = Path.GetFileNameWithoutExtension(source);
            Func<int, string> cut = n => stem.Substring(0, Math.Min(n, stem.Length));
            var names = new[] { stem, cut(29) + (python ? " Python" : " C") }.Concat(Enumerable.Range(2, 98).Select(n => cut(34) + " " + n));
            var files = Json.Serialize(new Dictionary<string, string> { { python ? "main.py" : "src/main.cpp", Plain.GetString(File.ReadAllBytes(source)) } });
            if (names.Any(name => Create(name, python ? "python" : "cpp", "personnel", files) == Ok)) File.AppendAllText(listFile, Path.GetFileName(source) + "\n", Plain);
        }
    }

    static void Write(string target, string text)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        File.WriteAllText(target + ".tmp", text, Plain);
        if (File.Exists(target)) File.Replace(target + ".tmp", target, null); else File.Move(target + ".tmp", target);
    }
    static void Discard(string source, string target)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        var free = target;
        for (int number = 2; File.Exists(free) || Directory.Exists(free); number++)
            free = Path.Combine(Path.GetDirectoryName(target), Path.GetFileNameWithoutExtension(target) + " (" + number + ")" + Path.GetExtension(target));
        if (Directory.Exists(source)) Directory.Move(source, free); else File.Move(source, free);
    }
    // Retire les dossiers devenus vides.
    static void Prune(string directory, string root)
    {
        for (; directory != root && !Directory.EnumerateFileSystemEntries(directory).Any(); directory = Path.GetDirectoryName(directory)) Directory.Delete(directory);
    }
}
