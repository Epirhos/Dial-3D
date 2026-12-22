"""Fabrique package_dial_index.json : le catalogue d'Espressif, réduit au processeur du Dial (ESP32-S3).

Usage, avec internet : python bench/board/make_index.py <version>, par exemple 3.3.13
Le téléchargement passe d'environ 1 240 Mo à 400 Mo. Les fichiers et leurs sommes de contrôle restent ceux d'Espressif.
"""
import json
import sys
import urllib.request
from pathlib import Path

SOURCE = "https://espressif.github.io/arduino-esp32/package_esp32_index.json"
KEPT = {"esp-x32", "esptool_py", "mkspiffs", "mklittlefs", "esp32s3-libs"}


def main(version):
    with urllib.request.urlopen(SOURCE) as answer:
        package = next(p for p in json.load(answer)["packages"] if p["name"] == "esp32")
    platform = next(p for p in package["platforms"] if p["version"] == version)
    platform["toolsDependencies"] = [d for d in platform["toolsDependencies"] if d["name"] in KEPT]
    wanted = {(d["name"], d["version"]) for d in platform["toolsDependencies"]}
    package["platforms"] = [platform]
    package["tools"] = [t | {"systems": [s for s in t["systems"] if "mingw32" in s["host"]]} for t in package["tools"] if (t["name"], t["version"]) in wanted]
    target = Path(__file__).with_name("package_dial_index.json")
    target.write_text(json.dumps({"packages": [package]}, indent=1), "utf-8", newline="\n")
    print(target, [t["name"] for t in package["tools"]])


if __name__ == "__main__":
    main(sys.argv[1])
