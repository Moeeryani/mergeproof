"""Exercise both pins and the actual extracted kit on the current platform."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from zipfile import ZipFile

KIT = Path(__file__).resolve().parent
FLAGS = [flag for flag in sys.argv if flag in ("--rc3", "--rc4", "--rc5", "--rc6", "--rc7")]
if len(FLAGS) > 1:
    raise SystemExit("Select only one kit")
RC = int(FLAGS[0][-1]) if FLAGS else 2
if FLAGS:
    sys.argv.remove(FLAGS[0])
PROFILE = KIT / f"rc{RC}" if RC != 2 else KIT
FOLDER = f"mergeproof-rc{RC}"
ZIP = KIT.parents[1] / "docs/verification" / f"rc.{RC}" / (FOLDER + ".zip")
PLATFORM = sys.platform
PINS = json.loads((PROFILE / "pins.json").read_text())


class NativeKit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Fail before extraction if the download or its documented hash is stale.
        digest = hashlib.sha256(ZIP.read_bytes()).hexdigest()
        guide = ZIP.with_name("README.md").read_text(encoding="utf-8")
        if f"| {ZIP.name} | `{digest}` |" not in guide:
            raise ValueError("ZIP digest differs from the maintainer instructions")
        with ZipFile(ZIP) as archive:
            for name in ("README.md", "verify.mjs", "pins.json", "verify-macos.sh", "verify-windows.ps1"):
                source = PROFILE if name in ("README.md", "pins.json") else KIT
                if archive.read(FOLDER + "/" + name) != (source / name).read_bytes():
                    raise ValueError(f"Stale kit file {name}")

    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="native kit ")
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name) / FOLDER
        with ZipFile(ZIP) as archive:
            archive.extractall(folder.name)

    def invoke(self, *args, status):
        before = set(self.root.glob("verification-*.json"))
        result = subprocess.run(args, cwd=self.root.parent, text=True, capture_output=True)
        self.assertEqual(result.returncode, status, result.stderr)
        new = set(self.root.glob("verification-*.json")) - before
        if status == 2:
            self.assertFalse(new)
            return
        self.assertEqual(len(new), 1)
        raw = new.pop().read_text()
        self.assertNotIn("native kit ", raw)
        self.assertNotIn("SECRET", raw)
        report = json.loads(raw)
        self.assertEqual(report["platform"], PLATFORM)
        self.assertEqual(report["status"], "failed" if status else "passed")
        return report

    def test_wrong_platform(self):
        for name in {"linux", "darwin", "win32"} - {PLATFORM}:
            self.invoke("node", self.root / "verify.mjs", name, status=2)

    def test_reject_both_before_install(self):
        # Replacing the npm command with a marker makes any premature run visible.
        marker = self.root / "unexpected"
        (self.root / "marker.cjs").write_text("require('fs').writeFileSync('unexpected','SECRET')")
        manifest = {"scripts": {"check:native": "node marker.cjs"}}
        (self.root / "package.json").write_text(json.dumps(manifest))
        for name in PINS:
            path = self.root / (name + ".tgz")
            original = path.read_bytes()
            path.unlink()
            for payload in (None, original + b"SECRET"):
                if payload:
                    path.write_bytes(payload)
                report = self.invoke("node", self.root / "verify.mjs", PLATFORM, status=1)
                self.assertEqual(report["failedAt"], "integrity")
                self.assertFalse(marker.exists())
            path.write_bytes(original)

    def test_incomplete_result(self):
        # npm exit 0 alone is insufficient. Raw output must stay off the card.
        (self.root / "marker.cjs").write_text('console.log(JSON.stringify({checks:["global","clean"],extra:"SECRET"}))')
        manifest = {"scripts": {"check:native": "node marker.cjs"}}
        (self.root / "package.json").write_text(json.dumps(manifest))
        report = self.invoke("node", self.root / "verify.mjs", PLATFORM, status=1)
        self.assertEqual(report["failedAt"], "result")
        self.assertNotIn("checks", report)

    def test_report_intake(self):
        # Synthetic examples exist only inside this temporary test directory.
        files = []
        for major in (20, 22, 24, 26):
            row = dict(schema=1, platform=PLATFORM, node=f"v{major}.1.0", npm="10.1.0",
                       arch="x64", status="passed", git="2.45.0", python="3.12.0",
                       checks=["global", "clean", "upgrade"])
            row.update({k: v["sha256"] for k, v in PINS.items()})
            path = self.root / f"sample{major}.json"
            path.write_text(json.dumps(row))
            files.append(path)

        def intake(paths, status, release=RC):
            result = subprocess.run([sys.executable, "-O", KIT / "check-reports.py",
                                     *([f"--rc{release}"] if release != 2 else []), PLATFORM, *paths], text=True, capture_output=True)
            self.assertEqual(result.returncode, status, result.stderr)
            self.assertFalse(result.stderr)
            self.assertNotIn("SECRET", result.stdout)

        intake(files, 0)
        for release in {2, 3, 4, 5, 6, 7} - {RC}:
            intake(files, 1, release=release)
        intake(files[:3] + files[:1], 1)
        bad = self.root / "SECRET.json"
        for changes in ({"previous": "wrong"}, {"candidate": "wrong"}, {"platform": "other"},
                        {"status": "failed"}, {"checks": ["global"]}, {"node": "v18.0.0"},
                        {"unexpected": "SECRET"}, {"git": "2.37.1"}, {"schema": True}):
            bad.write_text(json.dumps(row | changes))
            intake(files + [bad], 1)
        for raw in ("SECRET", " " * 4097, '{"schema":1,' + json.dumps(row)[1:]):
            bad.write_text(raw)
            intake(files + [bad], 1)

    def test_launchers(self):
        commands = {}
        if shutil.which("sh"):
            commands["darwin"] = ["sh", self.root / "verify-macos.sh"]
        shell = shutil.which("pwsh") or shutil.which("powershell")
        if shell:
            commands["win32"] = [shell, "-NoProfile", "-File", self.root / "verify-windows.ps1"]
        if PLATFORM != "linux":
            self.assertIn(PLATFORM, commands)
        for target, command in commands.items():
            if target != PLATFORM:
                self.invoke(*command, status=2)
        local = commands.get(PLATFORM, ["node", self.root / "verify.mjs", PLATFORM])
        report = self.invoke(*local, status=0)
        self.assertEqual(set(report), {"schema", "node", "npm", "python", "git", "platform",
                                       "arch", "candidate", "previous", "checks", "status"})
        self.assertEqual(report["checks"], ["global", "clean", "upgrade"])
        for key, pin in PINS.items():
            self.assertEqual(report[key], pin["sha256"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
