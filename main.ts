// Token Radar — entrypoint (model radar-2).
//
// Reads the sealed DefiLlama snapshot, ranks every rankable pre-token protocol by
// implied value, and writes the board, the dashboard data, the dashboard copy, the
// screenshots and the dossier into the output directory.
//
//   node main.ts [--input <snapshot.json>] [--output <dir>]
//   MAKEFUN_OUTPUT_DIR overrides the output directory when --output is absent.
//   Defaults: input /input/snapshot.json, output /output.
//   Only the Node standard library is used, and two runs write identical bytes.

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as radarModel from './lib/model.ts';
import * as dossierLib from './vendor/makefun-board.ts';

const FALLBACK_INPUT = '/input/snapshot.json';
const FALLBACK_OUTPUT = '/output';
const DOSSIER_TEXT_CAP = 65536;
const MIN_SHOTS = 3;
const SHOT_SUFFIX = /\.(?:png|jpg|jpeg)$/i;

const USAGE = [
  'usage: node main.ts [--input <snapshot.json>] [--output <dir>]',
  '  --input   the sealed snapshot (default /input/snapshot.json)',
  '  --output  the directory to write into (default $MAKEFUN_OUTPUT_DIR or /output)',
].join('\n');

/** The value after `--name value` or inside `--name=value`, or null when absent. */
function flagValue(argv: string[], name: string): string | null {
  const bare = `--${name}`;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === bare && i + 1 < argv.length) return argv[i + 1] as string;
    if (arg.startsWith(`${bare}=`)) return arg.slice(bare.length + 1);
  }
  return null;
}

/** The directory this file lives in: the repository root, whatever the cwd is. */
function repoDir(): string {
  return decodeURIComponent(new URL('.', import.meta.url).pathname);
}

/** Copy a directory tree, files only, creating the destination as needed. */
function copyTree(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else if (entry.isFile()) fs.copyFileSync(src, dst);
  }
}

/** How many PNG/JPEG images a directory holds (non-recursive). */
function shotCount(dir: string): number {
  let n = 0;
  for (const name of fs.readdirSync(dir)) {
    if (SHOT_SUFFIX.test(name)) n++;
  }
  return n;
}

function run(): void {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
    return;
  }
  const root = repoDir();
  const inputPath = flagValue(argv, 'input') ?? FALLBACK_INPUT;
  const outDir = flagValue(argv, 'output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? FALLBACK_OUTPUT;

  const snapshot = radarModel.parseSnapshot(fs.readFileSync(inputPath, 'utf8'));
  const { board, radar } = radarModel.buildRadar(snapshot);
  const problem = radarModel.boardIssue(board, snapshot);
  if (problem !== null) throw new Error(`board rejected: ${problem}`);

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`, 'utf8');
  fs.writeFileSync(path.join(outDir, 'data.js'), radarModel.dataScript(radar), 'utf8');
  copyTree(path.join(root, 'dashboard'), path.join(outDir, 'dashboard'));

  const shotsIn = path.join(root, 'screenshots');
  const shots = shotCount(shotsIn);
  if (shots < MIN_SHOTS) throw new Error(`screenshots/ holds ${shots} images, at least ${MIN_SHOTS} are required`);
  copyTree(shotsIn, path.join(outDir, 'screenshots'));

  const dossier = dossierLib.buildDossier(outDir, { text_max_bytes: DOSSIER_TEXT_CAP });
  fs.writeFileSync(path.join(outDir, 'dossier.json'), dossier);
  const top = board[0] as radarModel.BoardRow | undefined;
  console.log(
    `token-radar: ${board.length} rows, top ${top === undefined ? 'none' : top.slug} ` +
      `at $${top === undefined ? 0 : top.implied_value_usd}, dossier ${dossier.length} bytes, wrote ${outDir}`,
  );
}

try {
  run();
} catch (err) {
  console.error(`token-radar: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
