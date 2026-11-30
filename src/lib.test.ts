import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checksumFor, getPlatform, imageEdits, kubectlUrl, kustomizeAsset, normalizeVersion, rolloutArgs} from './lib.ts';

test('platform and download names', () => {
  const linuxArm = getPlatform('linux', 'arm64');
  assert.deepEqual(linuxArm, {os: 'linux', arch: 'arm64'});
  assert.equal(kubectlUrl('1.30.0', linuxArm), 'https://dl.k8s.io/release/v1.30.0/bin/linux/arm64/kubectl');
  assert.equal(kustomizeAsset('5.3.0', getPlatform('win32', 'x64')), 'kustomize_v5.3.0_windows_amd64.zip');
  assert.throws(() => getPlatform('aix', 'ppc64'), /Unsupported/);
  assert.equal(normalizeVersion(' v1.30.0 '), '1.30.0');
});

test('checksumFor', () => {
  const listing = 'aaa  kustomize_v5_linux_amd64.tar.gz\nbbb  kustomize_v5_linux_arm64.tar.gz\n';
  assert.equal(checksumFor(listing, 'kustomize_v5_linux_arm64.tar.gz'), 'bbb');
  assert.throws(() => checksumFor(listing, 'other'), /No checksum/);
});

test('imageEdits skips blank lines and handles registries', () => {
  assert.deepEqual(imageEdits('reg.io/', 'app:abc\n\n  web:1.0  \n'), [
    ['edit', 'set', 'image', 'reg.io/app:latest=reg.io/app:abc'],
    ['edit', 'set', 'image', 'reg.io/web:latest=reg.io/web:1.0'],
  ]);
  assert.deepEqual(imageEdits('', 'host:5000/app'), [['edit', 'set', 'image', 'host:5000/app:latest=host:5000/app']]);
  assert.deepEqual(imageEdits('reg', ''), []);
});

test('rolloutArgs', () => {
  const docs = [
    {kind: 'Deployment', metadata: {name: 'api', namespace: 'prod'}},
    {kind: 'StatefulSet', metadata: {name: 'db'}},
    {kind: 'Service', metadata: {name: 'api'}},
    null,
  ];
  assert.deepEqual(rolloutArgs(docs), [
    ['rollout', 'status', '-n', 'prod', '--timeout', '600s', 'Deployment/api'],
    ['rollout', 'status', '--timeout', '600s', 'StatefulSet/db'],
  ]);
});
