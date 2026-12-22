"""Compile un projet C ou C++ pour le banc d'essai : python bench/build.py [dossier ou fichier] [sortie]

Produit build/firmware.wasm. Le compilateur (Zig, libre et gratuit) s'installe une seule fois,
dans tools/, sans toucher à Windows :
    python -m pip install --target tools ziglang==0.15.2
"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools"
OUTPUT = ROOT / "build" / "firmware.wasm"
FLAGS = (ROOT / "bench" / "compiler_flags.txt").read_text().split("\n")[:-1]  # partagé avec desktop/Dial3D.cs
INSTALL = "Compilateur absent. Lance une fois, avec internet :\n  python -m pip install --target tools ziglang==0.15.2"
CODE = {".c", ".cpp", ".cc"}
NOT_BUILT = {"test", "tests", "example", "examples"}  # dossiers d'une librairie qui ne font pas partie du programme


def layout(project):
    """Fichiers à compiler et dossiers d'en-têtes d'un projet : src, include et lib, comme PlatformIO."""
    def inside(folder):
        kept = [p for p in sorted(folder.rglob("*")) if not any(x.startswith(".") or x.lower() in NOT_BUILT for x in p.relative_to(folder).parts)]
        return [p for p in kept if p.is_file() and p.suffix.lower() in CODE], [p for p in kept if p.is_dir()]

    source = project / "src"
    files = inside(source)[0] if source.is_dir() else [p for p in sorted(project.glob("*")) if p.suffix.lower() in CODE]
    library_files, library_folders = inside(project / "lib")
    return [*files, *library_files], [p for p in (project / "include", source, project, project / "lib", *library_folders) if p.is_dir()]


def build(project=ROOT / "firmware", output=OUTPUT):
    """Renvoie (réussite, messages du compilateur)."""
    if not (TOOLS / "ziglang").is_dir():
        return False, INSTALL
    project = Path(project)
    files, includes = ([project], []) if project.is_file() else layout(project)
    output.parent.mkdir(exist_ok=True)
    partial = output.with_suffix(".tmp")
    command = [
        sys.executable, "-m", "ziglang", "c++", *FLAGS, *(f"-I{p}" for p in includes),
        "bench/entry.cpp", *map(str, files), "-o", str(partial),
    ]
    result = subprocess.run(
        command, cwd=ROOT, env=os.environ | {"PYTHONPATH": str(TOOLS)},
        capture_output=True, encoding="utf-8", errors="replace", timeout=300,
    )
    messages = result.stderr.replace(str(project) + os.sep, "").replace(str(ROOT) + os.sep, "").strip()
    if result.returncode:
        return False, messages
    partial.replace(output)
    return True, messages


if __name__ == "__main__":
    ok, text = build(*map(Path, sys.argv[1:3]))
    print(text or "Compilation réussie.")
    sys.exit(not ok)
