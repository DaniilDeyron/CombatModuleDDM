"""Build a self-contained Foundry package and optionally a GitHub Release manifest."""
import argparse
import json
import pathlib
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
REPO = "https://github.com/DaniilDeyron/CombatModuleDDM"

def build(out: pathlib.Path, release: bool):
    out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((ROOT / "module.json").read_text(encoding="utf8"))
    version = manifest["version"]
    filename = f"CombatModuleDDM-v{version}.zip"
    if release:
        manifest["manifest"] = f"{REPO}/releases/latest/download/module.json"
        manifest["download"] = f"{REPO}/releases/download/v{version}/{filename}"
    data = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
    if release:
        (out / "module.json").write_text(data, encoding="utf8")
    path = out / filename
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("combatmoduleddm/module.json", data)
        for folder in ("scripts", "styles"):
            for f in sorted((ROOT / folder).rglob("*")):
                if f.is_file():
                    archive.write(f, "combatmoduleddm/" + f.relative_to(ROOT).as_posix())
        archive.write(ROOT / "README.md", "combatmoduleddm/README.md")
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        assert json.loads(archive.read("combatmoduleddm/module.json")) == manifest
        for rel in manifest["esmodules"] + manifest["styles"]:
            assert "combatmoduleddm/" + rel in archive.namelist(), rel
    print(path)
    return path

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=pathlib.Path, default=ROOT / "dist")
    parser.add_argument("--release", action="store_true")
    args = parser.parse_args()
    build(args.out, args.release)
