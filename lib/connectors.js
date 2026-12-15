// Reads Claude Code's list of connectors, for the first-run journey. A connector is an MCP server, and
// `claude mcp list` prints one line for each, such as "claude.ai Gmail: https://... - ✔ Connected".
const fs = require('fs');
const os = require('os');
const path = require('path');

// Each connector as { name, state }, where state is 'connected', 'signin' or 'failed'. The address in the
// middle of the line is left out, because the journey has no use for it.
function parseConnectors(text) {
  const connectors = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').trim();
    const m = line.match(/^(.+?):\s+\S.*\s-\s+(.+)$/);
    if (!m) continue;
    const status = m[2].toLowerCase();
    const state = status.includes('connected') && !status.includes('not connected') ? 'connected' : /auth|sign|login/.test(status) ? 'signin' : 'failed';
    connectors.push({ name: m[1].trim(), state });
  }
  return connectors;
}

// The names of the apps in the Applications folders, without ".app". Listing them needs no permission.
function installedApps(folders = ['/Applications', path.join(os.homedir(), 'Applications')]) {
  const names = new Set();
  for (const dir of folders) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const e of entries) if (e.endsWith('.app')) names.add(e.slice(0, -4));
  }
  return [...names].sort();
}

// Reads the answer to `claude auth status --json`. `run` is { code, stdout, stderr, error } from running it.
// signedIn is true or false, or null when this copy of Claude Code cannot say.
function parseAuth(run) {
  const missing = Boolean(run.error) || run.code === 127 || /command not found|not found: claude|No such file/i.test(run.stderr || '');
  if (missing) return { installed: false, signedIn: false };
  const text = String(run.stdout || '');
  try {
    const status = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return { installed: true, signedIn: typeof status.loggedIn === 'boolean' ? status.loggedIn : null };
  } catch {
    return { installed: true, signedIn: null };
  }
}

module.exports = { parseConnectors, installedApps, parseAuth };
