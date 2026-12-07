// common.js – gemeinsame Konstanten für native-host.js und mcp-server.js.
'use strict';
const os = require('os');
const path = require('path');

const user = os.userInfo().username.replace(/[^A-Za-z0-9_.-]/g, '_');

// LOTSE_BRIDGE_PIPE nur für Tests, damit sie eine laufende echte Brücke nicht stören.
const PIPE = process.env.LOTSE_BRIDGE_PIPE || (process.platform === 'win32'
  ? `\\\\.\\pipe\\lotse-bridge-${user}`
  : path.join(os.tmpdir(), `lotse-bridge-${user}.sock`));

const DATA_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'),
  'Lotse'
);
const TOKEN_FILE = path.join(DATA_DIR, 'bridge-token');

// Version kommt aus dem Extension-Manifest (im Build wird nur die Versionsnummer eingebettet).
const { version: VERSION } = require('../lotse/manifest.json');

module.exports = { PIPE, DATA_DIR, TOKEN_FILE, VERSION };
