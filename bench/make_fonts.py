"""Fabrique bench/fonts.js à partir des polices de M5GFX : python bench/make_fonts.py <dossier des en-têtes>

Les en-têtes viennent de https://github.com/m5stack/M5GFX, dossier src/lgfx/Fonts (Font*.h, glcdfont.h, Custom, GFXFF),
copiés à plat. À relancer seulement pour ajouter une police : fonts.js est livré avec le projet.
"""
import base64
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from bench.build import TOOLS  # noqa: E402

# Le rang d'une police est son numéro dans M5Dial.h et M5.py : ajouter à la fin.
BITMAP = [("Font2", "Font16.h", "f16"), ("Font4", "Font32rle.h", "f32"), ("Font6", "Font64rle.h", "f64"), ("Font7", "Font7srle.h", "f7s"), ("Font8", "Font72rle.h", "f72")]
GFX = [f"DejaVu{s}" for s in (9, 12, 18, 24, 40, 56, 72)] + [f"Orbitron_Light_{s}" for s in (24, 32)] + [f"FreeSans{b}{s}pt7b" for b in ("", "Bold") for s in (9, 12, 18, 24)]


def read(path):
    """Texte sans commentaires ni conditions, grâce au préprocesseur."""
    run = [sys.executable, "-m", "ziglang", "cc", "-E", "-P", "-xc", "-DPROGMEM=", str(path)]
    return subprocess.run(run, capture_output=True, encoding="utf-8", errors="replace", check=True, env={**__import__("os").environ, "PYTHONPATH": str(TOOLS)}).stdout


def numbers(text):
    return [int(n, 0) for n in re.findall(r"-?\b(?:0[xX][0-9a-fA-F]+|\d+)\b", text)]


def array(text, name):
    return re.search(rf"\b{name}\s*\[[^\]]*\]\s*=\s*\{{(.*?)\}}\s*;", text, re.S).group(1)


def define(path, name):
    return int(re.search(rf"#define {name} (\d+)", path.read_text("utf-8", "replace")).group(1))


def pack(bits):
    bits += [0] * (-len(bits) % 8)
    return bytes(sum(bit << (7 - i) for i, bit in enumerate(bits[at:at + 8])) for at in range(0, len(bits), 8))


def entry(name, height, line, baseline, first, glyphs):
    """« glyphs » : (largeur, hauteur, décalage x, décalage y depuis le haut, avance, points allumés)."""
    metrics, data = [], b""
    for width, high, x, y, advance, bits in glyphs:
        metrics += [len(data), width, high, x, y, advance]
        data += pack(list(bits))
    return {"name": name, "height": height, "line": line, "baseline": baseline, "first": first, "glyphs": metrics, "bits": base64.b64encode(data).decode()}


def glcd(folder):
    data = numbers(array(read(folder / "glcdfont.h"), "font"))
    glyphs = []
    for code in range(256):
        columns = data[(code + (code >= 176)) * 5:][:5]  # même décalage que M5GFX à partir de 176
        columns += [0] * (6 - len(columns))
        glyphs.append((6, 8, 0, 0, 6, [column >> row & 1 for row in range(8) for column in columns]))
    return entry("Font0", 8, 8, 7, 0, glyphs)


def bitmap(folder, name, file, tag):
    text, height = read(folder / file), define(folder / file, f"chr_hgt_{tag}")
    widths, glyphs = numbers(array(text, f"widtbl_{tag}")), []
    for width, table in zip(widths, re.findall(r"\w+", array(text, f"chrtbl_{tag}"))):
        data = numbers(array(text, table))
        if name == "Font2":
            step = (width + 6) // 8
            bits = [data[row * step + x // 8] >> (7 - x % 8) & 1 if x // 8 < step else 0 for row in range(height) for x in range(width)]
        else:  # suites de points identiques : 1 bit d'état, 7 bits de longueur
            bits = [run >> 7 for run in data for _ in range((run & 0x7F) + 1)][:width * height]
        assert len(bits) == width * height, (name, table)
        glyphs.append((width, height, 0, 0, width, bits))
    return entry(name, height, height, define(folder / file, f"baseline_{tag}"), 32, glyphs)


def gfx(folder, name):
    text = read(folder / f"{name}.h")
    data, table = bytes(numbers(array(text, f"{name}Bitmaps"))), numbers(array(text, f"{name}Glyphs"))
    rows = [table[i:i + 6] for i in range(0, len(table), 6)]
    # La hauteur suit GFXfont::getDefaultMetric, qui ignore le dernier caractère.
    tail = numbers(re.search(rf"GFXfont {name}\s*=\s*\{{(.*?)\}}\s*;", text, re.S).group(1).replace(name, ""))
    first, last, line = tail[-3:]
    counted = rows[:last - first]
    above = max(0, *(-row[5] for row in counted))
    below = max(0, *(row[2] + row[5] for row in counted))
    glyphs = []
    for offset, width, high, advance, x, y in rows:
        bits = [data[offset + i // 8] >> (7 - i % 8) & 1 for i in range(width * high)]
        glyphs.append((width, high, x, y + above, advance, bits))
    return entry(name, above + below, line, above, first, glyphs)


def main():
    folder = Path(sys.argv[1])
    fonts = [glcd(folder), *(bitmap(folder, *b) for b in BITMAP), *(gfx(folder, name) for name in GFX)]
    lines = ",\n".join("  " + json.dumps(font, separators=(",", ":")) for font in fonts)
    head = "// Polices de M5GFX, fabriquées par bench/make_fonts.py. Ne pas modifier à la main. Licences : desktop/LICENCES.txt.\n// « glyphs » : place dans « bits », largeur, hauteur, décalage x, décalage y, avance ; six nombres par caractère.\n"
    (ROOT / "bench" / "fonts.js").write_text(f"{head}export const FONTS = [\n{lines},\n];\n", "utf-8", newline="\n")
    for i, font in enumerate(fonts):
        print(i, font["name"], font["height"], font["line"], font["baseline"], len(font["glyphs"]) // 6)


if __name__ == "__main__":
    main()
