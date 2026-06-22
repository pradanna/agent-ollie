/**
 * Whitelist Configuration
 * Defines allowed commands, apps, and paths for security.
 */

const path = require('path');
const os = require('os');

const whitelist = {
  // ─── Owner Phone ─────────────────────────────────────────────────

  ownerPhone: process.env.OWNER_PHONE || '',

  // ─── Allowed Applications ────────────────────────────────────────

  apps: {
    chrome: { cmd: 'start chrome', description: 'Google Chrome' },
    firefox: { cmd: 'start firefox', description: 'Mozilla Firefox' },
    edge: { cmd: 'start msedge', description: 'Microsoft Edge' },
    vscode: { cmd: 'code', description: 'Visual Studio Code' },
    notepad: { cmd: 'start notepad', description: 'Notepad' },
    explorer: { cmd: 'start explorer', description: 'File Explorer' },
    calculator: { cmd: 'start calc', description: 'Calculator' },
    terminal: { cmd: 'start wt', description: 'Windows Terminal' },
    paint: { cmd: 'start mspaint', description: 'Paint' },
    snip: { cmd: 'start snippingtool', description: 'Snipping Tool' },
    taskmanager: { cmd: 'start taskmgr', description: 'Task Manager' },
    spotify: { cmd: 'start spotify:', description: 'Spotify' },
  },

  // ─── Allowed Terminal Commands (prefix match) ────────────────────

  allowedCommands: [
    'dir',
    'echo',
    'type',
    'hostname',
    'ipconfig',
    'systeminfo',
    'tasklist',
    'whoami',
    'date',
    'time',
    'ping',
    'nslookup',
    'tracert',
    'netstat',
    'wmic',
    'powershell -Command Get-',
    'powershell -Command Get-Process',
    'powershell -Command Get-Service',
    'powershell -Command Get-ChildItem',
    'powershell -Command Get-Content',
    'powershell -Command Get-Date',
    'npm',
    'node',
    'git status',
    'git log',
    'git branch',
    'git diff',
    'taskkill',
    // Specific PowerShell patterns used by executor modules
    'powershell -c "Add-Type -AssemblyName System.Windows.Forms',  // mouse control
    'powershell -c "Set-Clipboard',                                  // type_text via clipboard
    'powershell -c "(new-object -com wscript.shell)',                // media control & key press
    'powershell -c "$w = new-object -com wscript.shell',             // volume control
    'powershell -c "$signature',                                      // mouse click
    'powershell -c "\\n',                                              // PowerShell search (Invoke-WebRequest)
    'start "" "https://www.youtube.com/results',                      // YouTube search & play
  ],

  // ─── Blocked Commands (always denied) ────────────────────────────

  blockedCommands: [
    'format',
    'del /s',
    'rd /s',
    'rmdir /s',
    'rm -rf',
    'Remove-Item -Recurse',
    'shutdown',
    'restart',
    'reg delete',
    'regedit',
    'diskpart',
    'bcdedit',
    'sfc',
    'dism',
    'net user',
    'net localgroup',
    'cipher /w',
    'takeown',
    'icacls',
  ],

  // ─── Allowed File Paths (read/write operations) ──────────────────

  allowedPaths: [
    path.resolve(os.homedir(), 'Desktop'),
    path.resolve(os.homedir(), 'Documents'),
    path.resolve(os.homedir(), 'Downloads'),
    path.resolve('c:\\PROJECT'),
  ],

  /**
   * Check if a file path is within allowed directories.
   */
  isPathAllowed(filePath) {
    const resolved = path.resolve(filePath);
    return this.allowedPaths.some((allowed) => resolved.startsWith(allowed));
  },

  /**
   * Check if a terminal command is allowed.
   */
  isCommandAllowed(cmd) {
    const lower = cmd.toLowerCase().trim();

    // Check blocked list first
    if (this.blockedCommands.some((blocked) => lower.includes(blocked.toLowerCase()))) {
      return false;
    }

    // Check allowed list
    return this.allowedCommands.some((allowed) => lower.startsWith(allowed.toLowerCase()));
  },
};

module.exports = whitelist;
