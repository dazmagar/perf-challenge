const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootPackageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const workspaces = rootPackageJson.workspaces || [];
const fix = process.argv.includes('--fix');

const patterns = [...workspaces.map(ws => `${ws}/**/*.js`), 'scripts/**/*.js'];

const command = `npx eslint ${fix ? '--fix' : ''} --ignore-pattern "**/node_modules/**" --ignore-pattern "**/package-lock.json" ${patterns.map(p => `"${p}"`).join(' ')}`;

try {
    execSync(command, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
} catch (error) {
    process.exit(error.status || 1);
}
