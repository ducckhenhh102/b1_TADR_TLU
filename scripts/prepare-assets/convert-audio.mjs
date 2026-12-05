import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..', '..');
const SOURCE_ROOT = resolve(
  ROOT_DIR,
  'TA',
  'Tiếng anh đầu ra',
  'B1_Listening Practice_Exercises_Gui_SV'
);
const OUTPUT_ROOT = resolve(ROOT_DIR, 'Backend', 'assets', 'audio');

const PART_DIRS = [
  'B1_Listening PRACTICES_Part 1_Audio',
  'B1_Listening PRACTICES_Part 2_Audio',
  'B1_Listening PRACTICES_Part 3_Audio',
];

const AUDIO_FILE_RE = /^KET\s+(\d+)\s*-\s*Test\s+(\d+)\s*-\s*Part\s+(\d+)\.(mp3|wma)$/i;

function main() {
  if (!existsSync(SOURCE_ROOT)) {
    throw new Error(`Source directory not found: ${SOURCE_ROOT}`);
  }

  let copiedCount = 0;
  let convertedCount = 0;

  for (const partDirName of PART_DIRS) {
    const partDir = resolve(SOURCE_ROOT, partDirName);
    if (!existsSync(partDir)) {
      throw new Error(`Audio part directory not found: ${partDir}`);
    }

    const entries = readdirSync(partDir, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    for (const entry of entries) {
      if (!entry.isFile()) continue;

      const match = AUDIO_FILE_RE.exec(entry.name);
      if (!match) continue;

      const [, book, test, part, extRaw] = match;
      const ext = extRaw.toLowerCase();
      const srcPath = resolve(partDir, entry.name);
      const dstPath = resolve(
        OUTPUT_ROOT,
        `ket-${book}`,
        `test-${test}-part-${part}.mp3`
      );

      mkdirSync(dirname(dstPath), { recursive: true });

      if (ext === 'mp3') {
        copyFileSync(srcPath, dstPath);
        copiedCount += 1;
        console.log(`[COPY]    ${entry.name} -> ket-${book}/test-${test}-part-${part}.mp3`);
      } else if (ext === 'wma') {
        execFileSync(
          'ffmpeg',
          ['-y', '-i', srcPath, '-codec:a', 'libmp3lame', '-qscale:a', '4', dstPath],
          { stdio: ['ignore', 'pipe', 'pipe'] }
        );
        convertedCount += 1;
        console.log(`[CONVERT] ${entry.name} -> ket-${book}/test-${test}-part-${part}.mp3`);
      }
    }
  }

  const total = copiedCount + convertedCount;
  console.log(`Audio preparation complete: ${copiedCount} copied, ${convertedCount} converted (${total} total).`);
  if (total !== 36) {
    throw new Error(`Expected 36 audio files, but processed ${total}`);
  }
}

main();
