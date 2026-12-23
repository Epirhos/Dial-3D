"""Fabrique l'application et son installateur : python desktop/package.py [--app]

--app s'arrête à build/app, sans fabriquer l'installateur.
Outils gratuits attendus dans tools/ : ziglang, clangd, arduino-cli, webview2 et inno (voir README.md).
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "build" / "app"
CSC = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")
# Le compilateur ne vise que WebAssembly : les fichiers des autres systèmes sont inutiles.
UNUSED_LIBC = {"mingw", "glibc", "darwin", "freebsd", "netbsd"}
KEPT_HEADERS = {"wasm-wasi-musl", "generic-musl"}


def copy_compiler():
    source, target = ROOT / "tools" / "ziglang", APP / "compiler"
    libc = source / "lib" / "libc"

    def skip(folder, names):
        folder = Path(folder)
        if folder == libc:
            return UNUSED_LIBC & set(names)
        if folder == libc / "include":
            return set(names) - KEPT_HEADERS
        if folder == source:
            return set(names) - {"zig.exe", "lib", "LICENSE"}
        return set()

    shutil.copytree(source, target, ignore=skip)


def main():
    if APP.exists():
        shutil.rmtree(APP)
    APP.mkdir(parents=True)
    ignore = shutil.ignore_patterns("__pycache__", "*.py", "*.cmd")
    for folder in ("src", "data", "assets", "vendor", "docs"):
        shutil.copytree(ROOT / folder, APP / folder)
    shutil.copytree(ROOT / "bench", APP / "bench", ignore=lambda d, n: ignore(d, n) if Path(d) == ROOT / "bench" else [])
    for page in ("index.html", "GUIDE.md", "LICENSE"):
        shutil.copy(ROOT / page, APP)
    # Toujours les programmes de départ, jamais ceux de la personne qui fabrique l'installateur.
    shutil.copytree(ROOT / "firmware" / "tests", APP / "firmware" / "tests")
    for name, place in (("main.cpp", "src"), ("main.py", "micropython")):
        (APP / "firmware" / place).mkdir()
        shutil.copy(ROOT / "bench" / "templates" / name, APP / "firmware" / place)
    shutil.copy(ROOT / "firmware" / "platformio.ini", APP / "firmware")
    copy_compiler()
    for tool in ("clangd", "arduino-cli"):
        shutil.copytree(ROOT / "tools" / tool, APP / tool)

    webview = ROOT / "tools" / "webview2"
    dlls = sorted(webview.glob("Microsoft*.dll"))
    for dll in webview.glob("*.dll"):
        shutil.copy(dll, APP)
    shutil.copy(ROOT / "desktop" / "LICENCES.txt", APP)
    shutil.copy(webview / "LICENSE.txt", APP / "LICENSE-WebView2.txt")
    subprocess.run([
        str(CSC), "/nologo", "/target:winexe", "/platform:x64", "/optimize", "/codepage:65001", f"/out:{APP / 'Dial3D.exe'}",
        f"/win32icon:{ROOT / 'desktop/dial3d.ico'}", f"/win32manifest:{ROOT / 'desktop/app.manifest'}",
        "/r:System.Web.Extensions.dll", "/r:System.Management.dll", *(f"/r:{dll}" for dll in dlls), *(str(p) for p in sorted((ROOT / "desktop").glob("*.cs"))),
    ], check=True)
    subprocess.run([str(CSC), "/nologo", "/target:exe", "/optimize", "/codepage:65001", f"/out:{APP / 'Dial3D-serie.exe'}", str(ROOT / "desktop" / "pipe" / "SerialPipe.cs")], check=True)
    print("Application :", APP / "Dial3D.exe")
    if "--app" not in sys.argv:
        subprocess.run([str(ROOT / "tools" / "inno" / "ISCC.exe"), "/Q", str(ROOT / "desktop" / "installer.iss")], check=True)
        print("Installateur :", ROOT / "dist" / "Dial3D-installation.exe")


if __name__ == "__main__":
    main()
