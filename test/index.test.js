import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  buildProfileActionChoices,
  buildProfileQuestion,
  deleteProfileFromData,
  formatImportedCredentials,
  parseImportedCredentials,
  parseAssumeRoleCredentials,
  parseProfiles,
  profileValueForConfig,
  removeProfileSection,
  shouldContinueAfterProfileAction,
  upsertProfileSection,
} from '../index.js';

test('parseProfiles returns named AWS config profiles plus default', () => {
  const config = [
    '[default]',
    'region = us-east-1',
    '',
    '[profile dev]',
    'region = us-west-2',
    '',
    '[profile prod-admin]',
    'region = ap-southeast-1',
  ].join('\n');

  assert.deepEqual(parseProfiles(config), ['dev', 'prod-admin', 'default']);
});

test('profileValueForConfig stores default as an empty value', () => {
  assert.equal(profileValueForConfig('default'), '');
  assert.equal(profileValueForConfig('dev'), 'dev');
});

test('parseAssumeRoleCredentials extracts STS credentials', () => {
  const credentials = parseAssumeRoleCredentials(JSON.stringify({
    Credentials: {
      AccessKeyId: 'ASIAEXAMPLE',
      SecretAccessKey: 'secret/example',
      SessionToken: 'session-token',
      Expiration: '2026-05-04T11:45:34+00:00',
    },
  }));

  assert.deepEqual(credentials, {
    accessKeyId: 'ASIAEXAMPLE',
    secretAccessKey: 'secret/example',
    sessionToken: 'session-token',
  });
});

test('parseAssumeRoleCredentials extracts JSON from pasted terminal output', () => {
  const credentials = parseAssumeRoleCredentials([
    '╰─$ aws sts assume-role --role-arn arn:aws:iam::123456789012:role/target --role-session-name target',
    '{',
    '  "Credentials": {',
    '    "AccessKeyId": "ASIAEXAMPLE",',
    '    "SecretAccessKey": "secret/example",',
    '    "SessionToken": "session-token"',
    '  }',
    '}',
  ].join('\n'));

  assert.deepEqual(credentials, {
    accessKeyId: 'ASIAEXAMPLE',
    secretAccessKey: 'secret/example',
    sessionToken: 'session-token',
  });
});

test('parseAssumeRoleCredentials rejects invalid JSON', () => {
  assert.throws(
    () => parseAssumeRoleCredentials('{not json'),
    /Invalid assume-role JSON\./,
  );
});

test('parseAssumeRoleCredentials requires all credential fields', () => {
  assert.throws(
    () => parseAssumeRoleCredentials(JSON.stringify({ Credentials: { AccessKeyId: 'ASIAEXAMPLE' } })),
    /Assume-role JSON must include Credentials\.AccessKeyId, Credentials\.SecretAccessKey, and Credentials\.SessionToken\./,
  );
});

test('parseImportedCredentials extracts pasted static access keys', () => {
  const credentials = parseImportedCredentials([
    'AWS_ACCESS_KEY_ID: AKIAEXAMPLE',
    '',
    'AWS_ACCESS_SECRET: secret/example',
  ].join('\n'));

  assert.deepEqual(credentials, {
    accessKeyId: 'AKIAEXAMPLE',
    secretAccessKey: 'secret/example',
  });
});

test('parseImportedCredentials accepts the standard secret access key name', () => {
  const credentials = parseImportedCredentials([
    'AWS_ACCESS_KEY_ID=AKIAEXAMPLE',
    'AWS_SECRET_ACCESS_KEY=secret/example',
  ].join('\n'));

  assert.deepEqual(credentials, {
    accessKeyId: 'AKIAEXAMPLE',
    secretAccessKey: 'secret/example',
  });
});

test('formatImportedCredentials omits session token for static credentials', () => {
  assert.equal(
    formatImportedCredentials({
      accessKeyId: 'AKIAEXAMPLE',
      secretAccessKey: 'secret/example',
    }),
    [
      'aws_access_key_id = AKIAEXAMPLE',
      'aws_secret_access_key = secret/example',
    ].join('\n'),
  );
});

test('upsertProfileSection replaces exact profile section only', () => {
  const credentialsData = [
    '[target]',
    'aws_access_key_id = old',
    '',
    '[target-admin]',
    'aws_access_key_id = keep',
    '',
  ].join('\n');

  assert.equal(
    upsertProfileSection(
      credentialsData,
      'target',
      [
        'aws_access_key_id = new',
        'aws_secret_access_key = secret',
        'aws_session_token = token',
      ].join('\n'),
    ),
    [
      '[target]',
      'aws_access_key_id = new',
      'aws_secret_access_key = secret',
      'aws_session_token = token',
      '',
      '[target-admin]',
      'aws_access_key_id = keep',
      '',
    ].join('\n'),
  );
});

test('buildProfileActionChoices stores switch and delete actions per named profile', () => {
  assert.deepEqual(buildProfileActionChoices(['iam_lab1', 'default']), [
    {
      name: 'iam_lab1',
      short: 'iam_lab1',
      value: {
        action: 'switch',
        profile: 'iam_lab1',
        deleteAction: {
          action: 'delete',
          profile: 'iam_lab1',
        },
      },
    },
    {
      name: 'default',
      short: 'default',
      value: {
        action: 'switch',
        profile: 'default',
        deleteAction: null,
      },
    },
  ]);
});

test('buildProfileQuestion uses the backspace-aware profile action prompt', () => {
  assert.deepEqual(buildProfileQuestion(['iam_lab1', 'default'], 'default'), [
    {
      type: 'profile-action-select',
      name: 'profileAction',
      message: 'Choose a profile',
      choices: buildProfileActionChoices(['iam_lab1', 'default']),
      default: {
        action: 'switch',
        profile: 'default',
        deleteAction: null,
      },
    },
  ]);
});

test('shouldContinueAfterProfileAction keeps prompting after delete and exits after switch', () => {
  assert.equal(
    shouldContinueAfterProfileAction({
      action: 'delete',
      profile: 'iam_lab1',
    }),
    true,
  );
  assert.equal(
    shouldContinueAfterProfileAction({
      action: 'switch',
      profile: 'iam_lab1',
    }),
    false,
  );
});

test('removeProfileSection removes an exact profile section only', () => {
  const config = [
    '[profile dev]',
    'region = us-east-1',
    '',
    '[profile dev-admin]',
    'region = us-west-2',
    '',
    '[profile prod]',
    'region = ap-southeast-1',
    '',
  ].join('\n');

  assert.equal(
    removeProfileSection(config, 'profile dev'),
    [
      '[profile dev-admin]',
      'region = us-west-2',
      '',
      '[profile prod]',
      'region = ap-southeast-1',
      '',
    ].join('\n'),
  );
});

test('deleteProfileFromData removes config and credentials sections and clears selected profile', () => {
  const result = deleteProfileFromData({
    profile: 'lab-5',
    configData: [
      '[profile lab-5]',
      'region = us-east-1',
      '',
      '[profile lab4]',
      'region = us-west-2',
      '',
    ].join('\n'),
    credentialsData: [
      '[lab-5]',
      'aws_access_key_id = redacted',
      '',
      '[lab4]',
      'aws_access_key_id = redacted',
      '',
    ].join('\n'),
    selectedProfile: 'lab-5',
  });

  assert.deepEqual(result, {
    configData: [
      '[profile lab4]',
      'region = us-west-2',
      '',
    ].join('\n'),
    credentialsData: [
      '[lab4]',
      'aws_access_key_id = redacted',
      '',
    ].join('\n'),
    selectedProfile: '',
  });
});

test('deleteProfileFromData clears selected profile with trailing whitespace', () => {
  const result = deleteProfileFromData({
    profile: 'lab-5',
    configData: '[profile lab4]\nregion = us-west-2\n',
    credentialsData: '[lab4]\naws_access_key_id = redacted\n',
    selectedProfile: 'lab-5\n',
  });

  assert.equal(result.selectedProfile, '');
});

test('deleteProfileFromData does not delete default', () => {
  const data = {
    profile: 'default',
    configData: '[default]\nregion = us-east-1\n',
    credentialsData: '[default]\naws_access_key_id = redacted\n',
    selectedProfile: '',
  };

  assert.deepEqual(deleteProfileFromData(data), {
    configData: data.configData,
    credentialsData: data.credentialsData,
    selectedProfile: data.selectedProfile,
  });
});

test('CLI runs when launched through an npm bin symlink', () => {
  const homeDir = mkdtempSync(join(tmpdir(), 'awsp-home-'));
  const binDir = mkdtempSync(join(tmpdir(), 'awsp-bin-'));
  const binPath = join(binDir, '_awsp_prompt');

  mkdirSync(join(homeDir, '.aws'));
  writeFileSync(join(homeDir, '.aws', 'config'), '[default]\nregion = us-east-1\n');
  symlinkSync(join(process.cwd(), 'index.js'), binPath);
  chmodSync(join(process.cwd(), 'index.js'), 0o755);

  try {
    const result = spawnSync(binPath, [], {
      encoding: 'utf8',
      env: {
        ...process.env,
        HOME: homeDir,
      },
    });

    assert.equal(result.status, 0);
    assert.match(result.stdout, /AWS Profile Switcher/);
    assert.match(result.stdout, /No profiles found\./);
  } finally {
    rmSync(homeDir, { recursive: true, force: true });
    rmSync(binDir, { recursive: true, force: true });
  }
});

test('CLI imports assume-role credentials into a named profile', () => {
  const homeDir = mkdtempSync(join(tmpdir(), 'awsp-home-'));
  const assumeRoleJson = JSON.stringify({
    Credentials: {
      AccessKeyId: 'ASIAEXAMPLE',
      SecretAccessKey: 'secret/example',
      SessionToken: 'session-token',
      Expiration: '2026-05-04T11:45:34+00:00',
    },
  });

  mkdirSync(join(homeDir, '.aws'));
  writeFileSync(join(homeDir, '.aws', 'config'), '[default]\nregion = us-west-2\n');

  try {
    const result = spawnSync(process.execPath, [join(process.cwd(), 'index.js'), '--add', assumeRoleJson], {
      encoding: 'utf8',
      input: 'target\n',
      env: {
        ...process.env,
        HOME: homeDir,
      },
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(
      readFileSync(join(homeDir, '.aws', 'credentials'), 'utf8'),
      [
        '[target]',
        'aws_access_key_id = ASIAEXAMPLE',
        'aws_secret_access_key = secret/example',
        'aws_session_token = session-token',
        '',
      ].join('\n'),
    );
    assert.match(
      readFileSync(join(homeDir, '.aws', 'config'), 'utf8'),
      /\[profile target\]\nregion = us-east-1\noutput = json/,
    );
    assert.equal(readFileSync(join(homeDir, '.awsp'), 'utf8'), 'target');
  } finally {
    rmSync(homeDir, { recursive: true, force: true });
  }
});

test('CLI imports pasted static credentials into a named profile', () => {
  const homeDir = mkdtempSync(join(tmpdir(), 'awsp-home-'));
  const pastedCredentials = [
    'AWS_ACCESS_KEY_ID: AKIAEXAMPLE',
    '',
    'AWS_ACCESS_SECRET: secret/example',
  ].join('\n');

  mkdirSync(join(homeDir, '.aws'));
  writeFileSync(join(homeDir, '.aws', 'config'), '[default]\nregion = us-west-2\n');

  try {
    const result = spawnSync(process.execPath, [join(process.cwd(), 'index.js'), '--add', pastedCredentials], {
      encoding: 'utf8',
      input: 'static-target\n',
      env: {
        ...process.env,
        HOME: homeDir,
      },
    });

    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(
      readFileSync(join(homeDir, '.aws', 'credentials'), 'utf8'),
      [
        '[static-target]',
        'aws_access_key_id = AKIAEXAMPLE',
        'aws_secret_access_key = secret/example',
        '',
      ].join('\n'),
    );
    assert.match(
      readFileSync(join(homeDir, '.aws', 'config'), 'utf8'),
      /\[profile static-target\]\nregion = us-east-1\noutput = json/,
    );
    assert.equal(readFileSync(join(homeDir, '.awsp'), 'utf8'), 'static-target');
  } finally {
    rmSync(homeDir, { recursive: true, force: true });
  }
});
