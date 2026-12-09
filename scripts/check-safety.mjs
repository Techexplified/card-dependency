import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const SRC_DIR = join(ROOT, 'src');
const ALLOWED_INNER_HTML_FILE = 'src/ui/icons.js';

function walkFiles(dirPath) {
  const results = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = join(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (/\.(js|mjs|html)$/.test(entry)) {
      results.push(fullPath);
    }
  }
  return results;
}

function normalizeRel(filePath) {
  return relative(ROOT, filePath).replace(/\\/g, '/');
}

const filesToCheck = [
  join(ROOT, 'index.html'),
  join(ROOT, 'modal.html'),
  join(ROOT, 'card-section.html'),
  ...walkFiles(SRC_DIR),
];

const errors = [];

for (const filePath of filesToCheck) {
  const relPath = normalizeRel(filePath);
  const content = readFileSync(filePath, 'utf8');
  const isInSrc = relPath.startsWith('src/');
  const isHtml = relPath.endsWith('.html');

  // 1. No console.*, aliasing, computed access, debugger, or browser dialogs in src/
  if (
    isInSrc &&
    (/\bconsole\s*(?:\.|\?\.|\[)/.test(content) ||
      /(?:=|,|\(|:|\breturn\b)\s*(?:window\.|globalThis\.|self\.)?console\b/.test(content))
  ) {
    errors.push(`${relPath}: disallowed console usage found`);
  }
  if (isInSrc && /\bdebugger\b/.test(content)) {
    errors.push(`${relPath}: disallowed debugger statement found`);
  }
  if (
    /(?<![.\w$])(?:window\.|globalThis\.|self\.)?(?:alert|confirm|prompt)\s*\(/.test(
      content
    )
  ) {
    errors.push(`${relPath}: disallowed alert/confirm/prompt usage found`);
  }

  // 2. Disallow outerHTML, insertAdjacentHTML, document.write everywhere
  if (/\bouterHTML\b/.test(content)) {
    errors.push(`${relPath}: disallowed outerHTML usage found`);
  }
  if (/\binsertAdjacentHTML\b/.test(content)) {
    errors.push(`${relPath}: disallowed insertAdjacentHTML usage found`);
  }
  if (/\bdocument\s*\.\s*write\b/.test(content)) {
    errors.push(`${relPath}: disallowed document.write usage found`);
  }

  // 3. Disallow innerHTML everywhere except src/ui/icons.js
  if (relPath !== ALLOWED_INNER_HTML_FILE && /\binnerHTML\b/.test(content)) {
    errors.push(`${relPath}: innerHTML is only permitted in ${ALLOWED_INNER_HTML_FILE}`);
  }

  // 4. Disallow inline on*= event handler attributes
  if (isHtml && /\bon[a-z]+\s*=/i.test(content)) {
    errors.push(`${relPath}: disallowed inline on*= attribute found`);
  }
  if (
    !isHtml &&
    (/<[^>]+\bon[a-z]+\s*=/i.test(content) ||
      /\bsetAttribute\s*\(\s*['"]on[a-z]+['"]/i.test(content))
  ) {
    errors.push(`${relPath}: disallowed inline on*= attribute or handler assignment found`);
  }
}

if (errors.length > 0) {
  process.stderr.write(`Safety check failed:\n- ${errors.join('\n- ')}\n`);
  process.exit(1);
}

process.stdout.write(`Safety check passed (${filesToCheck.length} files scanned).\n`);
