import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..', '..');
const ASSETS_DIR = resolve(ROOT_DIR, 'Backend', 'assets');

const BOOKS = [5, 6, 7];
const TESTS = [1, 2, 3, 4];
const PARTS = [1, 2, 3];
const QUESTIONS = [1, 2, 3, 4, 5];

const MIN_AUDIO_BYTES = 50000;
const MIN_IMAGE_BYTES = 5000;

function checkFiles(specs, minBytes) {
  const failures = [];
  let okCount = 0;

  for (const relPath of specs) {
    const fullPath = resolve(ASSETS_DIR, relPath);
    if (!existsSync(fullPath)) {
      failures.push(`MISSING: ${relPath}`);
      continue;
    }
    const stat = statSync(fullPath);
    if (!stat.isFile() || stat.size <= minBytes) {
      failures.push(`INVALID SIZE (${stat.size} bytes <= ${minBytes}): ${relPath}`);
      continue;
    }
    okCount += 1;
  }

  return { okCount, total: specs.length, failures };
}

const audioSpecs = [];
for (const book of BOOKS) {
  for (const test of TESTS) {
    for (const part of PARTS) {
      audioSpecs.push(`audio/ket-${book}/test-${test}-part-${part}.mp3`);
    }
  }
}

const imageSpecs = [];
for (const book of BOOKS) {
  for (const test of TESTS) {
    for (const q of QUESTIONS) {
      imageSpecs.push(`images/listening/ket-${book}-t${test}-q${q}.png`);
    }
  }
}

const audioResult = checkFiles(audioSpecs, MIN_AUDIO_BYTES);
const imageResult = checkFiles(imageSpecs, MIN_IMAGE_BYTES);

const allFailures = [...audioResult.failures, ...imageResult.failures];
if (allFailures.length > 0) {
  console.error(`Asset verification FAILED (${allFailures.length} issues):`);
  for (const failure of allFailures) {
    console.error(`  - ${failure}`);
  }
  console.error(
    `${audioResult.okCount}/${audioResult.total} audio OK, ${imageResult.okCount}/${imageResult.total} images OK`
  );
  process.exit(1);
}

console.log(
  `${audioResult.okCount}/${audioResult.total} audio OK, ${imageResult.okCount}/${imageResult.total} images OK`
);
