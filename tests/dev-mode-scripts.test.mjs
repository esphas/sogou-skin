import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const windowsDir = new URL('../scripts/windows/', import.meta.url);

test('release H5 developer mode scripts are UTF-8 no-BOM CRLF with required safety checks', async () => {
  const enableRaw = await fs.readFile(new URL('enable-h5-dev-mode.cmd', windowsDir));
  const disableRaw = await fs.readFile(new URL('disable-h5-dev-mode.cmd', windowsDir));

  for (const [name, raw] of [
    ['enable-h5-dev-mode.cmd', enableRaw],
    ['disable-h5-dev-mode.cmd', disableRaw]
  ]) {
    assert.ok(!(raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf), `${name}: must not have UTF-8 BOM`);
    const text = raw.toString('utf8');
    assert.ok(text.includes('\r\n'), `${name}: must use CRLF`);
    assert.ok(!/(?<!\r)\n/.test(text), `${name}: must not contain lone LF`);
    assert.match(text, /chcp 65001 >nul/);
    const mainIdx = text.indexOf('\r\n:main\r\n');
    assert.ok(mainIdx > 0, `${name}: must bootstrap UTF-8 sub-cmd before :main`);
    const bootstrap = text.slice(0, mainIdx);
    assert.ok(/^[\x00-\x7f]+$/.test(bootstrap), `${name}: bootstrap before :main must be pure ASCII`);
    assert.match(bootstrap, /cmd \/d \/c ""%%__SELF%%""/);
    assert.match(text, /net session >nul 2>&1/);
    assert.match(text, /set "KEY=HKLM\\SOFTWARE\\SogouInput"/);
    assert.match(text, /set "VALUE=H5DevEnable"/);
    assert.match(text, /reg query "%KEY%" \/reg:32/);
    assert.match(text, /REG_DWORD/);
    assert.doesNotMatch(text, /backup|state\\h5/i);
  }

  assert.match(
    enableRaw.toString('utf8'),
    /reg add "%KEY%" \/v "%VALUE%" \/t REG_DWORD \/d 1 \/f \/reg:32/
  );
  assert.match(
    disableRaw.toString('utf8'),
    /reg delete "%KEY%" \/v "%VALUE%" \/f \/reg:32/
  );
});

test('release H5 developer mode scripts parse cleanly under initial CP936 without 1024-byte UTF-8 truncation', { skip: process.platform !== 'win32' }, async () => {
  const prevCpMatch = execFileSync('cmd.exe', ['/c', 'chcp'], { encoding: 'utf8' }).match(/(\d+)/);
  const prevCp = prevCpMatch ? prevCpMatch[1] : '65001';
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sogou-cmd-cp936-'));
  const nestedDir = path.join(tmpDir, '中文 目录 & (测试!)');
  await fs.mkdir(nestedDir);

  const cases = [
    {
      name: 'enable-h5-dev-mode.cmd',
      mutate: (s) =>
        s
          .replace('net session >nul 2>&1', 'where cmd   >nul 2>&1')
          .replace('reg query "%KEY%" /reg:32 >nul 2>&1', 'where cmd                 >nul 2>&1')
          .replace('reg query "%KEY%" /v "%VALUE%" /reg:32 2^>nul', 'echo H5DevEnable REG_DWORD 0x1               ')
          .replace('reg add "%KEY%" /v "%VALUE%" /t REG_DWORD /d 1 /f /reg:32 >nul', 'where cmd >nul 2>&1                                           ')
          .replaceAll('pause\r\n', 'rem p\r\n'),
      expectOut: '请重新应用皮肤或重启搜狗输入法以生效。'
    },
    {
      name: 'disable-h5-dev-mode.cmd',
      mutate: (s) =>
        s
          .replace('net session >nul 2>&1', 'where cmd   >nul 2>&1')
          .replace('reg query "%KEY%" /reg:32 >nul 2>&1', 'where cmd                 >nul 2>&1')
          .replace('reg query "%KEY%" /v "%VALUE%" /reg:32 >nul 2>&1', 'where cmd                              >nul 2>&1')
          .replace('reg query "%KEY%" /v "%VALUE%" /reg:32 2^>nul', 'echo H5DevEnable REG_DWORD 0x1               ')
          .replace('reg delete "%KEY%" /v "%VALUE%" /f /reg:32 >nul', 'where cmd >nul 2>&1                            ')
          .replaceAll('pause\r\n', 'rem p\r\n'),
      expectOut: '已关闭搜狗输入法 H5 开发者模式（已删除 HKLM\\SOFTWARE\\SogouInput\\H5DevEnable）。'
    }
  ];

  try {
    for (const item of cases) {
      const raw = await fs.readFile(new URL(item.name, windowsDir), 'utf8');
      const scriptPath = path.join(nestedDir, item.name);
      await fs.writeFile(scriptPath, item.mutate(raw), 'utf8');

      execFileSync('cmd.exe', ['/c', 'chcp 936 >nul']);
      const res = spawnSync('cmd.exe', ['/c', `""${scriptPath}""`], {
        windowsVerbatimArguments: true,
        encoding: 'utf8'
      });
      assert.equal(res.status, 0, `${item.name}: unexpected exit code ${res.status}, stderr=${res.stderr}`);
      assert.equal(res.stderr, '', `${item.name}: unexpected stderr under CP936`);
      assert.ok(res.stdout.includes(item.expectOut), `${item.name}: missing expected message in stdout:\n${res.stdout}`);
    }
  } finally {
    execFileSync('cmd.exe', ['/c', `chcp ${prevCp} >nul`]);
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
