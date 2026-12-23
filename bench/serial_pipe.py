"""Relie l'entrée et la sortie standard au Dial simulé. Même travail que desktop/pipe/SerialPipe.cs.

Pour un logiciel qui lance un programme et dialogue avec lui. L'adresse vient de « Relier un logiciel du PC ».
"""
import os
import socket
import sys
import threading
import time

QUIET_S, LAST_S = 0.5, 3  # après la fin de l'entrée : silence attendu, et durée maximale


def main():
    try:
        link = socket.create_connection(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 7777), 3)
    except OSError:
        sys.exit("Dial 3D n'attend aucun logiciel. Dans « Programmer », active « Relier un logiciel du PC ».")
    link.settimeout(None)

    def speak():
        while data := os.read(0, 4096):
            link.sendall(data)
            heard[0] = time.monotonic()
        end = time.monotonic() + LAST_S
        while time.monotonic() < end and time.monotonic() - heard[0] < QUIET_S:
            time.sleep(0.05)
        os._exit(0)

    heard = [time.monotonic()]
    threading.Thread(target=speak, daemon=True).start()
    try:
        while data := link.recv(4096):
            heard[0] = time.monotonic()
            os.write(1, data)
    except OSError:
        pass
    os._exit(0)  # le Dial a raccroché ; la lecture du clavier peut rester en attente


if __name__ == "__main__":
    main()
