// Bundles the handler and installs the Linux/arm64 build of sharp next to it, so the Lambda package can be
// built on any OS without Docker. Output goes to dist/, which the CDK stack uploads as-is.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
	entryPoints: [join(root, 'src/index.ts')],
	outfile: join(dist, 'index.js'),
	bundle: true,
	platform: 'node',
	target: 'node22',
	format: 'cjs',
	external: ['sharp'], // native module: installed below for the Lambda platform
	sourcemap: true,
	legalComments: 'none',
});

// Only the runtime dependency (sharp) is installed; everything else is already in the bundle.
copyFileSync(join(root, 'package.json'), join(dist, 'package.json'));
copyFileSync(join(root, 'package-lock.json'), join(dist, 'package-lock.json'));
execFileSync(
	'npm',
	['ci', '--omit=dev', '--os=linux', '--cpu=arm64', '--libc=glibc', '--ignore-scripts', '--no-audit', '--no-fund'],
	{ cwd: dist, stdio: 'inherit', shell: process.platform === 'win32' },
);

// npm installs every optional sharp binary it is allowed to; keep only the glibc arm64 one Lambda runs.
const imgDir = join(dist, 'node_modules', '@img');
if (existsSync(imgDir)) {
	for (const name of readdirSync(imgDir)) {
		if (name.includes('musl') || name.includes('wasm')) rmSync(join(imgDir, name), { recursive: true, force: true });
	}
}
console.log('Built', dist);
