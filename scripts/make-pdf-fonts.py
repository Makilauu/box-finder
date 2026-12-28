#!/usr/bin/env python3
"""Makes the three fonts of the PDF out of the variable Archivo used on screen.

pdfmake only reads plain TrueType files, one per weight. Run it again only if
the font package changes:  pip install fonttools brotli && python3 scripts/make-pdf-fonts.py
"""
from io import BytesIO
from pathlib import Path

from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "node_modules/@fontsource-variable/archivo/files"
TARGET = ROOT / "src/assets/pdf-fonts"
STYLES = {"regular": (400, 100), "bold": (800, 100), "mark": (800, 66)}


def fixed(subset: str, weight: int, width: int) -> BytesIO:
    font = TTFont(SOURCE / f"archivo-{subset}-wdth-normal.woff2")
    font = instantiateVariableFont(font, {"wght": weight, "wdth": width})
    font.flavor = None
    for table in ("GSUB", "GPOS", "GDEF", "DSIG"):  # not used by pdfmake, and they do not merge well
        if table in font:
            del font[table]
    out = BytesIO()
    font.save(out)
    out.seek(0)
    return out


TARGET.mkdir(parents=True, exist_ok=True)
for name, (weight, width) in STYLES.items():
    merged = Merger().merge([fixed("latin", weight, width), fixed("latin-ext", weight, width)])
    for record in merged["name"].names:  # same names in every record: the PDF only needs them to be distinct
        if record.nameID in (1, 4, 6, 16):
            record.string = f"Archivo-{name}"
    merged.save(TARGET / f"archivo-{name}.ttf")
    print(name, (TARGET / f"archivo-{name}.ttf").stat().st_size // 1024, "KB", len(merged.getBestCmap()), "characters")
