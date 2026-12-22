"""Boîte aux lettres entre un programme qui parle et la page, qui vient lire. Même travail que desktop/Mailbox.cs."""
import threading
import uuid

WAIT_S = 20


class Mailbox:
    def __init__(self):
        self.session, self.messages, self.changed = "", [], threading.Condition()

    def open(self):
        """Commence une nouvelle session : l'ancienne est fermée."""
        with self.changed:
            self.session, self.messages = uuid.uuid4().hex, []
            self.changed.notify_all()
            return self.session

    def post(self, session, message):
        with self.changed:
            if session == self.session:
                self.messages.append(message)
                self.changed.notify_all()

    def close(self, session=None):
        with self.changed:
            if session in (None, self.session):
                self.session = ""
                self.changed.notify_all()

    def read(self, session):
        """Attend des messages, 20 secondes au plus. Les derniers messages restent lisibles après la fermeture."""
        with self.changed:
            mine = self.messages
            self.changed.wait_for(lambda: session != self.session or self.messages, WAIT_S)
            if session == self.session:
                messages, self.messages = self.messages, []
                return {"open": True, "messages": messages}
            last, mine[:] = mine[:], []
            return {"open": False, "messages": last}
