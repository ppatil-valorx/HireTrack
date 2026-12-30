
const { spawn } = require('node:child_process');
const path = require('node:path');

const port = process.env.PORT || '3001';

const servePath = path.join(
  __dirname,
  'node_modules',
  'serve',
  'build',
  'main.js'
);

const server = spawn(
  process.execPath,
  [servePath, '-s', 'dist/hiretrack/browser', '-l', port],
  { stdio: 'inherit' }
);

server.on('error', (error) => {
  console.error('Failed to start frontend server:', error);
  process.exit(1);
});

server.on('exit', (code) => {
  process.exit(code ?? 1);
});
