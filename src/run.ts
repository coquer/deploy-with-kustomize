import * as core from '@actions/core';
import * as exec from '@actions/exec';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import {imageEdits, rolloutArgs} from './lib';
import {setupKubectl, setupKustomize} from './tools';

async function run(): Promise<void> {
  const overlay = core.getInput('overlay', {required: true});
  const registry = core.getInput('registry');
  const images = core.getInput('images');
  const nameSuffix = core.getInput('namesuffix');
  const monitoring = core.getBooleanInput('monitoring');

  await setupKustomize(core.getInput('kustomize', {required: true}));
  await setupKubectl(core.getInput('kubectl', {required: true}));

  const kustomize = (args: string[]) => exec.exec('kustomize', args, {cwd: overlay});

  for (const args of imageEdits(registry, images)) await kustomize(args);
  if (nameSuffix) await kustomize(['edit', 'set', 'namesuffix', '--', `-${nameSuffix}`]);

  // Rendered manifests can contain generated Secrets: keep them out of the workspace.
  const manifest = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'resources.yaml');
  await kustomize(['build', '-o', manifest]);
  core.setOutput('manifest', manifest);

  await exec.exec('kubectl', ['apply', '-f', manifest]);

  if (monitoring) {
    const docs = YAML.parseAllDocuments(await fs.promises.readFile(manifest, 'utf8')).map((d) => d.toJSON());
    for (const args of rolloutArgs(docs)) await exec.exec('kubectl', args);
  }
}

run().catch((error) => core.setFailed(error instanceof Error ? error.message : String(error)));
