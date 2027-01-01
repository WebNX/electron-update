#!/usr/bin/env node
// Checks the update files made by electron-builder before or after you publish them.
//
//   node check-update-files.mjs <folder> [--previous 2.4.0]
//
// Reads every update file in the folder (latest.yml, latest-mac.yml, latest-linux.yml, beta.yml ...)
// and compares it with the installers next to it. Node 22 or newer, nothing to install.
import { createHash } from 'node:crypto';
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';

// Reads only what electron-builder writes: plain keys and one list called "files".
export function readUpdateFile(text) {
  const info = { files: [] };
  let inFiles = false;
  for (const line of text.split(/\r?\n/)) {
    const top = line.match(/^([A-Za-z0-9]+):\s*(.*)$/);
    if (top) {
      inFiles = top[1] === 'files';
      if (!inFiles) info[top[1]] = unquote(top[2]);
      continue;
    }
    const item = inFiles && line.match(/^\s*(-\s+)?([A-Za-z0-9]+):\s*(.*)$/);
    if (!item) continue; // release notes and other text we don't need
    if (item[1]) info.files.push({});
    if (info.files.length) info.files.at(-1)[item[2]] = unquote(item[3]);
  }
  return info;
}

function unquote(value) {
  const v = value.trim();
  if (v.startsWith("'") && v.endsWith("'") && v.length > 1) return v.slice(1, -1).replaceAll("''", "'");
  if (v.startsWith('"') && v.endsWith('"') && v.length > 1) return JSON.parse(v);
  return v;
}

// Is version a newer than version b? Follows the semver order, where 2.0.0-beta.1 comes before 2.0.0.
export function isNewer(a, b) {
  const [x, y] = [a, b].map((v) => {
    const m = v.match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/);
    if (!m) throw new Error(`"${v}" is not a version number like 2.4.1`);
    return { numbers: m.slice(1, 4).map(Number), pre: m[4]?.split('.') };
  });
  for (let i = 0; i < 3; i++) if (x.numbers[i] !== y.numbers[i]) return x.numbers[i] > y.numbers[i];
  if (!x.pre || !y.pre) return !x.pre && Boolean(y.pre);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const [p, q] = [x.pre[i], y.pre[i]];
    if (p === q) continue;
    if (p === undefined || q === undefined) return q === undefined;
    const [pn, qn] = [/^\d+$/.test(p), /^\d+$/.test(q)];
    if (pn && qn) return Number(p) > Number(q);
    if (pn !== qn) return qn;
    return p > q;
  }
  return false;
}

async function sha512(path) {
  const hash = createHash('sha512');
  for await (const part of createReadStream(path)) hash.update(part);
  return hash.digest('base64');
}

export async function checkFolder(folder, { previous } = {}) {
  const problems = [];
  const good = [];
  const names = readdirSync(folder);
  const infos = names
    .filter((n) => /\.ya?ml$/.test(n))
    .map((name) => ({ name, ...readUpdateFile(readFileSync(join(folder, name), 'utf8')) }))
    .filter((info) => info.version && info.files.length); // skips builder-debug.yml and the like

  if (!infos.length) problems.push('no update file here, such as latest.yml');

  const versions = new Set(infos.map((i) => i.version));
  if (versions.size > 1) problems.push(`the update files disagree about the version: ${[...versions].join(', ')}`);

  for (const info of infos) {
    const say = (text) => problems.push(`${info.name}: ${text}`);
    if (previous) {
      try {
        if (!isNewer(info.version, previous)) {
          say(`${info.version} is not newer than ${previous}, so installed apps will ignore it`);
        }
      } catch (error) {
        say(error.message);
      }
    }
    if (/-mac\.ya?ml$/.test(info.name) && !info.files.some((f) => f.url?.endsWith('.zip'))) {
      say('no .zip listed. The Mac updater needs the zip, not the dmg');
    }
    if (info.stagingPercentage !== undefined) {
      const share = Number(info.stagingPercentage);
      if (!(share >= 0 && share <= 100)) say(`stagingPercentage is ${info.stagingPercentage}, it should be 0 to 100`);
    }
    for (const file of info.files) {
      if (!file.url || !file.sha512) {
        say('an entry has no url or no sha512');
        continue;
      }
      const name = localName(file.url);
      if (!names.includes(name)) {
        say(`${name} is listed but isn't in the folder`);
        continue;
      }
      const path = join(folder, name);
      const size = statSync(path).size;
      if (file.size !== undefined && Number(file.size) !== size) {
        say(`${name} is ${size} bytes, the update file says ${file.size}`);
      } else if ((await sha512(path)) !== file.sha512) {
        say(`${name} doesn't match its checksum. Was it signed or rebuilt afterwards?`);
      } else {
        good.push(`${info.name}: ${name}`);
      }
    }
  }
  return { problems, good, versions: [...versions] };
}

// The url may be a plain file name or a full address, with or without %20.
function localName(url) {
  const last = basename(url.split(/[?#]/)[0]);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('check-update-files.mjs')) {
  let folder, previous;
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { previous: { type: 'string' } } });
    [folder] = positionals;
    previous = values.previous;
    if (!folder || positionals.length > 1) throw new Error('name one folder');
    if (previous) isNewer(previous, previous); // stops early on a typing mistake
    readdirSync(folder);
  } catch (error) {
    console.error(`${error.message}\nUse: node check-update-files.mjs <folder> [--previous 2.4.0]`);
    process.exit(2);
  }
  const { problems, good, versions } = await checkFolder(folder, { previous });
  for (const line of good) console.log(`ok       ${line}`);
  for (const line of problems) console.log(`PROBLEM  ${line}`);
  console.log(problems.length ? `${problems.length} problem(s). Don't publish yet.` : `Version ${versions[0]}: the files match.`);
  process.exitCode = problems.length ? 1 : 0;
}
