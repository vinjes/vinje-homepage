"""Rendert LinkedIn-Grafiken (Profil-Logo, Banner) aus dem Logo in Header.astro.
Aufruf: python3 linkedin/build.py  -> PNGs landen in linkedin/
"""
import re, subprocess, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "linkedin"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

paths = re.findall(r'<path d="([^"]+)"', (ROOT / "src/components/Header.astro").read_text())
STAR, WORD = paths[0], paths[1]
assert STAR.startswith("M 217.50") and WORD.startswith("M 227.50"), "Logo-Pfade in Header.astro haben sich verschoben"

INK, MUTED, PAPER, SILVER = "#141414", "#555555", "#F7F6F2", "#C8C6BE"
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=Plus+Jakarta+Sans:wght@600&display=swap" rel="stylesheet">'

def star(cls, color=INK):
    return f'<svg class="{cls}" viewBox="27 0 249 228" fill="{color}" fill-rule="evenodd"><path d="{STAR}"/></svg>'

def word(cls):
    return f'<svg class="{cls}" viewBox="0 245 304 78" fill="{INK}" fill-rule="evenodd"><path d="{WORD}"/></svg>'

def page(w, h, css, body):
    return f"""<!doctype html><meta charset="utf-8">{FONTS}<style>
*{{margin:0;box-sizing:border-box}} html,body{{width:{w}px;height:{h}px;overflow:hidden;background:{PAPER}}}
body{{font-family:Inter,sans-serif;color:{INK};position:relative}} {css}</style><body>{body}</body>"""

# Profil-Logo: Stern mittig mit Rand, damit er auch im runden Zuschnitt ganz sichtbar bleibt
logo = page(400, 400, ".s{position:absolute;left:90px;top:96px;width:220px;height:202px}", star("s"))

def banner(w, h):
    # Linkes Drittel bleibt ruhig: dort liegt bei LinkedIn das Profilbild/Logo drüber
    k = h / 396
    css = f"""
    .bg{{position:absolute;right:{-60*k}px;top:{-80*k}px;width:{560*k}px;height:{515*k}px;opacity:.35}}
    .t{{position:absolute;right:{120*k}px;top:50%;transform:translateY(-50%);text-align:right}}
    .w{{height:{58*k}px;width:auto;display:block;margin-left:auto}}
    .c{{font-family:'Plus Jakarta Sans',sans-serif;font-weight:600;font-size:{34*k}px;letter-spacing:-.01em;margin-top:{26*k}px}}
    .b{{font-size:{20*k}px;color:{MUTED};margin-top:{8*k}px}}
    .line{{position:absolute;left:0;right:0;bottom:0;height:{4*k}px;background:{SILVER}}}"""
    body = (star("bg", SILVER) + '<div class="t">' + word("w")
            + '<div class="c">Daten. Insights. Automatisierung.</div>'
            + '<div class="b">KI-Automatisierung für Mittelstand &amp; E-Commerce</div></div><div class="line"></div>')
    return page(w, h, css, body)

jobs = {
    "profil-logo-400.png": (400, 400, logo),
    "banner-unternehmen-1128x191.png": (1128, 191, banner(1128, 191)),
    "banner-persoenlich-1584x396.png": (1584, 396, banner(1584, 396)),
}
for name, (w, h, html) in jobs.items():
    src = OUT / (name[:-4] + ".html")
    src.write_text(html)
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=2",
                    f"--window-size={w},{h}", "--virtual-time-budget=4000",
                    f"--screenshot={OUT / name}", src.as_uri()], check=True, capture_output=True)
    src.unlink()
    print("ok", name)
