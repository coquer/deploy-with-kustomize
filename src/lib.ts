// Pure helpers, kept free of @actions imports so they can be unit tested.

export interface Platform {
  os: 'linux' | 'darwin' | 'windows';
  arch: 'amd64' | 'arm64';
}

export function getPlatform(platform: string = process.platform, arch: string = process.arch): Platform {
  const os = ({linux: 'linux', darwin: 'darwin', win32: 'windows'} as const)[platform as 'linux'];
  const cpu = ({x64: 'amd64', arm64: 'arm64'} as const)[arch as 'x64'];
  if (!os || !cpu) throw new Error(`Unsupported platform: ${platform}/${arch}`);
  return {os, arch: cpu};
}

export const normalizeVersion = (version: string): string => version.trim().replace(/^v/, '');

export const kubectlUrl = (version: string, {os, arch}: Platform): string =>
  `https://dl.k8s.io/release/v${version}/bin/${os}/${arch}/kubectl${os === 'windows' ? '.exe' : ''}`;

export const kustomizeAsset = (version: string, {os, arch}: Platform): string =>
  `kustomize_v${version}_${os}_${arch}.${os === 'windows' ? 'zip' : 'tar.gz'}`;

export const kustomizeUrl = (version: string, file: string): string =>
  `https://github.com/kubernetes-sigs/kustomize/releases/download/kustomize%2Fv${version}/${file}`;

// Finds the hash for `file` in a sha256sum-style "hash  name" listing.
export function checksumFor(listing: string, file: string): string {
  for (const line of listing.split('\n')) {
    const [hash, name] = line.trim().split(/\s+/);
    if (name === file) return hash;
  }
  throw new Error(`No checksum listed for ${file}`);
}

// Turns "app:1.2.3" lines into `kustomize edit set image` arguments that
// replace <registry>/app:latest with <registry>/app:1.2.3.
export function imageEdits(registry: string, images: string): string[][] {
  const prefix = registry.trim() ? `${registry.trim().replace(/\/+$/, '')}/` : '';
  return images
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((image) => {
      // Tag separator is the last ":" after the last "/", so "host:5000/app" has no tag.
      const tagAt = image.lastIndexOf(':');
      const name = tagAt > image.lastIndexOf('/') ? image.slice(0, tagAt) : image;
      return ['edit', 'set', 'image', `${prefix}${name}:latest=${prefix}${image}`];
    });
}

const WORKLOADS = new Set(['Deployment', 'StatefulSet', 'DaemonSet']);

interface Manifest {
  kind?: string;
  metadata?: {name?: string; namespace?: string};
}

// `kubectl rollout status` arguments for every workload in the manifests.
export function rolloutArgs(manifests: unknown[], timeout = '600s'): string[][] {
  return (manifests as (Manifest | null)[])
    .filter((m): m is Manifest => !!m && WORKLOADS.has(m.kind ?? '') && !!m.metadata?.name)
    .map((m) => [
      'rollout', 'status',
      ...(m.metadata?.namespace ? ['-n', m.metadata.namespace] : []),
      '--timeout', timeout,
      `${m.kind}/${m.metadata?.name}`,
    ]);
}
