"""Projets de l'étudiant : un dossier par projet, au format PlatformIO pour le C et le C++.

Même travail que desktop/Projects.cs. La page donne un nom de projet et un chemin relatif, tous deux vérifiés ici.
Deux projets fixes, « @python » et « @cpp », désignent l'exercice.
"""
import json
import re
import shutil
from datetime import datetime
from pathlib import Path

NAME = re.compile(r"[^\W_][\w \-]{0,39}")  # lettres, chiffres, espace, _ et -
PART = re.compile(r"\w[\w .\-]{0,59}")
RESERVED = re.compile(r"(con|prn|aux|nul|com\d|lpt\d|corbeille)", re.IGNORECASE)
TEXT_FILES = {".c", ".cpp", ".cc", ".h", ".hpp", ".py", ".json", ".csv", ".txt", ".md", ".ini"}
EXERCISE = {"@python": ("micropython", "python"), "@cpp": ("src", "cpp")}
MAX_FILE, MAX_FILES, MAX_DEPTH = 1_000_000, 300, 6
OK, NO = {"ok": True}, {"ok": False}


class Projects:
    def __init__(self, work):
        self.work = Path(work)  # firmware/
        self.folder = self.work / "projets"

    # ---------- Noms et chemins ----------
    def root(self, project):
        if project in EXERCISE:
            return self.work / EXERCISE[project][0]
        if not NAME.fullmatch(project) or project != project.strip() or RESERVED.fullmatch(project):
            raise ValueError("nom refusé")
        return self.folder / project

    def existing(self, project):
        root = self.root(project)
        if not root.is_dir():
            raise FileNotFoundError(project)
        return root

    def file(self, root, path):
        parts = path.split("/")
        if len(parts) > MAX_DEPTH or Path(path).suffix.lower() not in TEXT_FILES:
            raise ValueError("fichier refusé")
        for part in parts:
            if not PART.fullmatch(part) or part[-1] in " ." or RESERVED.fullmatch(part.split(".")[0].strip()):
                raise ValueError("fichier refusé")
        target = root.joinpath(*parts)
        if not target.resolve().is_relative_to(root.resolve()):  # un raccourci Windows peut mener ailleurs
            raise ValueError("fichier refusé")
        return target

    # ---------- Projets ----------
    def list(self):
        self.adopt_programs()
        found = [p for p in self.folder.iterdir() if p.is_dir() and NAME.fullmatch(p.name) and not RESERVED.fullmatch(p.name)]
        projects = [{"name": p.name} | self.info(p) for p in sorted(found, key=lambda p: p.name.lower())]
        return {"projects": [p for p in projects if p["language"]]}

    def info(self, root):
        """Langage et usage. Un dossier déposé à la main est reconnu à ses fichiers."""
        try:
            saved = json.loads((root / ".dial" / "projet.json").read_text("utf-8"))
            if saved["language"] in ("python", "cpp") and saved["kind"] in ("cours", "personnel"):
                return {"language": saved["language"], "kind": saved["kind"]}
        except (OSError, ValueError, KeyError, TypeError):
            pass
        is_cpp = (root / "platformio.ini").exists() or (root / "src").is_dir()
        return {"language": "cpp" if is_cpp else "python" if (root / "main.py").exists() else "", "kind": "personnel"}

    def open(self, project):
        root = self.existing(project)
        info = {"language": EXERCISE[project][1], "kind": "cours"} if project in EXERCISE else self.info(root)
        files, skipped = self.read(root)
        return info | {"files": files, "skipped": skipped}

    def read(self, root):
        files, skipped = {}, []
        for path in sorted(root.rglob("*")):
            relative = path.relative_to(root)
            if any(part.startswith(".") for part in relative.parts) or not path.is_file():
                continue
            name = relative.as_posix()
            try:
                self.file(root, name)
                if len(files) >= MAX_FILES or path.stat().st_size > MAX_FILE:
                    raise ValueError("trop gros")
                files[name] = path.read_bytes().decode().replace("\r\n", "\n")
            except ValueError:  # comprend le texte illisible en UTF-8
                skipped.append(name)
        return files, skipped

    def create(self, project, language, kind, files):
        """« files » : {chemin: texte} en JSON. Un projet existant n'est jamais remplacé."""
        root, files = self.root(project), json.loads(files)
        if project in EXERCISE or language not in ("python", "cpp") or kind not in ("cours", "personnel") or len(files) > MAX_FILES:
            raise ValueError("projet refusé")
        targets = [(self.file(root, path), text) for path, text in files.items() if isinstance(text, str)]
        if root.exists():
            return NO
        for target, text in targets:
            write(target, text)
        write(root / ".dial" / "projet.json", json.dumps({"language": language, "kind": kind}))
        return OK

    def rename(self, project, to):
        root, target = self.existing(project), self.root(to)
        if project in EXERCISE or to in EXERCISE or (target.exists() and project.lower() != to.lower()):
            return NO
        root.rename(target)
        return OK

    def delete(self, project):
        """Rien n'est détruit : le dossier va dans projets/corbeille."""
        root = self.existing(project)
        if project in EXERCISE:
            return NO
        discard(root, self.folder / "corbeille" / project)
        return OK

    # ---------- Fichiers ----------
    def save(self, project, path, text, before=None):
        """« before » : texte attendu sur le disque. S'il a changé ailleurs, rien n'est écrit et « disk » le contient."""
        target = self.file(self.existing(project), path)
        disk = target.read_bytes().decode(errors="replace").replace("\r\n", "\n") if target.exists() else None
        if before is None and disk is not None:
            return NO
        if disk is not None and disk not in (before, text):
            return {"ok": False, "disk": disk}
        if disk != text:
            write(target, text)
        return OK

    def move(self, project, path, to):
        root = self.existing(project)
        source, target = self.file(root, path), self.file(root, to)
        if target.exists() and path.lower() != to.lower():
            return NO
        target.parent.mkdir(parents=True, exist_ok=True)
        source.rename(target)
        prune(source.parent, root)
        return OK

    def remove(self, project, path):
        root = self.existing(project)
        source = self.file(root, path)
        discard(source, root / ".dial" / "corbeille" / source.name)
        prune(source.parent, root)
        return OK

    # ---------- Versions : une copie des textes, dans .dial/versions ----------
    def keep(self, project, label):
        root = self.existing(project)
        stamp = datetime.now().strftime("%Y-%m-%d %H-%M-%S-%f")
        write(root / ".dial" / "versions" / f"{stamp}.json", json.dumps({"label": label[:80], "files": self.read(root)[0]}, ensure_ascii=False))
        return OK

    def version_file(self, project, version):
        if not re.fullmatch(r"[0-9 \-]{26}", version):
            raise ValueError("version refusée")
        return self.existing(project) / ".dial" / "versions" / f"{version}.json"

    def versions(self, project):
        folder = self.existing(project) / ".dial" / "versions"
        return {"versions": [{"id": p.stem, "label": json.loads(p.read_text("utf-8"))["label"]} for p in sorted(folder.glob("*.json"), reverse=True)]}

    def version(self, project, version):
        return {"files": json.loads(self.version_file(project, version).read_text("utf-8"))["files"]}

    def restore(self, project, version):
        """Revient à une version. L'état actuel est gardé d'abord : ce retour s'annule aussi."""
        root, files = self.existing(project), self.version(project, version)["files"]
        targets = {self.file(root, path): text for path, text in files.items()}
        self.keep(project, "Avant le retour à une version")
        for path in self.read(root)[0]:
            if path not in files:
                self.remove(project, path)
        for target, text in targets.items():
            write(target, text)
        return OK

    # ---------- Programmes de l'ancienne version ----------
    def adopt_programs(self):
        """Copie chaque ancien programme dans un projet, une seule fois. L'original reste à sa place."""
        self.folder.mkdir(parents=True, exist_ok=True)
        old, list_file = self.work / "programmes", self.folder / "programmes-repris.txt"
        done = set(list_file.read_text("utf-8").split("\n")) if list_file.exists() else set()
        for source in sorted([*old.glob("*.cpp"), *old.glob("*.py")]):
            if source.name in done:
                continue
            python = source.suffix == ".py"
            names = [source.stem, f"{source.stem[:29]} {'Python' if python else 'C'}", *(f"{source.stem[:34]} {n}" for n in range(2, 100))]
            files = json.dumps({"main.py" if python else "src/main.cpp": source.read_bytes().decode(errors="replace")})
            if any(self.create(name, "python" if python else "cpp", "personnel", files)["ok"] for name in names):
                with list_file.open("a", encoding="utf-8", newline="\n") as out:
                    out.write(source.name + "\n")


def write(target, text):
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(target.name + ".tmp")
    partial.write_bytes(text.encode())
    partial.replace(target)


def discard(source, target):
    target.parent.mkdir(parents=True, exist_ok=True)
    number, free = 2, target
    while free.exists():
        free, number = target.with_name(f"{target.stem} ({number}){target.suffix}"), number + 1
    shutil.move(source, free)


def prune(folder, root):
    """Retire les dossiers devenus vides."""
    while folder != root and not any(folder.iterdir()):
        folder.rmdir()
        folder = folder.parent
