import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {layout} from "../extension/layout.js";
test("bridge graph and lab handlers are mounted at module scope",()=>{const ui=readFileSync(new URL("../extension/ui.js",import.meta.url),"utf8");assert.match(ui,/^function renderGraph\(\)/m);assert.match(ui,/^function renderLab\(\)/m);assert.match(ui,/^async function labCommand\(/m);for(const id of ["lab-panel","lab-summary","lab-guidance","lab-last-check","lab-refresh","lab-endpoints","lab-install","extension-id","lab-events"])assert.ok(layout.includes('id="'+id+'"'));assert.match(ui,/renderGraph\(\);/);});
