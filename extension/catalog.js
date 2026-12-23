import {createRegistry} from './engine/registry.js';
import {workspace} from './apps/workspace.js';
import {apps} from './apps/apps.js';
import {appearance} from './apps/appearance.js';
import {lab} from './apps/lab.js';
import {system} from './apps/system.js';
import {connections} from './apps/connections.js';
export const registry=createRegistry([workspace,apps,appearance,lab,system,connections]);
