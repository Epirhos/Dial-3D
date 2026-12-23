// Relie l'entrée et la sortie standard au Dial simulé. Même travail que bench/serial_pipe.py.
// Pour un logiciel qui lance un programme et dialogue avec lui.
using System;
using System.IO;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;

[assembly: AssemblyTitle("Dial 3D, liaison série")]
[assembly: AssemblyProduct("Dial 3D")]

static class SerialPipe
{
    const int QuietMs = 500, LastMs = 3000; // après la fin de l'entrée : silence attendu, et durée maximale
    static int heard;

    static int Main(string[] args)
    {
        var client = new TcpClient();
        try { client.Connect("127.0.0.1", args.Length > 0 ? int.Parse(args[0]) : 7777); }
        catch (SocketException)
        {
            Console.Error.WriteLine("Dial 3D n'attend aucun logiciel. Dans « Programmer », active « Relier un logiciel du PC ».");
            return 1;
        }
        client.NoDelay = true;
        var link = client.GetStream();
        Stream input = Console.OpenStandardInput(), output = Console.OpenStandardOutput();
        heard = Environment.TickCount;
        new Thread(() =>
        {
            try { Copy(input, link); } catch (IOException) { }
            int end = Environment.TickCount;
            while (Environment.TickCount - end < LastMs && Environment.TickCount - heard < QuietMs) Thread.Sleep(50);
            Environment.Exit(0);
        }) { IsBackground = true }.Start();
        try { Copy(link, output); } catch (IOException) { }
        return 0; // le Dial a raccroché
    }
    static void Copy(Stream from, Stream to)
    {
        var data = new byte[4096];
        for (int count; (count = from.Read(data, 0, data.Length)) > 0;)
        {
            heard = Environment.TickCount;
            to.Write(data, 0, count);
            to.Flush();
        }
    }
}
