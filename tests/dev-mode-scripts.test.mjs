import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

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
