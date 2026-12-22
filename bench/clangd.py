"""Relie la page à clangd, qui analyse le C et le C++ pendant la frappe. Même travail que desktop/Clangd.cs.

La page parle le protocole LSP. Ici, on ne fait que transporter ses messages, sans les lire.
"""
import json
import subprocess
import threading

from bench.build import ROOT, TOOLS, layout
from bench.mailbox import Mailbox

EXE = TOOLS / "clangd" / "clangd.exe"
CACHE = ROOT / "build" / "clangd"


class Clangd:
    def __init__(self):
        self.process, self.box, self.sending = None, Mailbox(), threading.Lock()

    def start(self, project, code):
        """« project » : dossier PlatformIO. « code » : dossier montré dans l'éditeur."""
        self.stop()
        if not EXE.exists():
            return {"session": "", "root": ""}
        CACHE.mkdir(parents=True, exist_ok=True)
        flags = (ROOT / "bench" / "clangd_flags.txt").read_text().split("\n")[:-1]
        flags = [f.replace("{compiler}", (TOOLS / "ziglang").as_posix()).replace("{app}", ROOT.as_posix()) for f in flags]
        flags += [f"-I{p.as_posix()}" for p in layout(project)[1]]
        # Deux exemples suffisent : clangd en déduit les options de chaque autre fichier.
        commands = [{"directory": str(project), "file": str(code / name), "arguments": [tool, *flags, str(code / name)]}
                    for name, tool in (("main.cpp", "clang++"), ("main.c", "clang"))]
        (CACHE / "compile_commands.json").write_text(json.dumps(commands), "utf-8")
        process = subprocess.Popen(
            [str(EXE), f"--compile-commands-dir={CACHE}", f"--resource-dir={CACHE}", "--background-index=false", "--pch-storage=memory",
             "--header-insertion=never", "--clang-tidy=false", "-j=2", "--log=error"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        self.process, session = process, self.box.open()
        threading.Thread(target=self.receive, args=(process, session), daemon=True).start()
        return {"session": session, "root": code.resolve().as_uri()}

    def stop(self):
        process, self.process = self.process, None
        self.box.close()
        if process:
            process.kill()
            process.wait()

    def receive(self, process, session):
        while header := process.stdout.readline():
            process.stdout.readline()
            self.box.post(session, process.stdout.read(int(header.split(b":")[1])).decode())
        self.box.close(session)  # clangd s'est arrêté

    def send(self, session, message):
        process = self.process
        if session != self.box.session or not process:
            return {"ok": False}
        data = message.encode()
        with self.sending:
            process.stdin.write(b"Content-Length: %d\r\n\r\n%s" % (len(data), data))
            process.stdin.flush()
        return {"ok": True}

    def read(self, session):
        return self.box.read(session)
