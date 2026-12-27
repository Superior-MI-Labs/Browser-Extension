"""Negative packaging contract tests; no browser or network required."""
import copy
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


if __name__ == "__main__":
    unittest.main()
