// Auto-discover library images on disk.
//
// Drop any `<name>.png|jpg|jpeg|webp|svg` into one of:
//
//   src/components/Images/Drugs/      ← drug photos / ampoule shots
//   src/components/Images/Airway/     ← airway technique illustrations
//   src/components/Images/Anesthesia/ ← anaesthesia type illustrations
//
// …and it'll appear automatically in the matching library card.  No code
// changes needed — Vite's `import.meta.glob` picks the file up at build time.
//
// Lookup is permissive: a file called `Propofol.png` will match a drug whose
// id is `propofol`, whose name is `Propofol`, `Propofol (Diprivan)`, or
// `propofol_2`, etc.  We slug-normalise both filenames and lookup keys.

// NOTE: only direct children of each folder are matched, NOT recursive — so
// the "My edite dont use" archive folder beside Drugs/ is correctly ignored.

const drugFiles = import.meta.glob(
  '../components/Images/Drugs/*.{png,jpg,jpeg,webp,svg,gif,avif}',
  { eager: true, query: '?url', import: 'default' }
) as Record<string, string>;

const airwayFiles = import.meta.glob(
  '../components/Images/Airway/*.{png,jpg,jpeg,webp,svg,gif,avif}',
  { eager: true, query: '?url', import: 'default' }
) as Record<string, string>;

const anesthesiaFiles = import.meta.glob(
  '../components/Images/Anesthesia/*.{png,jpg,jpeg,webp,svg,gif,avif}',
  { eager: true, query: '?url', import: 'default' }
) as Record<string, string>;

function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // strip diacritics
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function buildIndex(files: Record<string, string>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [path, url] of Object.entries(files)) {
    const filename = path.split('/').pop() ?? '';
    const stem = filename.replace(/\.[^.]+$/, '');
    // Index by exact filename (lower), stem (lower), slug.
    map.set(filename.toLowerCase(), url);
    map.set(stem.toLowerCase(), url);
    map.set(slug(stem), url);
  }
  return map;
}

const DRUG_INDEX = buildIndex(drugFiles);
const AIRWAY_INDEX = buildIndex(airwayFiles);
const ANESTHESIA_INDEX = buildIndex(anesthesiaFiles);

type Folder = 'drugs' | 'airway' | 'anesthesia';

function indexFor(folder: Folder): Map<string, string> {
  switch (folder) {
    case 'drugs': return DRUG_INDEX;
    case 'airway': return AIRWAY_INDEX;
    case 'anesthesia': return ANESTHESIA_INDEX;
  }
}

/**
 * Look up a library image by any number of candidate keys (id, name,
 * brand name, etc.).  Returns the first match, or `null` if nothing on
 * disk corresponds.
 */
export function findLibraryImage(folder: Folder, ...keys: (string | undefined | null)[]): string | null {
  const idx = indexFor(folder);
  for (const k of keys) {
    if (!k) continue;
    const lower = k.toLowerCase();
    if (idx.has(lower)) return idx.get(lower)!;
    const sl = slug(k);
    if (idx.has(sl)) return idx.get(sl)!;
    // Try first-word-only (e.g. "Midazolam (Versed)" → "midazolam")
    const firstWord = k.split(/[(\s]/)[0];
    if (firstWord && firstWord !== k) {
      const fw = slug(firstWord);
      if (idx.has(fw)) return idx.get(fw)!;
    }
  }
  return null;
}

export function listLibraryImages(folder: Folder): string[] {
  return Array.from(indexFor(folder).keys());
}
