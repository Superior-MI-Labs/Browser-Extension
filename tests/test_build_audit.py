"""Negative packaging contract tests; no browser or network required."""
import copy
import hashlib
import runpy
import sys
from zipfile import ZipFile
from unittest.mock import patch
import json
import shutil
import tempfile
import unittest
from pathlib import Path

from scripts.build import ROOT, build, package_sources, validate_manifest


class PackagingTests(unittest.TestCase):
    def setUp(self):
        self.manifest = json.loads((ROOT / "extension/manifest.json").read_text())
        self.version = self.manifest["version"]

    def test_exact_manifest_boundary(self):
        validate_manifest(self.manifest, self.version)
        for field, value in (
            ("permissions", ["storage", "tabs"]),
            ("host_permissions", ["https://example.test/*"]),
            ("content_security_policy", {"extension_pages": "script-src 'self'; object-src 'none'"}),
            ("background", {"service_worker": "remote.js", "type": "module"}),
            ("action", {"default_popup": "other.html"}),
            ("key", "other-installation"),
            ("update_url", "https://example.test/update")
        ):
            changed = copy.deepcopy(self.manifest)
            changed[field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate_manifest(changed, self.version)
        with self.assertRaises(ValueError):
            validate_manifest(self.manifest, "9.9.9")

    def test_unreviewed_file_or_symlink_denied(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "extension"
            shutil.copytree(ROOT / "extension", source)
            self.assertTrue(package_sources(source))
            bad = source / "qualification"
            bad.mkdir()
            (bad / "fixture.js").write_text("test")
            with self.assertRaises(ValueError):
                package_sources(source)
            shutil.rmtree(bad)
            linked = source / "engine" / "extra.js"
            linked.symlink_to(source / "main.js")
            with self.assertRaises(ValueError):
                package_sources(source)

    def test_reproducible_archive_and_receipt(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shutil.copytree(ROOT / "extension", root / "extension")
            shutil.copy2(ROOT / "package.json", root / "package.json")
            first = build(root)
            contents = (root / "dist" / first["package"]).read_bytes()
            second = build(root)
            self.assertEqual(first, second)
            self.assertEqual(contents, (root / "dist" / second["package"]).read_bytes())
            self.assertEqual(first["sourceFiles"], len(package_sources(root / "extension")))


class AccountPackagingTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = root = Path(tmp.name)
        shutil.copytree(ROOT / "extension", root / "extension")
        shutil.copy2(ROOT / "package.json", root / "package.json")
        self.overlay = root / "qualification/first-party-desktop"
        self.binding = root / "qualification/first-party-desktop-binding.json"
        shutil.copytree(ROOT / "qualification/first-party-desktop", self.overlay)
        shutil.copy2(ROOT / "qualification" / self.binding.name, self.binding)
        with patch.object(sys, "path", [str(ROOT / "scripts"), *sys.path]):
            self.assemble = runpy.run_path(str(ROOT / "scripts/build-first-party-desktop.py"))["build"]

    def test_reject_unreviewed_inputs_and_links(self):
        extra = self.overlay / "fixture.js"
        extra.write_text("fixture")
        with self.assertRaises(ValueError):
            self.assemble(self.root)
        extra.unlink()
        for path in (self.binding, self.overlay / "client.js", self.overlay / "entry.css", self.overlay):
            with self.subTest(path=path.name):
                copy_path = self.root / path.name
                path.rename(copy_path)
                path.symlink_to(copy_path)
                with self.assertRaises(ValueError):
                    self.assemble(self.root)
                path.unlink()
                copy_path.rename(path)
        self.assertFalse((self.root / "dist").exists())

    def test_reject_worker_version_drift(self):
        path = self.overlay / "record-keys.js"
        path.write_text(path.read_text().replace("export const ACCOUNT_BUILD=", "export const PRIOR_BUILD="))
        with self.assertRaisesRegex(ValueError, "worker version"):
            self.assemble(self.root)
        self.assertFalse((self.root / "dist").exists())

    def test_reject_invalid_binding(self):
        original = json.loads(self.binding.read_text())
        for field, value in (("schema", True), ("track", "release"), ("origin", "https://example.test"),
                             ("gatewayCommit", "main"), ("gatewayCI", True), ("gatewayCI", 0),
                             ("gatewayCI", -1), ("protocol", "smi.desktop-auth.v7")):
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                self.binding.write_text(json.dumps({**original, field: value}))
                self.assemble(self.root)
        self.assertFalse((self.root / "dist").exists())

    def test_distinct_staging_receipt_and_archive(self):
        local = build(self.root)
        receipt = self.assemble(self.root)
        dist = self.root / "dist"
        self.assertIs(receipt["release"], False)
        self.assertEqual(receipt, json.loads((dist / "first-party-test-receipt.json").read_text()))
        self.assertEqual(receipt["track"], "first-party-desktop-staging")
        self.assertNotEqual(receipt["sourceTreeSha256"], local["sourceTreeSha256"])
        self.assertEqual(receipt, self.assemble(self.root))
        for name, info in ((local["package"], local), (receipt["archive"], receipt)):
            self.assertEqual(hashlib.sha256((dist / name).read_bytes()).hexdigest(), info["sha256"])
            with ZipFile(dist / name) as archive:
                paths = [{"path": p, "sha256": hashlib.sha256(archive.read(p)).hexdigest()} for p in sorted(archive.namelist())]
                digest = hashlib.sha256(json.dumps(paths, separators=(",", ":")).encode()).hexdigest()
                self.assertEqual(info["sourceTreeSha256"], digest)
                self.assertEqual(info["sourceFiles"], len(paths))
                self.assertFalse(any("fixture" in p for p in archive.namelist()))
                self.assertEqual(any(p.startswith("account/") for p in archive.namelist()), info is receipt)
                self.assertEqual("key" in json.loads(archive.read("manifest.json")), info is receipt)


if __name__ == "__main__":
    unittest.main()
