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
            else:self.assertEqual(result["output"]["capabilities"],host.CAPABILITIES)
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
    def test_inspect_and_search_grants(self):
        import os
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            (root/"notes.txt").write_text("hello\nworld\n"+"hello\n"*22,encoding="utf-8")
            (root/"secret.txt").write_text("hello PRIVATE",encoding="utf-8")
            (root/"gone.txt").write_text("hello",encoding="utf-8")
            info=root.stat()
            project={"root":t,"dev":info.st_dev,"ino":info.st_ino,"files":["notes.txt","gone.txt"]}
            (root/"gone.txt").unlink()
            self.assertEqual(host.inspect_project_file(project,"notes.txt")["lines"],24)
            with self.assertRaises(ValueError):host.inspect_project_file(project,"secret.txt")
            result=host.search_project(project,"hello")
            self.assertEqual(result["matches"],[{"file":"notes.txt","lines":[1]+list(range(3,22)),"truncated":True}])
            self.assertEqual(result["unavailable"],["gone.txt"])
            for query in ["","\n","é"*65,123]:
                with self.assertRaises(ValueError):host.search_project(project,query)
            (root/"notes.txt").unlink()
            (root/"notes.txt").symlink_to(root/"secret.txt")
            self.assertEqual(host.search_project(project,"hello")["matches"],[])
            self.assertEqual(host.search_project(project,"hello")["unavailable"],["notes.txt","gone.txt"])
    def test_directory_listing_is_separate_bounded_grant(self):
        import os
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            (root/"src").mkdir()
            (root/"src"/"file.txt").write_text("secret",encoding="utf-8")
            (root/".hidden").write_text("hidden",encoding="utf-8")
            (root/"notes.txt").write_text("allowed",encoding="utf-8")
            (root/"link").symlink_to(root/"src",target_is_directory=True)
            os.mkfifo(root/"pipe")
            i=root.stat()
            project={"root":t,"dev":i.st_dev,"ino":i.st_ino,"files":["notes.txt"]}
            with self.assertRaises(ValueError):host.list_project_entries(project,"")
            project["listDirectory"]=True
            self.assertEqual(host.list_project_entries(project,""),{"entries":[{"name":"src","kind":"directory"},{"name":"notes.txt","kind":"file"}],"truncated":False})
            self.assertEqual(host.list_project_entries(project,"src")["entries"],[{"name":"file.txt","kind":"file"}])
            with self.assertRaises(ValueError):host.read_project_file(project,"src/file.txt")
            for directory in ["../","/etc",".hidden","src/../"]:
                with self.assertRaises(ValueError):host.list_project_entries(project,directory)
            with self.assertRaises(OSError):host.list_project_entries(project,"link")
            for n in range(60):(root/f"entry-{n}").touch()
            out=host.list_project_entries(project,"")
            self.assertEqual(len(out["entries"]),48)
            self.assertTrue(out["truncated"])
            scope=root/"projects.json"
            host.save_scopes({"demo":project},scope)
            self.assertEqual(host.read_scopes(scope),{"demo":project})
            project["listDirectory"]=False
            host.save_scopes({"demo":project},scope)
            with self.assertRaises(ValueError):host.read_scopes(scope)
    def test_system_summary_and_strict_envelope(self):
        q={"version":1,"id":"one","operation":"system.summary"}
        p=invoke(q);self.assertEqual(p.returncode,0,p.stderr)
        out=host.read_frame(io.BytesIO(p.stdout))["output"]
        self.assertEqual(set(out),{"os","architecture","logicalCpus"})
        self.assertGreaterEqual(out["logicalCpus"],1)
        self.assertNotEqual(invoke({**q,"path":"/"}).returncode,0)
    def test_manifest(self):
        with tempfile.TemporaryDirectory() as t:
            path,m=install.registration(t,"a"*32,ROOT/"native/host.py")
            self.assertEqual(path.parent.name,"NativeMessagingHosts");self.assertEqual(m["allowed_origins"],[ORIGIN])
            self.assertTrue(Path(m["path"]).is_absolute())
            with self.assertRaises(ValueError):install.registration(t,"*",ROOT/"native/host.py")
if __name__=="__main__":unittest.main()
