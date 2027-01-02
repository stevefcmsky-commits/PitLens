"""Regenerate the offline SC UI subset from the Google Fonts variable TTF.

Run python tools/ui-font.py path/to/NotoSansSC[wght].ttf with fonttools[woff].
Only the glyphs in PitLens interface text and data are embedded. Additional
language input falls back to the system fonts specified in type.css.
"""
from pathlib import Path
import re
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
font = TTFont(sys.argv[1], recalcTimestamp=False)
text = "".join(file.read_text(encoding="utf-8")
               for folder in ("src", "data")
               for file in sorted((root / folder).glob("*"))
               if file.suffix in (".css", ".html", ".json", ".ts"))
glyphs = set(re.findall(r"[\u3000-\u303f\u3400-\u9fff\uff01-\uff60]", text))
options = subset.Options()
options.layout_features = []
options.hinting = False
cut = subset.Subsetter(options=options)
cut.populate(text="".join(sorted(glyphs)))
cut.subset(font)
instantiateVariableFont(font, {"wght": (400, 750)}, inplace=True)
font.flavor = "woff2"
font.save(root / "assets/type/pitlens-sc.woff2")
print(f"{len(glyphs)} UI characters, weights 400–750")
