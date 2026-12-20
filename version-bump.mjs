import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const targetVersion = process.env.npm_package_version;
if (!targetVersion) throw new Error('Run this through "npm version", which provides npm_package_version.');

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const versions = JSON.parse(readFileSync('versions.json', 'utf8'));
manifest.version = targetVersion;
versions[targetVersion] = manifest.minAppVersion;
writeFileSync('manifest.json', `${JSON.stringify(manifest, null, '\t')}\n`);
writeFileSync('versions.json', `${JSON.stringify(versions, null, '\t')}\n`);
