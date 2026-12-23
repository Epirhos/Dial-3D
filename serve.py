"""Serveur local : python serve.py [port], puis ouvrir l'adresse affichée. Ctrl + C pour arrêter.

C'est http.server, avec trois réglages :
- écoute sur 127.0.0.1 seulement, donc invisible depuis le réseau ;
- types de fichiers fixés ici, car Windows peut déclarer les .js en texte et bloquer les modules ;
- pas de cache, donc une modification est visible dès que l'on recharge la page.

Il ajoute les actions de la page, sous /api/ : projets, compilation, analyse du C et du C++.
"""
import json
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from bench.build import build
from bench.board import Board
from bench.clangd import Clangd
from bench.pc_link import PcLink
from bench.projects import Projects

ROOT = Path(__file__).resolve().parent
PROJECTS = Projects(ROOT / "firmware")
CLANGD = Clangd()
BOARD = Board()
LINK = PcLink()
MAX_BODY = 10_000_000
BUILD_LOCK = threading.Lock()


def platformio_folder(project):
    """Dossier qui contient src/ et lib/. Pour l'exercice, c'est firmware/."""
    return PROJECTS.work if project == "@cpp" else PROJECTS.existing(project)


def compile_project(project):
    folder = platformio_folder(project)
    with BUILD_LOCK:
        try:
            ok, messages = build(folder)
        except Exception as error:
            ok, messages = False, f"{type(error).__name__} : {error}"
    return {"ok": ok, "messages": messages}


ACTIONS = {
    "projects": PROJECTS.list, "open": PROJECTS.open, "create": PROJECTS.create, "rename": PROJECTS.rename, "delete": PROJECTS.delete,
    "save": PROJECTS.save, "move": PROJECTS.move, "remove": PROJECTS.remove,
    "keep": PROJECTS.keep, "versions": PROJECTS.versions, "version": PROJECTS.version, "restore": PROJECTS.restore,
    "build": compile_project,
    "lsp-start": lambda project: CLANGD.start(platformio_folder(project), PROJECTS.existing(project)), "lsp-send": CLANGD.send, "lsp-read": CLANGD.read,
    "ports": BOARD.ports, "serial-open": BOARD.serial_open, "serial-write": BOARD.serial_write, "serial-read": BOARD.serial_box.read, "serial-close": BOARD.serial_close,
    "link-open": LINK.open, "link-read": LINK.box.read, "link-write": LINK.write, "link-drop": LINK.drop, "link-close": LINK.close,
    "board-install": BOARD.install, "board-compile": lambda project, port="": BOARD.compile(platformio_folder(project), port), "board-read": BOARD.job_box.read, "board-stop": BOARD.stop_job,
}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = SimpleHTTPRequestHandler.extensions_map | {
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".json": "application/json",
        ".glb": "model/gltf-binary",
        ".svg": "image/svg+xml",
        ".wasm": "application/wasm",
    }

    def do_POST(self):
        # Ces deux contrôles empêchent un autre site ouvert dans le navigateur d'agir ici.
        port = self.server.server_address[1]
        trusted = self.headers.get("Host") in (f"127.0.0.1:{port}", f"localhost:{port}")
        action = ACTIONS.get(self.path.removeprefix("/api/"))
        if not action or not trusted or self.headers.get("X-Dial-Bench") != "1":
            self.send_error(404)
            return
        size = int(self.headers.get("Content-Length") or 0)
        if size > MAX_BODY:
            self.send_error(413)
            return
        try:
            request = json.loads(self.rfile.read(size))
            if not isinstance(request, dict) or not all(isinstance(v, str) for v in request.values()):
                raise ValueError("texte attendu")
            answer = action(**request)
        except (KeyError, TypeError, ValueError, OSError):  # demande mal formée ou fichier impossible à écrire
            self.send_error(400)
            return
        body = json.dumps(answer).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        # Exigés par le navigateur pour la mémoire partagée qui transmet les gestes à MicroPython.
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # la page demande une trentaine de fichiers d'un coup ; 5 par défaut, le reste est refusé


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    try:
        server = Server(("127.0.0.1", port), partial(Handler, directory=ROOT))
    except OSError:
        sys.exit(f"Le port {port} est déjà pris. Essaie : python serve.py {port + 1}")
    print(f"Dial 3D : http://127.0.0.1:{port}  (Ctrl + C pour arrêter)", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Serveur arrêté.")
    finally:
        CLANGD.stop()
        BOARD.stop_job()
        BOARD.serial_close()
        LINK.close()
