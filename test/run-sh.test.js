import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('run.sh does not warn when .awsp has not been created', () => {
  const homeDir = mkdtempSync(join(tmpdir(), 'awsp-home-'));
  const binDir = mkdtempSync(join(tmpdir(), 'awsp-bin-'));
  const promptPath = join(binDir, '_awsp_prompt');

  writeFileSync(promptPath, '#!/bin/sh\nexit 0\n');
  chmodSync(promptPath, 0o755);

  try {
    const result = spawnSync('/bin/sh', ['-c', '. ./run.sh'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: {
        ...process.env,
        AWS_PROFILE: 'dev',
        HOME: homeDir,
        PATH: `${binDir}:${process.env.PATH}`,
      },
    });

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
  } finally {
    rmSync(homeDir, { recursive: true, force: true });
    rmSync(binDir, { recursive: true, force: true });
  }
});

test('run.sh passes command arguments to _awsp_prompt', () => {
  const homeDir = mkdtempSync(join(tmpdir(), 'awsp-home-'));
  const binDir = mkdtempSync(join(tmpdir(), 'awsp-bin-'));
  const promptPath = join(binDir, '_awsp_prompt');
  const argsPath = join(homeDir, 'args.txt');

  writeFileSync(promptPath, `#!/bin/sh\nprintf '%s\\n' "$@" > "${argsPath}"\n`);
  chmodSync(promptPath, 0o755);

  try {
    const result = spawnSync('/bin/sh', ['-c', '. ./run.sh --add chunk'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: homeDir,
        PATH: `${binDir}:${process.env.PATH}`,
      },
    });

    assert.equal(result.status, 0);
    assert.equal(result.stderr, '');
    assert.equal(readFileSync(argsPath, 'utf8'), '--add\nchunk\n');
  } finally {
    rmSync(homeDir, { recursive: true, force: true });
    rmSync(binDir, { recursive: true, force: true });
  }
});
