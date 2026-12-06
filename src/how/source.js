// The app's own source text, read at build time, so the #how page shows the real code.
const files = import.meta.glob(['/src/**/*.{js,jsx}', '/scripts/*.mjs', '!/src/how/**'], {
  query: '?raw', import: 'default', eager: true,
});

const declaration = name => new RegExp(
  `^\\s*(export\\s+)?(default\\s+)?(async\\s+)?(function\\s+${name}\\b|const\\s+${name}\\s*=)`,
);

// Finds a function or const and returns its lines, with the comment above it.
export function findSymbol(file, name) {
  const lines = files[`/${file}`]?.split(/\r?\n/);
  const at = lines?.findIndex(line => declaration(name).test(line)) ?? -1;
  if (at < 0) return null;

  let start = at;
  while (start > 0 && /^\s*(\/\/|\/\*|\*)/.test(lines[start - 1])) start--;

  // Read on until the brackets opened by the declaration close again.
  let depth = 0;
  let opened = false;
  let end = at;
  for (; end < lines.length; end++) {
    const code = lines[end].replace(/(['"`])(?:\\.|(?!\1).)*\1/g, '').replace(/\/\/.*$/, '');
    for (const ch of code) {
      if ('{(['.includes(ch)) { depth++; opened = true; }
      if ('})]'.includes(ch)) depth--;
    }
    if (opened ? depth <= 0 : /;\s*$/.test(code)) break;
  }
  return { line: at + 1, start: start + 1, lines: lines.slice(start, end + 1) };
}

// Top-level functions and exports that no entry on the map points to.
export function unmapped(entries) {
  const known = new Set(entries.map(entry => `${entry.file}#${entry.name}`));
  const found = [];
  for (const [path, text] of Object.entries(files)) {
    const file = path.slice(1);
    for (const match of text.matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+(\w+)|^export\s+const\s+(\w+)/gm)) {
      const name = match[1] ?? match[2];
      if (!known.has(`${file}#${name}`)) found.push({ file, name });
    }
  }
  return found;
}
