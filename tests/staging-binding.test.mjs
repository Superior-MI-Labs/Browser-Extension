import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash, createPublicKey} from "node:crypto";
import {readFileSync} from "node:fs";
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const binding = read("../qualification/staging-binding.json");
const runtime = read("../extension/manifest.json");
const oldId = "dcphfalpppkbooifaphmhnkehdnmibal";

test("qualification binding is an exact and distinct unpacked extension identity", () => {
  assert.deepEqual(Object.keys(binding).sort(), ["extensionId","publicKey","redirectPath","redirectUri","schema","track"]);
  assert.equal(binding.schema, 1);
  assert.equal(binding.track, "rebuild-account-qualification-only");
  const key = Buffer.from(binding.publicKey, "base64");
  assert.equal(key.toString("base64"), binding.publicKey);
  assert.equal(createPublicKey({key,format:"der",type:"spki"}).asymmetricKeyType, "rsa");
  const id = createHash("sha256").update(key).digest("hex").slice(0,32).split("").map(c=>String.fromCharCode(97+parseInt(c,16))).join("");
  assert.equal(binding.extensionId,id);
  assert.notEqual(id,oldId);
  assert.equal(binding.redirectPath,"oauth/rebuild-qualification");
  assert.equal(binding.redirectUri,`https://${id}.chromiumapp.org/${binding.redirectPath}`);
});

test("qualification identity and permissions cannot replace the packaged desktop identity", () => {
  assert.equal(Object.hasOwn(runtime,"key"), false);
  assert.deepEqual(runtime.permissions,["storage"]);
  assert.equal(Object.hasOwn(runtime,"host_permissions"), false);
  assert.equal(Object.hasOwn(runtime,"optional_host_permissions"), false);
  assert.match(runtime.content_security_policy.extension_pages,/connect-src 'none'/);
});
