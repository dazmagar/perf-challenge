const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootPackageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const workspaces = rootPackageJson.workspaces || [];
const check = process.argv.includes('--check');

const patterns = [...workspaces.map(ws => `${ws}/**/*.{js,json,md}`), 'scripts/**/*.js'];

const command = `npx prettier ${check ? '--check' : '--write'} --ignore-path .gitignore ${patterns.map(p => `"${p}"`).join(' ')}`;

try {
    execSync(command, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
} catch (error) {
    process.exit(error.status || 1);
}
