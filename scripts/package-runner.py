#!/usr/bin/env python3
"""Build, test and package the Linux x64 fixture runner on Ubuntu 24.04."""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import re
import subprocess
import tarfile
import tomllib

ROOT = Path(__file__).resolve().parents[1]
RUNNER = ROOT / "runners/soroban-local"
MANIFEST = RUNNER / "Cargo.toml"
FIXTURES = ROOT / "contracts/test-fixtures"
OUT = ROOT / "dist/runner-release"
HOST = "x86_64-unknown-linux-gnu"


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def licenses(packages):
    rust = Path(output("rustc", "--print", "sysroot")) / "share/doc/rust"
    files = {"rust/COPYRIGHT-library.html": (rust / "COPYRIGHT-library.html").read_bytes()}
    for path in sorted((rust / "licenses").glob("*.txt")):
        files["rust/licenses/" + path.name] = path.read_bytes()
    apache = files["rust/licenses/Apache-2.0.txt"]
    notes = [
        "Linux x64 dependency notices",
        "The inventory includes build dependencies. See Cargo.lock for exact sources.",
        "The embedded OpenZeppelin contracts and their MIT notice are documented in FIXTURES.md.",
        "Rust standard-library attribution appears in rust/COPYRIGHT-library.html.",
        "For crates shipping no license text that offer Apache-2.0, see rust/licenses/Apache-2.0.txt.",
    ]
    require(b"Apache License" in apache, "Missing Apache 2.0 text")
    for p in sorted(packages, key=lambda x: (x["name"], x["version"])):
        if Path(p["manifest_path"]) == MANIFEST:
            continue
        name = p["name"] + " " + p["version"]
        require(p["source"] and p["source"].startswith("registry+"), "Review source of " + name)
        require(p["license"], "Review license for " + name)
        notes.extend(["", "=" * 72, name, p["license"], ", ".join(p["authors"]),
                      p["repository"] or "https://crates.io/crates/" + p["name"]])
        folder = Path(p["manifest_path"]).parent
        texts = [f for f in sorted(folder.iterdir()) if re.match(
            r"^(?:licen[cs]e|unlicense|copyright|copying|notice|authors)", f.name, re.I)]
        if not texts:
            require(p["license"] in ("Apache-2.0", "MIT/Apache-2.0"),
                    "Check missing license for " + name)
            notes.append("Apache-2.0 text in rust/licenses/Apache-2.0.txt")
        for f in texts:
            require(f.is_file() and not f.is_symlink(), "Review notice in " + name)
            notes.extend(["", f.name, f.read_text(encoding="utf-8")])
    files["THIRD_PARTY_NOTICES.txt"] = ("\n".join(notes) + "\n").encode()
    return files


def package(files, name):
    # Normalize Unix modes even on a Windows-mounted workspace.
    entries = dict(files)
    entries["SHA256SUMS"] = "".join(
        f"{digest(data)}  {path}\n" for path, data in sorted(files.items())).encode()
    OUT.mkdir(exist_ok=True, parents=True)
    path = OUT / (name + ".tar.gz")
    with path.open("wb") as dest, gzip.GzipFile(filename="", fileobj=dest, mode="wb", mtime=0) as gz:
        with tarfile.open(mode="w", fileobj=gz) as tar:
            for item, data in sorted(entries.items()):
                info = tarfile.TarInfo(name + "/" + item)
                info.mode = 0o755 if item == "permitlab-local" else 0o644
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
    checksum = f"{digest(path.read_bytes())}  {path.name}\n"
    path.with_suffix(".gz.sha256").write_text(checksum)
    print(checksum, end="")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Require a populated Cargo cache")
    args = parser.parse_args()
    os.chdir(ROOT)
    info = platform.freedesktop_os_release()
    require(info["ID"] == "ubuntu" and info["VERSION_ID"] == "24.04",
            "Package on Ubuntu 24.04 to match the supported platform")
    require("host: " + HOST in output("rustc", "-vV"), "Use stock Linux x86_64 Rust")
    rustc = output("rustc", "--version")
    require(rustc.startswith("rustc 1.100.0 "), "Select Rust 1.100.0")
    pins = json.loads((FIXTURES / "artifacts.json").read_text())
    for fixture in ("account", "policy", "verifier"):
        data = (FIXTURES / (fixture + ".wasm")).read_bytes()
        require(digest(data) == pins[fixture], "Wrong fixture bytes for " + fixture)

    target = Path(os.getenv("CARGO_TARGET_DIR", RUNNER / "target")).resolve()
    os.environ["CARGO_TARGET_DIR"] = str(target)
    os.environ["CARGO_PROFILE_RELEASE_OPT_LEVEL"] = "1"
    os.environ["CARGO_PROFILE_RELEASE_STRIP"] = "symbols"
    os.environ["CARGO_ENCODED_RUSTFLAGS"] = "\x1f".join([
        f"--remap-path-prefix={ROOT}=/permitlab", f"--remap-path-prefix={Path.home()}=/builder",
        f"--remap-path-prefix={target}=/target",
    ])
    flags = ["--locked", "--manifest-path", str(MANIFEST)]
    if args.offline:
        flags.append("--offline")
    graph = json.loads(output("cargo", "metadata", "--format-version", "1",
                             "--filter-platform", HOST, *flags))
    files = licenses(graph["packages"])
    for action in ("build", "test"):
        subprocess.run(["cargo", action, "--release", *flags], check=True)
    executable = target / "release/permitlab-local"
    binary = executable.read_bytes()
    require(binary.startswith(b"\x7fELF\x02\x01") and binary[18:20] == b"\x3e\x00",
            "Expected a little-endian x86_64 ELF")
    for local in (ROOT, Path.home(), target):
        require(str(local).encode() not in binary, "Found a local path in the executable")
    require(not re.search(rb"/mnt/[a-z]/Users/|/home/[^/ ]+/\.cargo|/Users/[^/ ]+/", binary),
            "Found a local user path in the executable")
    version = tomllib.loads(MANIFEST.read_text())["package"]["version"]
    name = f"permitlab-local-{version}-linux-x64"
    metadata = {"name": name, "os": info["PRETTY_NAME"], "platform": HOST,
                "rustc": rustc, "cargo": output("cargo", "--version"),
                "profile": "release, opt-level 1, strip symbols",
                "fixtures": pins, "sha256": digest(binary),
                "sources": {f.name: digest(f.read_bytes()) for f in sorted((RUNNER / "src").glob("*.rs"))}}
    readme = (RUNNER / "README.md").read_text()
    readme = readme.replace("../../contracts/test-fixtures/README.md", "FIXTURES.md")
    readme = readme.replace("../../docs/cli-packaging.md",
                            "https://github.com/T-kesh/permit-lab/blob/HEAD/docs/cli-packaging.md")
    files.update({
        "permitlab-local": binary,
        "BUILD.json": (json.dumps(metadata, indent=2) + "\n").encode(),
        "LICENSE": (ROOT / "LICENSE").read_bytes(),
        "Cargo.lock": (RUNNER / "Cargo.lock").read_bytes(),
        "README.md": readme.encode(),
        "FIXTURES.md": (FIXTURES / "README.md").read_bytes(),
        "artifacts.json": (FIXTURES / "artifacts.json").read_bytes(),
    })
    package(files, name)


if __name__ == "__main__":
    main()
