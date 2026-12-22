"""La vraie carte : ports série, puis compilation et envoi avec arduino-cli. Même travail que desktop/Board.cs."""
import base64
import json
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path

from bench.build import ROOT, TOOLS
from bench.mailbox import Mailbox

EXE = TOOLS / "arduino-cli" / "arduino-cli.exe"
HOME = ROOT / "build" / "carte"  # sans accent : l'assembleur d'Espressif ne les accepte pas
ESPRESSIF = 0x303A  # le Dial se présente avec ce numéro USB
PORT = re.compile(r"COM\d{1,3}")
sys.path.append(str(TOOLS / "serial"))


class Board:
    def __init__(self):
        self.port, self.process = None, None
        self.serial_box, self.job_box = Mailbox(), Mailbox()

    def ports(self):
        try:
            from serial.tools import list_ports
        except ImportError:
            return {"ports": [], "tools": self.tools()}
        found = [{"name": p.device, "label": p.description, "dial": p.vid == ESPRESSIF} for p in list_ports.comports()]
        return {"ports": sorted(found, key=lambda p: (not p["dial"], p["name"])), "tools": self.tools()}

    # ---------- Port série ----------
    def serial_open(self, port):
        import serial
        self.serial_close()
        chosen = next((p for p in self.ports()["ports"] if p["name"] == port), None)
        if not chosen:
            raise ValueError("port inconnu")
        link = serial.Serial(baudrate=115200, timeout=0.1, write_timeout=5)
        link.port, link.dtr, link.rts = port, chosen["dial"], chosen["dial"]  # sur une autre carte, ces lignes la redémarreraient
        link.open()
        self.port, session = link, self.serial_box.open()
        threading.Thread(target=self.listen, args=(link, session), daemon=True).start()
        return {"session": session}

    def listen(self, link, session):
        try:
            while self.port is link:
                data = link.read(max(1, link.in_waiting))
                if data:
                    self.serial_box.post(session, base64.b64encode(data).decode())
        except Exception:  # carte débranchée
            pass
        self.serial_box.close(session)

    def serial_write(self, session, data):
        if session != self.serial_box.session or not self.port:
            return {"ok": False}
        self.port.write(base64.b64decode(data, validate=True))
        return {"ok": True}

    def serial_close(self):
        link, self.port = self.port, None
        self.serial_box.close()
        if link:
            link.close()
        return {"ok": True}

    # ---------- Outils C et C++ ----------
    def tools(self):
        """« absent » : arduino-cli manque. « a-installer » : le compilateur n'est pas encore téléchargé."""
        if not EXE.exists():
            return "absent"
        return "pret" if (HOME / "installe.txt").exists() else "a-installer"

    def install(self):
        return self.job("install", {}, lambda: (HOME / "installe.txt").write_text("1"))

    def compile(self, project, port=""):
        """Compile une copie du projet. Avec « port », l'envoie ensuite sur la carte."""
        if self.tools() != "pret" or (port and not PORT.fullmatch(port)):
            raise ValueError("outils ou port")
        self.stop_job()
        for name in ("projet", "sketch"):
            shutil.rmtree(HOME / name, ignore_errors=True)
        ignore = shutil.ignore_patterns(".*")
        for source, target in (("include", "projet/include"), ("lib", "projet/lib"), ("src", "sketch/src")):
            if (project / source).is_dir():
                shutil.copytree(project / source, HOME / target, ignore=ignore)
            else:
                (HOME / target).mkdir(parents=True)
        (HOME / "sketch" / "sketch.ino").write_text("// Le programme est dans src.\n")
        if port:
            self.serial_close()
        names = {"project": "projet", "sketch": "sketch", "build": "build"}
        values = {key: (HOME / name).as_posix() for key, name in names.items()} | {"port": port}
        return self.job("compile", values, None, "upload" if port else "")

    def job(self, name, values, done, then=""):
        self.stop_job()
        HOME.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / "bench" / "board" / "package_dial_index.json", HOME)
        config = {
            "board_manager": {"additional_urls": [(HOME / "package_dial_index.json").as_uri()]},
            "directories": {name: str(HOME / name) for name in ("data", "downloads", "user")},
            "updater": {"enable_notification": False}, "metrics": {"enabled": False},
        }
        (HOME / "arduino-cli.yaml").write_text(json.dumps(config), "utf-8")  # le JSON est aussi du YAML
        every = json.loads((ROOT / "bench" / "board" / "commands.json").read_text("utf-8"))
        commands = every[name] + (every[then] if then else [])
        for key, value in values.items():
            commands = [[part.replace("{%s}" % key, value) for part in command] for command in commands]
        session = self.job_box.open()
        threading.Thread(target=self.run, args=(session, commands, done), daemon=True).start()
        return {"session": session}

    def run(self, session, commands, done):
        code = 1
        try:
            for command in commands:
                process = subprocess.Popen(
                    [str(EXE), "--config-file", str(HOME / "arduino-cli.yaml"), "--no-color", *command],
                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace",
                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                )
                self.process = process
                if session != self.job_box.session:
                    process.kill()
                for line in process.stdout:
                    self.job_box.post(session, line.rstrip("\r\n"))
                code = process.wait()
                if code:
                    break
            if not code and done:
                done()
        except OSError as error:
            self.job_box.post(session, str(error))
        self.job_box.post(session, f"\x00{code}")  # dernière ligne : le résultat
        self.job_box.close(session)

    def stop_job(self):
        process, self.process = self.process, None
        self.job_box.close()
        if process and process.poll() is None:
            # arduino-cli lance d'autres programmes : on arrête toute la famille.
            subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True)
            process.wait()
        return {"ok": True}
