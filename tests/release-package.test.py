"""Negative tests for the development package consistency check."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
import warnings
import zipfile

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from verify_release import verify, SDK, PACKAGE, COMPANION

class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.dist=self.root/"dist"
        self.version="0.4.37"
        self.sources={
            "extension/manifest.json":json.dumps({"version":self.version}).encode(),
            "extension/worker.js":b"// fixture",
            "native/host.py":b"# fixture host",
            "native/install.py":b"# fixture installer",
            "docs/LOCAL-BRIDGE.md":b"# fixture guide",
            **{"website/sdk/"+name:name.encode() for name in SDK},
        }
        for name,data in self.sources.items():
            path=self.root/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(data)
        self.native=self.dist/"sdk/local-bridge-linux.zip"
        self.native.parent.mkdir(parents=True)
        self.write_zip(self.native,{
            "local-bridge-linux/host.py":self.sources["native/host.py"],
            "local-bridge-linux/install.py":self.sources["native/install.py"],
            "local-bridge-linux/README.md":self.sources["docs/LOCAL-BRIDGE.md"],
        })
        self.members={name:data for name,data in self.sources.items() if name.startswith("extension/")}
        self.members.update({"extension/sdk/"+name:self.sources["website/sdk/"+name] for name in SDK})
        self.members[COMPANION]=self.native.read_bytes()
        self.make_package()

    def write_zip(self,path,members):
        with zipfile.ZipFile(path,"w") as z:
            for name,data in members.items(): z.writestr(name,data)

    def write_metadata(self):
        self.metadata={"schema":1,"version":self.version,"package":PACKAGE,
                       "sha256":hashlib.sha256((self.dist/PACKAGE).read_bytes()).hexdigest()}
        (self.dist/"release.json").write_text(json.dumps(self.metadata))

    def make_package(self):
        self.write_zip(self.dist/PACKAGE,self.members)
        self.write_metadata()

    def test_exact_package(self):
        self.assertEqual(verify(self.root,self.dist),self.metadata)

    def test_stale_metadata(self):
        self.metadata["version"]="0.4.36"
        (self.dist/"release.json").write_text(json.dumps(self.metadata))
        with self.assertRaisesRegex(ValueError,"metadata"): verify(self.root,self.dist)

    def test_forged_digest(self):
        self.metadata["sha256"]="0"*64
        (self.dist/"release.json").write_text(json.dumps(self.metadata))
        with self.assertRaisesRegex(ValueError,"metadata"): verify(self.root,self.dist)

    def test_rehashed_tampered_worker(self):
        self.members["extension/worker.js"]=b"changed code"
        self.make_package()
        with self.assertRaisesRegex(ValueError,"source mismatch"): verify(self.root,self.dist)

    def test_rehashed_unexpected_entry(self):
        self.members["../unexpected"]=b"invalid"
        self.make_package()
        with self.assertRaisesRegex(ValueError,"unexpected"): verify(self.root,self.dist)

    def test_duplicate_entry(self):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore",UserWarning)
            with zipfile.ZipFile(self.dist/PACKAGE,"a") as z:
                z.writestr("extension/worker.js",b"duplicate")
        self.write_metadata()
        with self.assertRaisesRegex(ValueError,"duplicate"): verify(self.root,self.dist)

    def test_mismatched_native_package(self):
        self.members[COMPANION]=b"wrong companion"
        self.make_package()
        with self.assertRaisesRegex(ValueError,"source mismatch"): verify(self.root,self.dist)

    def test_native_source_mismatch(self):
        (self.root/"native/host.py").write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError,"Native companion: source mismatch"): verify(self.root,self.dist)

    def test_symlink_source(self):
        worker=self.root/"extension/worker.js"
        worker.unlink()
        worker.symlink_to(self.root/"native/host.py")
        with self.assertRaisesRegex(ValueError,"Unsafe"): verify(self.root,self.dist)

if __name__=="__main__":
    unittest.main()
