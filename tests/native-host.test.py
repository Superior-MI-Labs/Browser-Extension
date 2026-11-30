import importlib.util
import io
import json
from pathlib import Path
import struct
import unittest
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/"native"/(name+".py"))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
host=load("host")
install=load("install")
ORIGIN="chrome-extension://"+("a"*32)+"/"
def frame(value):
    data=json.dumps(value).encode("utf-8")
    return struct.pack("=I",len(data))+data
def invoke(value,origin=ORIGIN):
    return subprocess.run([sys.executable,"-I",str(ROOT/"native/host.py"),origin],input=frame(value),capture_output=True,timeout=3)
class NativeTests(unittest.TestCase):
    def test_roundtrip(self):
        for op,extra in [("diagnostic",{}),("echo",{"text":"héllo 🌎"})]:
            q={"version":1,"id":"one","operation":op,**extra}
            p=invoke(q);self.assertEqual(p.returncode,0,p.stderr)
            result=host.read_frame(io.BytesIO(p.stdout));self.assertEqual(result["id"],"one")
            if op=="echo":self.assertEqual(result["output"],extra)
            else:self.assertEqual(result["output"]["capabilities"],["diagnostic","echo","projects.list","projects.read"])
    def test_reject(self):
        for q in [{"version":True,"id":"one","operation":"diagnostic"},{"version":1,"id":"one","operation":"shell.exec"},{"version":1,"id":"one","operation":"diagnostic","path":"/etc/passwd"},{"version":1,"id":"one","operation":"echo","text":"é"*501}]:
            p=invoke(q);self.assertNotEqual(p.returncode,0);self.assertEqual(p.stdout,b"")
        self.assertNotEqual(invoke({"version":1,"id":"one","operation":"diagnostic"},"https://example.test/").returncode,0)
        for data in [b"",struct.pack("=I",8193),struct.pack("=I",4)+b"{}",struct.pack("=I",0)]:
            with self.assertRaises(ValueError):host.read_frame(io.BytesIO(data))
    def test_exact_read_grants(self):
        import os
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);(root/"allowed.txt").write_text("test",encoding="utf-8")
            (root/"other.txt").write_text("not granted",encoding="utf-8")
            info=root.stat();project={"root":t,"dev":info.st_dev,"ino":info.st_ino,"files":["allowed.txt"]}
            self.assertEqual(host.read_project_file(project,"allowed.txt"),"test")
            for name in ["other.txt","../other.txt","/etc/passwd",".git/config"]:
                with self.assertRaises(ValueError):host.read_project_file(project,name)
            (root/"allowed.txt").unlink()
            (root/"allowed.txt").symlink_to(root/"other.txt")
            with self.assertRaises(OSError):host.read_project_file(project,"allowed.txt")
            (root/"allowed.txt").unlink()
            os.link(root/"other.txt",root/"allowed.txt")
            with self.assertRaises(ValueError):host.read_project_file(project,"allowed.txt")
            (root/"allowed.txt").unlink()
            (root/"allowed.txt").write_bytes(b"x"*4097)
            with self.assertRaises(ValueError):host.read_project_file(project,"allowed.txt")
            (root/"allowed.txt").unlink()
            os.mkfifo(root/"allowed.txt")
            with self.assertRaises(ValueError):host.read_project_file(project,"allowed.txt")
            scope=root/"projects.json"
            host.save_scopes({"demo":project},scope)
            self.assertEqual(host.read_scopes(scope),{"demo":project})
            scope.chmod(0o644)
            with self.assertRaises(ValueError):host.read_scopes(scope)
    def test_manifest(self):
        with tempfile.TemporaryDirectory() as t:
            path,m=install.registration(t,"a"*32,ROOT/"native/host.py")
            self.assertEqual(path.parent.name,"NativeMessagingHosts");self.assertEqual(m["allowed_origins"],[ORIGIN])
            self.assertTrue(Path(m["path"]).is_absolute())
            with self.assertRaises(ValueError):install.registration(t,"*",ROOT/"native/host.py")
if __name__=="__main__":unittest.main()
