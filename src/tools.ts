import * as core from '@actions/core';
import * as toolCache from '@actions/tool-cache';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {checksumFor, getPlatform, kubectlUrl, kustomizeAsset, kustomizeUrl, normalizeVersion} from './lib';

async function verifySha256(file: string, expected: string, label: string): Promise<void> {
  const actual = createHash('sha256').update(await fs.promises.readFile(file)).digest('hex');
  if (actual !== expected.trim().toLowerCase()) {
    throw new Error(`Checksum mismatch for ${label}: expected ${expected.trim()}, got ${actual}`);
  }
}

async function downloadText(url: string): Promise<string> {
  return fs.promises.readFile(await toolCache.downloadTool(url), 'utf8');
}

function addToPath(dir: string, binary: string): void {
  fs.chmodSync(path.join(dir, binary), 0o755);
  core.addPath(dir);
}

export async function setupKubectl(rawVersion: string): Promise<void> {
  const version = normalizeVersion(rawVersion);
  const platform = getPlatform();
  const binary = platform.os === 'windows' ? 'kubectl.exe' : 'kubectl';

  let dir = toolCache.find('kubectl', version, platform.arch);
  if (!dir) {
    const url = kubectlUrl(version, platform);
    const file = await toolCache.downloadTool(url);
    await verifySha256(file, await downloadText(`${url}.sha256`), url);
    dir = await toolCache.cacheFile(file, binary, 'kubectl', version, platform.arch);
  }
  addToPath(dir, binary);
}

export async function setupKustomize(rawVersion: string): Promise<void> {
  const version = normalizeVersion(rawVersion);
  const platform = getPlatform();
  const binary = platform.os === 'windows' ? 'kustomize.exe' : 'kustomize';

  let dir = toolCache.find('kustomize', version, platform.arch);
  if (!dir) {
    const asset = kustomizeAsset(version, platform);
    const archive = await toolCache.downloadTool(kustomizeUrl(version, asset));
    await verifySha256(archive, checksumFor(await downloadText(kustomizeUrl(version, 'checksums.txt')), asset), asset);
    const extracted = platform.os === 'windows'
      ? await toolCache.extractZip(archive)
      : await toolCache.extractTar(archive);
    dir = await toolCache.cacheDir(extracted, 'kustomize', version, platform.arch);
  }
  addToPath(dir, binary);
}
