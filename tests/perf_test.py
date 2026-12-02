"""Prestandatest av dist/index.html (kör `npm run build` först).
Misslyckas om appen blivit märkbart större eller långsammare. Gränserna är generösa
(ungefär 5–10 gånger dagens värden) så att bara riktiga försämringar fångas, inte slumpvariation.
Dagens värden (v1.20.0): 2,9 MB, laddning ca 0,35 s, fem flikar ritas på ca 0,02 s."""
import pathlib, sys
from playwright.sync_api import sync_playwright

DIST = pathlib.Path(__file__).resolve().parent.parent / "dist" / "index.html"
MAX_MB = 5.0           # filstorlek för hela appen
MAX_LADDNING_MS = 3000  # från start tills appen är redo
MAX_FLIKAR_MS = 1000    # rita om fem tunga flikar med exempeldatan
FLIKAR = ["oversikt", "schema", "planering", "bedomning", "arshjul"]

fel = []
mb = DIST.stat().st_size / 1e6
if mb > MAX_MB:
    fel.append(f"appen är {mb:.2f} MB (gräns {MAX_MB} MB)")

with sync_playwright() as pw:
    b = pw.chromium.launch()
    laddning, flikar = [], []
    for _ in range(3):  # bästa av tre, för att slippa slumpvariation på delade datorer
        p = b.new_page()
        p.route("https://api.github.com/**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
        p.goto(DIST.as_uri())
        p.wait_for_function("typeof render==='function' && typeof state==='object'")
        laddning.append(p.evaluate("performance.now()"))
        flikar.append(p.evaluate(
            "(h=>{closeModal();const s=performance.now();for(const x of h){location.hash=x;render()}return performance.now()-s})",
            FLIKAR))
        p.close()
    b.close()

l, f = min(laddning), min(flikar)
print(f"Storlek {mb:.2f} MB · laddning {l:.0f} ms · fem flikar {f:.0f} ms")
if l > MAX_LADDNING_MS:
    fel.append(f"laddningen tog {l:.0f} ms (gräns {MAX_LADDNING_MS} ms)")
if f > MAX_FLIKAR_MS:
    fel.append(f"flikarna tog {f:.0f} ms att rita (gräns {MAX_FLIKAR_MS} ms)")

if fel:
    print("Prestandatestet misslyckades:\n- " + "\n- ".join(fel))
    sys.exit(1)
print("Prestandatestet gick igenom.")
