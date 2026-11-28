import fs from 'node:fs/promises';
import path from 'node:path';
import { list, put } from '@vercel/blob';
import { BUILTIN_THEMES } from '@/store/useAppStore';
import { ThemeCategory, ThemeTabEntry } from '@/types/place';

const REGISTRY_PATH = 'themes/registry.json';
const LOCAL_REGISTRY_FILE = path.join(process.cwd(), '.local-themes.json');
const MAX_SHARED_THEMES = 50;
const BUILTIN_IDS = new Set(BUILTIN_THEMES.map((t) => t.id));

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function sanitizeThemes(raw: unknown): ThemeTabEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: ThemeTabEntry[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<ThemeTabEntry>;
    if (!entry.id || typeof entry.id !== 'string' || !entry.name || typeof entry.name !== 'string') {
      continue;
    }
    if (BUILTIN_IDS.has(entry.id) || seen.has(entry.id)) continue;
    seen.add(entry.id);
    cleaned.push({
      id: entry.id,
      name: entry.name,
      memo: typeof entry.memo === 'string' ? entry.memo : undefined,
      sourceUrl: typeof entry.sourceUrl === 'string' ? entry.sourceUrl : undefined,
      externalLink: typeof entry.externalLink === 'string' ? entry.externalLink : undefined,
      isBuiltin: false,
      isStatic: false,
      count: typeof entry.count === 'number' ? entry.count : undefined,
      ...(entry.themeCategory === 'food' ||
      entry.themeCategory === 'travel' ||
      entry.themeCategory === 'mixed'
        ? { themeCategory: entry.themeCategory as ThemeCategory }
        : {}),
    });
  }
  return cleaned.slice(0, MAX_SHARED_THEMES);
}

export async function readSharedThemes(): Promise<{
  themes: ThemeTabEntry[];
  storage: 'blob' | 'local';
}> {
  if (hasBlobToken()) {
    const res = await list({ prefix: REGISTRY_PATH });
    const match = res.blobs.find((b) => b.pathname === REGISTRY_PATH);
    if (!match) {
      return { themes: [], storage: 'blob' };
    }
    const blobRes = await fetch(`${match.url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!blobRes.ok) {
      return { themes: [], storage: 'blob' };
    }
    const parsed = await blobRes.json().catch(() => []);
    return { themes: sanitizeThemes(parsed), storage: 'blob' };
  }

  try {
    const raw = await fs.readFile(LOCAL_REGISTRY_FILE, 'utf8');
    return { themes: sanitizeThemes(JSON.parse(raw)), storage: 'local' };
  } catch {
    return { themes: [], storage: 'local' };
  }
}

async function writeSharedThemes(themes: ThemeTabEntry[]): Promise<ThemeTabEntry[]> {
  const sanitized = sanitizeThemes(themes);
  const body = `${JSON.stringify(sanitized, null, 2)}\n`;

  if (hasBlobToken()) {
    await put(REGISTRY_PATH, body, {
      access: 'public',
      contentType: 'application/json; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });
    return sanitized;
  }

  await fs.writeFile(LOCAL_REGISTRY_FILE, body, 'utf8');
  return sanitized;
}

export async function upsertSharedTheme(theme: ThemeTabEntry): Promise<{
  themes: ThemeTabEntry[];
  storage: 'blob' | 'local';
}> {
  const { themes, storage } = await readSharedThemes();
  if (BUILTIN_IDS.has(theme.id)) {
    return { themes, storage };
  }

  const normalized: ThemeTabEntry = {
    ...theme,
    isBuiltin: false,
    isStatic: false,
  };

  const exists = themes.some((t) => t.id === normalized.id);
  const next = exists
    ? themes.map((t) => (t.id === normalized.id ? { ...t, ...normalized } : t))
    : [...themes, normalized];

  const saved = await writeSharedThemes(next);
  return { themes: saved, storage };
}

export async function deleteSharedTheme(id: string): Promise<{
  themes: ThemeTabEntry[];
  storage: 'blob' | 'local';
}> {
  const { themes, storage } = await readSharedThemes();
  if (BUILTIN_IDS.has(id)) {
    return { themes, storage };
  }
  const next = themes.filter((t) => t.id !== id);
  const saved = await writeSharedThemes(next);
  return { themes: saved, storage };
}
