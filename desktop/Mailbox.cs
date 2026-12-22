// Boîte aux lettres entre un programme qui parle et la page, qui vient lire. Même travail que bench/mailbox.py.
using System;
using System.Collections.Generic;
using System.Threading;

class Mailbox
{
    const int WaitMs = 20000;
    readonly object gate = new object();
    List<string> messages = new List<string>();
    public string Session { get; private set; }

    public Mailbox() { Session = ""; }
    // Commence une nouvelle session : l'ancienne est fermée.
    public string Open()
    {
        lock (gate)
        {
            Session = Guid.NewGuid().ToString("N");
            messages = new List<string>();
            Monitor.PulseAll(gate);
            return Session;
        }
    }
    public void Post(string session, string message)
    {
        lock (gate) if (session == Session) { messages.Add(message); Monitor.PulseAll(gate); }
    }
    public void Close(string session)
    {
        lock (gate) if (session == null || session == Session) { Session = ""; Monitor.PulseAll(gate); }
    }
    // Attend des messages, 20 secondes au plus. Les derniers messages restent lisibles après la fermeture.
    public object Read(string session)
    {
        lock (gate)
        {
            var mine = messages;
            var end = DateTime.UtcNow.AddMilliseconds(WaitMs);
            while (session == Session && messages.Count == 0)
            {
                var left = end - DateTime.UtcNow;
                if (left <= TimeSpan.Zero || !Monitor.Wait(gate, left)) break;
            }
            bool open = session == Session;
            var taken = (open ? messages : mine).ToArray();
            if (open) messages = new List<string>(); else mine.Clear();
            return new { open, messages = taken };
        }
    }
}
