"""Lancé par tests/projects.test.js : les projets, dans un dossier jetable."""
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from bench.projects import Projects  # noqa: E402


def refused(action, *arguments):
    try:
        action(*arguments)
    except (ValueError, FileNotFoundError):
        return True
    raise AssertionError(f"accepté : {arguments!r}")


with tempfile.TemporaryDirectory() as folder:
    work = Path(folder)
    for name, text in (("src/main.cpp", "ex"), ("micropython/main.py", "ex"), ("programmes/jeu.cpp", "C"), ("programmes/jeu.py", "P")):
        (work / name).parent.mkdir(exist_ok=True)
        (work / name).write_text(text)
    p = Projects(work)

    # Reprise des anciens programmes : une fois, sans toucher aux originaux.
    names = lambda: [x["name"] for x in p.list()["projects"]]  # noqa: E731
    assert names() == ["jeu", "jeu Python"] and names() == ["jeu", "jeu Python"], names()
    assert (work / "programmes/jeu.cpp").read_text() == "C"
    p.delete("jeu")
    assert names() == ["jeu Python"], "un projet supprimé ne revient pas"

    files = json.dumps({"src/main.cpp": "a", "src/capteur/lire.c": "b", "include/lire.h": "c", "README.md": "é"})
    assert p.create("Météo été", "cpp", "personnel", files)["ok"]
    assert not p.create("météo été", "cpp", "personnel", files)["ok"], "jamais de remplacement"
    opened = p.open("Météo été")
    assert opened["language"] == "cpp" and sorted(opened["files"]) == ["README.md", "include/lire.h", "src/capteur/lire.c", "src/main.cpp"]
    assert p.open("@cpp")["files"] == {"main.cpp": "ex"} and p.open("@python")["language"] == "python"

    # Écriture : un changement fait ailleurs n'est jamais écrasé en silence.
    assert p.save("Météo été", "src/main.cpp", "a2", "a")["ok"]
    assert p.save("Météo été", "src/main.cpp", "a3", "vieux") == {"ok": False, "disk": "a2"}
    assert not p.save("Météo été", "src/main.cpp", "neuf")["ok"], "créer n'écrase pas"
    assert p.move("Météo été", "src/capteur/lire.c", "src/lire.c")["ok"] and not (work / "projets/Météo été/src/capteur").exists()
    assert not p.move("Météo été", "src/lire.c", "src/main.cpp")["ok"]

    # Versions : le retour est lui-même réversible.
    p.keep("Météo été", "v1")
    p.save("Météo été", "src/main.cpp", "cassé", "a2")
    p.save("Météo été", "src/trop.cpp", "x")
    first = p.versions("Météo été")["versions"][-1]
    assert first["label"] == "v1" and p.version("Météo été", first["id"])["files"]["src/main.cpp"] == "a2"
    p.restore("Météo été", first["id"])
    assert "src/trop.cpp" not in p.open("Météo été")["files"] and p.open("Météo été")["files"]["src/main.cpp"] == "a2"
    p.restore("Météo été", p.versions("Météo été")["versions"][0]["id"])
    assert p.open("Météo été")["files"]["src/trop.cpp"] == "x"

    p.remove("Météo été", "src/lire.c")
    assert (work / "projets/Météo été/.dial/corbeille/lire.c").exists()
    assert p.rename("Météo été", "METEO")["ok"] and not p.rename("METEO", "@cpp")["ok"] and not p.delete("@cpp")["ok"]
    (work / "projets/clone/src").mkdir(parents=True)
    (work / "projets/clone/src/photo.png").write_bytes(b"\xff\xd8")
    assert "clone" in names() and p.open("clone")["skipped"] == ["src/photo.png"], "un dossier déposé à la main est reconnu"

    for bad in ("../x", "a/b", "a\\b", "C:x", ".x", "x.y", "nul", "COM1", "corbeille", " x", "x ", "a" * 41, "a\n", "@x", ""):
        refused(p.create, bad, "cpp", "cours", "{}")
    for bad in ("../x.c", "src/../../x.c", "/x.c", "C:/x.c", "C:x.c", "a\\b.c", ".dial/projet.json", "x.exe", "x.bat", "nul.c", "a/CON/x.c", "x. /y.c", "a//b.c", "x.c ", "x.c\n", "a:b.c", "a/b/c/d/e/f/g.c", "x"):
        refused(p.save, "METEO", bad, "t")
        refused(p.move, "METEO", "src/main.cpp", bad)
        refused(p.remove, "METEO", bad)
        refused(p.create, "Neuf", "cpp", "cours", json.dumps({bad: "t"}))
    refused(p.version, "METEO", "../../projet")
    assert not (work / "projets/Neuf").exists()
