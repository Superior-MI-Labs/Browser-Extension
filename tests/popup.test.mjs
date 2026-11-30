import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {workspaceView,APPLICATIONS} from "../extension/core.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("toolbar popup replaces side panel without permission expansion",()=>{const m=JSON.parse(read("extension/manifest.json"));assert.equal(m.action.default_popup,"popup.html");assert.equal(m.options_page,"index.html");assert.equal("side_panel" in m,false);assert.equal(m.permissions.includes("sidePanel"),false);assert.equal(read("extension/worker.js").includes("sidePanel"),false);assert.ok(read("extension/popup.html").includes('src="popup.js"'));});
test("popup and workspace use shared safe view routing",()=>{for(const v of ["home","connections","modules","activity","updates"])assert.equal(workspaceView("#"+v),v);assert.equal(workspaceView("#https://evil.example"),"home");assert.equal(new Set(APPLICATIONS.map(a=>a.url)).size,APPLICATIONS.length);assert.ok(read("extension/ui.js").includes("APPLICATIONS"));assert.ok(read("extension/popup.js").includes("APPLICATIONS"));});
