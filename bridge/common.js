// common.js – gemeinsame Konstanten für native-host.js und mcp-server.js.
'use strict';
const os = require('os');
const path = require('path');

const user = os.userInfo().username.replace(/[^A-Za-z0-9_.-]/g, '_');

const PIPE = process.platform === 'win32'
  ? `\\\\.\\pipe\\lotse-bridge-${user}`
  : path.join(os.tmpdir(), `lotse-bridge-${user}.sock`);

const DATA_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'),
  'Lotse'
);
const TOKEN_FILE = path.join(DATA_DIR, 'bridge-token');

module.exports = { PIPE, DATA_DIR, TOKEN_FILE, VERSION: '0.2.0' };
