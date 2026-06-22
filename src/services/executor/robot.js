const { runCommand } = require('./terminal');

/**
 * Move mouse to specific coordinates (X, Y).
 */
async function moveMouse(x, y) {
  const psCommand = `[System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y})`;
  await runCommand(`powershell -c "Add-Type -AssemblyName System.Windows.Forms; ${psCommand}"`);
  return { message: `Mouse digeser ke (${x}, ${y}) 🖱️` };
}

/**
 * Click mouse button (left, right).
 */
async function clickMouse(button = 'left') {
  const flag = button.toLowerCase() === 'right' ? '0x0008 | 0x0010' : '0x0002 | 0x0004';
  const psCommand = `
    $signature = '[DllImport("user32.dll")] public static extern void mouse_event(int flags, int dx, int dy, int cButtons, int dwExtraInfo);';
    $type = Add-Type -MemberDefinition $signature -Name "Win32MouseEvent" -Namespace "Win32Functions" -PassThru;
    $type::mouse_event(${flag}, 0, 0, 0, 0);
  `;
  await runCommand(`powershell -c "${psCommand.replace(/\n/g, '')}"`);
  return { message: `Klik ${button} berhasil 🖱️` };
}

/**
 * Type text automatically using Clipboard (Paste method).
 * This is the most reliable way to handle Emojis and long text.
 */
async function typeText(text) {
  if (!text) return { message: 'Tidak ada teks untuk diketik.' };

  // Escaping single quotes for PowerShell string
  const escapedText = text.replace(/'/g, "''");
  
  // 1. Set Clipboard content (UTF8 safe)
  // 2. Activate Notepad
  // 3. Paste (Ctrl+V)
  const psCommand = `
    Set-Clipboard -Value '${escapedText}';
    $wshell = New-Object -ComObject WScript.Shell;
    if ($wshell.AppActivate('Notepad')) {
      Start-Sleep -m 500;
      $wshell.SendKeys('^v');
    } else {
      # Fallback: Just paste wherever focus is
      $wshell.SendKeys('^v');
    }
  `;

  await runCommand(`powershell -c "${psCommand.replace(/\n/g, ' ')}"`);
  return { message: `Teks berhasil di-paste ke layar 📋✨` };
}

/**
 * Press a special key (e.g., {ENTER}, {TAB}, {ESC}).
 */
async function pressKey(key) {
  const psCommand = `(new-object -com wscript.shell).SendKeys('${key}')`;
  await runCommand(`powershell -c "${psCommand}"`);
  return { message: `Tombol ${key} ditekan ⌨️` };
}

module.exports = { moveMouse, clickMouse, typeText, pressKey };
