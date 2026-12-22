// Relie la page à clangd, qui analyse le C et le C++ pendant la frappe. Même travail que bench/clangd.py.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

class Clangd : IDisposable
{
    readonly string app, cache;
    readonly object sending = new object();
    public readonly Mailbox Box = new Mailbox();
    volatile Process process;

    public Clangd(string app, string cache) { this.app = app; this.cache = Path.Combine(cache, "clangd"); }
    public void Dispose() { Stop(); }

    // « includes » : dossiers d'en-têtes du projet. « code » : dossier montré dans l'éditeur.
    public object Start(string project, string code, IEnumerable<string> includes)
    {
        Stop();
        var exe = Path.Combine(app, "clangd", "clangd.exe");
        if (!File.Exists(exe)) return new { session = "", root = "" };
        Directory.CreateDirectory(cache);
        var flags = File.ReadAllLines(Path.Combine(app, "bench", "clangd_flags.txt")).Where(l => l != "")
            .Select(l => l.Replace("{compiler}", Path.Combine(app, "compiler")).Replace("{app}", app)).Concat(includes.Select(i => "-I" + i)).ToArray();
        // Deux exemples suffisent : clangd en déduit les options de chaque autre fichier.
        var commands = new[] { new[] { "main.cpp", "clang++" }, new[] { "main.c", "clang" } }.Select(c => {
            var file = Path.Combine(code, c[0]);
            return new { directory = project, file, arguments = new[] { c[1] }.Concat(flags).Concat(new[] { file }).ToArray() };
        });
        File.WriteAllText(Path.Combine(cache, "compile_commands.json"), new JavaScriptSerializer().Serialize(commands), new UTF8Encoding(false));
        var options = "\"--compile-commands-dir=" + cache + "\" \"--resource-dir=" + cache + "\" --background-index=false --pch-storage=memory --header-insertion=never --clang-tidy=false -j=2 --log=error";
        var started = Process.Start(new ProcessStartInfo(exe, options) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true });
        started.ErrorDataReceived += (s, e) => { };
        started.BeginErrorReadLine();
        process = started;
        var mine = Box.Open();
        Task.Factory.StartNew(() => Receive(started, mine), TaskCreationOptions.LongRunning);
        return new { session = mine, root = new Uri(code).AbsoluteUri };
    }
    void Stop()
    {
        var old = process;
        process = null;
        Box.Close(null);
        if (old != null) try { old.Kill(); old.WaitForExit(3000); } catch (InvalidOperationException) { } // déjà arrêté
    }
    void Receive(Process from, string mine)
    {
        try
        {
            var stream = from.StandardOutput.BaseStream;
            while (true)
            {
                var header = new StringBuilder();
                while (!header.ToString().EndsWith("\r\n\r\n"))
                {
                    int next = stream.ReadByte();
                    if (next < 0) throw new EndOfStreamException();
                    header.Append((char)next);
                }
                var data = new byte[int.Parse(header.ToString().Split(':')[1].Trim())];
                for (int done = 0; done < data.Length;)
                {
                    int count = stream.Read(data, done, data.Length - done);
                    if (count == 0) throw new EndOfStreamException();
                    done += count;
                }
                Box.Post(mine, Encoding.UTF8.GetString(data));
            }
        }
        catch (Exception) { Box.Close(mine); } // clangd s'est arrêté
    }
    public object Send(string to, string message)
    {
        var target = process;
        if (to != Box.Session || target == null) return new { ok = false };
        var data = Encoding.UTF8.GetBytes(message);
        var header = Encoding.ASCII.GetBytes("Content-Length: " + data.Length + "\r\n\r\n");
        try
        {
            lock (sending)
            {
                var stream = target.StandardInput.BaseStream;
                stream.Write(header, 0, header.Length);
                stream.Write(data, 0, data.Length);
                stream.Flush();
            }
        }
        catch (IOException) { return new { ok = false }; }
        return new { ok = true };
    }
}
