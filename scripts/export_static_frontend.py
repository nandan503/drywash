"""Export static frontend assets (CSS, JS, images, manifest, sw.js) into dist_static/ for GitHub Pages."""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dist_static"


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    shutil.copytree(ROOT / "static", OUT / "static")
    shutil.copy2(ROOT / "static" / "manifest.webmanifest", OUT / "manifest.webmanifest")
    shutil.copy2(ROOT / "static" / "sw.js", OUT / "sw.js")
    print(f"Exported static assets to {OUT}")


if __name__ == "__main__":
    main()
