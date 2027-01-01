// Run with: node --test
// Builds small pretend releases in a temporary folder. The product is invented.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkFolder, isNewer, readUpdateFile } from './check-update-files.mjs';

const hash = (text) => createHash('sha512').update(text).digest('base64');

function release(t, { yml = 'latest.yml', version = '2.4.1', files, extra = '' }) {
  const folder = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(folder, { recursive: true }));
  let text = `version: ${version}\nfiles:\n`;
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(join(folder, name), body);
    text += `  - url: ${name}\n    sha512: ${hash(body)}\n    size: ${Buffer.byteLength(body)}\n`;
  }
  text += `path: x\nsha512: y\n${extra}releaseDate: '2027-01-01T10:00:00.000Z'\n`;
  writeFileSync(join(folder, yml), text);
  return folder;
}

const setup = { 'Notes App Setup 2.4.1.exe': 'pretend installer' };

test('a good release passes', async (t) => {
  const result = await checkFolder(release(t, { files: setup }), { previous: '2.4.0' });
  assert.deepEqual(result.problems, []);
  assert.equal(result.good.length, 1);
});

test('a file changed after the build is found', async (t) => {
  const folder = release(t, { files: setup });
  writeFileSync(join(folder, 'Notes App Setup 2.4.1.exe'), 'PRETEND installer'); // same size
  const { problems } = await checkFolder(folder);
  assert.match(problems[0], /doesn't match its checksum/);
});

test('a missing installer and a wrong size are found', async (t) => {
  const folder = release(t, { files: { 'a.exe': 'one', 'b.exe': 'two' } });
  rmSync(join(folder, 'a.exe'));
  writeFileSync(join(folder, 'b.exe'), 'longer than before');
  const { problems } = await checkFolder(folder);
  assert.match(problems[0], /a\.exe is listed but/);
  assert.match(problems[1], /b\.exe is 18 bytes, the update file says 3/);
});

test('a version that is not newer is found', async (t) => {
  const { problems } = await checkFolder(release(t, { files: setup }), { previous: '2.4.1' });
  assert.match(problems[0], /not newer than 2\.4\.1/);
});

test('a Mac release needs a zip', async (t) => {
  const dmg = await checkFolder(release(t, { yml: 'latest-mac.yml', files: { 'n.dmg': 'd' } }));
  assert.match(dmg.problems[0], /no \.zip/);
  const both = await checkFolder(release(t, { yml: 'latest-mac.yml', files: { 'n.dmg': 'd', 'n.zip': 'z' } }));
  assert.deepEqual(both.problems, []);
});

test('update files with different versions are found', async (t) => {
  const folder = release(t, { files: setup });
  writeFileSync(join(folder, 'latest-linux.yml'), `version: 2.4.0\nfiles:\n  - url: Notes App Setup 2.4.1.exe\n    sha512: ${hash('pretend installer')}\n`);
  assert.match((await checkFolder(folder)).problems[0], /disagree/);
});

test('an empty folder is a problem', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'release-'));
  t.after(() => rmSync(folder, { recursive: true }));
  assert.match((await checkFolder(folder)).problems[0], /no update file/);
});

test('release notes cannot confuse the reader', () => {
  const info = readUpdateFile(`version: 2.4.1
files:
  - url: n.exe
    sha512: abc
releaseNotes: |
  Fixes:
  - url: this is only text
  version: 9.9.9
stagingPercentage: 10
`);
  assert.equal(info.version, '2.4.1');
  assert.equal(info.stagingPercentage, '10');
  assert.deepEqual(info.files, [{ url: 'n.exe', sha512: 'abc' }]);
});

test('versions are compared as numbers', () => {
  assert.ok(isNewer('2.10.0', '2.9.0'));
  assert.ok(isNewer('2.0.0', '2.0.0-beta.3'));
  assert.ok(isNewer('2.0.0-beta.10', '2.0.0-beta.9'));
  assert.ok(isNewer('2.0.0-beta.1', '2.0.0-alpha.7'));
  assert.ok(!isNewer('2.0.0', '2.0.0'));
  assert.ok(!isNewer('2.0.0-beta.3', '2.0.0'));
});

test('the exit code is 0, 1 or 2', (t) => {
  const script = fileURLToPath(new URL('./check-update-files.mjs', import.meta.url));
  const folder = release(t, { files: setup });
  assert.match(execFileSync(process.execPath, [script, folder], { encoding: 'utf8' }), /the files match/);
  assert.equal(spawnSync(process.execPath, [script, folder, '--previous', '3.0.0']).status, 1);
  assert.equal(spawnSync(process.execPath, [script]).status, 2);
  assert.equal(spawnSync(process.execPath, [script, folder, '--previous', 'two']).status, 2);
});
