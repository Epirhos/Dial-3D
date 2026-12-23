"""Relie un logiciel du PC au port série du Dial simulé, par une adresse visible de ce PC seulement. Même travail que desktop/PcLink.cs."""
import base64
import socket
import threading

from bench.build import ROOT
from bench.mailbox import Mailbox

FIRST_PORT = 7777


class PcLink:
    """Messages lus par la page : « + » un logiciel arrive, « - » il part, sinon des octets en base64."""

    def __init__(self):
        self.box, self.server, self.client, self.lock = Mailbox(), None, None, threading.Lock()

    def open(self):
        self.close()
        for port in range(FIRST_PORT, FIRST_PORT + 10):
            try:
                server = socket.create_server(("127.0.0.1", port))
                break
            except OSError:
                continue
        else:
            raise OSError("aucun port libre")
        self.server, session = server, self.box.open()
        threading.Thread(target=self.accept, args=(server, session), daemon=True).start()
        return {"session": session, "address": f"socket://127.0.0.1:{port}", "program": str(ROOT / "bench" / "serial_pipe.cmd")}

    def accept(self, server, session):
        while True:
            try:
                client, _ = server.accept()
            except OSError:  # liaison fermée
                return
            self.drop()  # un port série n'a qu'un utilisateur à la fois
            with self.lock:
                self.client = client
            self.box.post(session, "+")
            threading.Thread(target=self.listen, args=(client, session), daemon=True).start()

    def listen(self, client, session):
        try:
            while data := client.recv(4096):
                self.box.post(session, base64.b64encode(data).decode())
        except OSError:
            pass
        with self.lock:
            last = self.client is client
            if last:
                self.client = None
        client.close()
        if last:
            self.box.post(session, "-")

    def write(self, session, data):
        with self.lock:
            client = self.client
        if session != self.box.session or not client:
            return {"ok": False}
        try:
            client.sendall(base64.b64decode(data, validate=True))
        except OSError:
            return {"ok": False}
        return {"ok": True}

    def drop(self):
        """Raccroche : le logiciel sait alors que personne ne répondra."""
        with self.lock:
            client = self.client
        if client:
            try:
                client.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
        return {"ok": True}

    def close(self):
        server, self.server = self.server, None
        if server:
            server.close()
        self.drop()
        self.box.close()
        return {"ok": True}
