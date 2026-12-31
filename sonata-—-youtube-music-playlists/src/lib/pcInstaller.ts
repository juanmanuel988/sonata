export function getSafeAppOrigin(): string {
  try {
    const url = new URL(window.location.href);
    if (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(url.origin)
    ) {
      return url.origin;
    }
  } catch {
    // fallback below
  }
  return 'https://ais-pre-x6264fdqv53fnqe32chnk4-42646052210.us-east5.run.app';
}

export function downloadWindowsInstallerScript(): void {
  const appUrl = getSafeAppOrigin();
  const lines = [
    '@echo off',
    'setlocal',
    `set "APP_URL=${appUrl}"`,
    'set "BROWSER="',
    '',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" set "BROWSER=%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe"',
    'if not defined BROWSER if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe"',
    'if not defined BROWSER if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" set "BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe"',
    '',
    'if not defined BROWSER (',
    '  echo No se encontro Chrome ni Edge. Abriendo Sonata en tu navegador...',
    '  start "" "%APP_URL%"',
    '  exit /b',
    ')',
    '',
    'echo Instalando accesos directos de Sonata en Windows...',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $targets = @([Environment]::GetFolderPath(\'Desktop\'), [Environment]::GetFolderPath(\'Programs\')); foreach ($dir in $targets) { if ($dir) { $lnk = Join-Path $dir \'Sonata.lnk\'; $s = $ws.CreateShortcut($lnk); $s.TargetPath = \'%BROWSER%\'; $s.Arguments = \'--app=%APP_URL%\'; $s.WorkingDirectory = Split-Path \'%BROWSER%\'; $s.Description = \'Sonata - YouTube Music\'; $s.Save() } }"',
    '',
    'echo Abriendo Sonata...',
    'start "" "%BROWSER%" "--app=%APP_URL%"',
    'endlocal',
    '',
  ];

  const content = lines.join('\r\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Instalar-Sonata-PC.bat';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
