'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const modules = path.join(__dirname, 'node_modules');
const vendor = path.join(root, 'vendor');

const packages = ['three', 'three-mesh-bvh'];

fs.mkdirSync(vendor, { recursive: true });

for (const name of packages) {
    const source = path.join(modules, name);
    const destination = path.join(vendor, name);

    if (!fs.existsSync(source)) {
        throw new Error('Package not found: ' + name);
    }

    fs.rmSync(destination, {
        recursive: true,
        force: true
    });

    fs.cpSync(source, destination, {
        recursive: true
    });

    console.log('[ZDE] Copied: ' + name);
}

console.log('[ZDE] vendor ready!');
