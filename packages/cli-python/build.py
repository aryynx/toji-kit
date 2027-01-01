"""Copies the templates into the package, builds it, and removes the copy again."""

import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).parent
PACKAGES = HERE.parent
ASSETS = HERE / "tojikit" / "assets"
SKIP = shutil.ignore_patterns("node_modules", "__pycache__", ".venv", ".pytest_cache", ".env")

shutil.rmtree(ASSETS, ignore_errors=True)
shutil.rmtree(HERE / "dist", ignore_errors=True)
try:
    for folder in ("generators", "databases", "resources"):
        shutil.copytree(PACKAGES / folder, ASSETS / folder, ignore=SKIP)
    (ASSETS / "core" / "generator").mkdir(parents=True)
    shutil.copy(PACKAGES / "core" / "generator" / "manifest.json", ASSETS / "core" / "generator")
    for name in ("README.md", "LICENSE"):
        shutil.copy(PACKAGES.parent / name, HERE / name)
    subprocess.run(["uv", "build", "--out-dir", str(HERE / "dist")], cwd=HERE, check=True)
finally:
    shutil.rmtree(ASSETS, ignore_errors=True)
