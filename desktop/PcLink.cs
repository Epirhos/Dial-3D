// Relie un logiciel du PC au port série du Dial simulé, par une adresse visible de ce PC seulement. Même travail que bench/pc_link.py.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading.Tasks;

// Messages lus par la page : « + » un logiciel arrive, « - » il part, sinon des octets en base64.
class PcLink : IDisposable
{
    const int FirstPort = 7777;
    readonly string app;
    readonly object gate = new object();
    public readonly Mailbox Box = new Mailbox();
    TcpListener server;
    TcpClient client;

    public PcLink(string app) { this.app = app; }
    public void Dispose() { Close(); }

    public object Open()
    {
        Close();
        TcpListener listening = null;
        int port = FirstPort;
        for (; ; port++)
        {
            listening = new TcpListener(IPAddress.Loopback, port) { ExclusiveAddressUse = true };
            try { listening.Start(); break; }
            catch (SocketException) { if (port == FirstPort + 9) throw new IOException("aucun port libre"); }
        }
        server = listening;
        var session = Box.Open();
        Task.Factory.StartNew(() => Accept(listening, session), TaskCreationOptions.LongRunning);
        return new { session, address = "socket://127.0.0.1:" + port, program = Path.Combine(app, "Dial3D-serie.exe") };
    }
    void Accept(TcpListener listening, string session)
    {
        while (true)
        {
            TcpClient next;
            try { next = listening.AcceptTcpClient(); } catch (Exception) { return; } // liaison fermée
            next.NoDelay = true;
            Drop(); // un port série n'a qu'un utilisateur à la fois
            lock (gate) client = next;
            Box.Post(session, "+");
            Task.Factory.StartNew(() => Listen(next, session), TaskCreationOptions.LongRunning);
        }
    }
    void Listen(TcpClient mine, string session)
    {
        try
        {
            var data = new byte[4096];
            for (int count; (count = mine.GetStream().Read(data, 0, data.Length)) > 0;) Box.Post(session, Convert.ToBase64String(data, 0, count));
        }
        catch (Exception) { } // logiciel fermé brusquement
        bool last;
        lock (gate) { last = client == mine; if (last) client = null; }
        mine.Close();
        if (last) Box.Post(session, "-");
    }
    public object Write(string session, string data)
    {
        TcpClient target;
        lock (gate) target = client;
        if (session != Box.Session || target == null) return new { ok = false };
        var bytes = Convert.FromBase64String(data);
        try { target.GetStream().Write(bytes, 0, bytes.Length); }
        catch (Exception error) { if (error is IOException || error is InvalidOperationException) return new { ok = false }; throw; }
        return new { ok = true };
    }
    // Raccroche : le logiciel sait alors que personne ne répondra.
    public object Drop()
    {
        TcpClient target;
        lock (gate) target = client;
        if (target != null) try { target.Client.Shutdown(SocketShutdown.Both); } catch (Exception) { } // déjà parti
        return new { ok = true };
    }
    public object Close()
    {
        var listening = server;
        server = null;
        if (listening != null) listening.Stop();
        Drop();
        Box.Close(null);
        return new { ok = true };
    }
}
