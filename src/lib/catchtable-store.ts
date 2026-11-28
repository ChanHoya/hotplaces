import fs from 'node:fs/promises';
import path from 'node:path';
import { list, put } from '@vercel/blob';
import { Place } from '@/types/place';

const CATCHTABLE_BLOB_PATH = 'themes/catchtable-custom.json';
const LOCAL_CATCHTABLE_FILE = path.join(process.cwd(), '.local-catchtable.json');
const MAX_CUSTOM_PLACES = 1000;

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function sanitizePlaces(raw: unknown): Place[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cleaned: Place[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Partial<Place>;
    if (
      typeof p.id !== 'string' ||
      !p.id ||
      typeof p.name !== 'string' ||
      !p.name ||
      typeof p.lat !== 'number' ||
      typeof p.lng !== 'number' ||
      !p.links
    ) {
      continue;
    }
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    cleaned.push({
      ...(p as Place),
      sourceType: 'catchtable',
      isCustomCatchtable: true,
    });
  }

  return cleaned.slice(0, MAX_CUSTOM_PLACES);
}

export async function readCustomCatchtablePlaces(): Promise<{
  places: Place[];
  storage: 'blob' | 'local';
}> {
  if (hasBlobToken()) {
    const res = await list({ prefix: CATCHTABLE_BLOB_PATH });
    const match = res.blobs.find((b) => b.pathname === CATCHTABLE_BLOB_PATH);
    if (!match) {
      return { places: [], storage: 'blob' };
    }
    const blobRes = await fetch(`${match.url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!blobRes.ok) {
      return { places: [], storage: 'blob' };
    }
    const parsed = await blobRes.json().catch(() => []);
    return { places: sanitizePlaces(parsed), storage: 'blob' };
  }

  try {
    const raw = await fs.readFile(LOCAL_CATCHTABLE_FILE, 'utf8');
    return { places: sanitizePlaces(JSON.parse(raw)), storage: 'local' };
  } catch {
    return { places: [], storage: 'local' };
  }
}

async function writeCustomCatchtablePlaces(places: Place[]): Promise<Place[]> {
  const sanitized = sanitizePlaces(places);
  const body = `${JSON.stringify(sanitized)}\n`;

  if (hasBlobToken()) {
    await put(CATCHTABLE_BLOB_PATH, body, {
      access: 'public',
      contentType: 'application/json; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });
    return sanitized;
  }

  await fs.writeFile(LOCAL_CATCHTABLE_FILE, body, 'utf8');
  return sanitized;
}

export async function upsertCustomCatchtablePlaces(newPlaces: Place[]): Promise<{
  places: Place[];
  storage: 'blob' | 'local';
}> {
  const { places: current, storage } = await readCustomCatchtablePlaces();
  const byId = new Map<string, Place>();

  for (const p of current) {
    byId.set(p.id, p);
  }

  for (const p of newPlaces) {
    const prev = byId.get(p.id);
    if (prev) {
      const mergedBadges = Array.from(
        new Set([...(prev.themeBadges || []), ...(p.themeBadges || [])])
      );
      const mergedTags = Array.from(
        new Set([...(prev.curation?.tags || []), ...(p.curation?.tags || [])])
      );
      byId.set(p.id, {
        ...prev,
        ...p,
        themeBadges: mergedBadges,
        chefName: p.chefName || prev.chefName,
        links: {
          ...prev.links,
          ...p.links,
          catchtableUrl: p.links.catchtableUrl || prev.links.catchtableUrl,
        },
        curation: mergedTags.length > 0 ? { ...prev.curation, ...p.curation, tags: mergedTags } : p.curation,
        isCustomCatchtable: true,
      });
    } else {
      byId.set(p.id, { ...p, isCustomCatchtable: true, sourceType: 'catchtable' });
    }
  }

  const saved = await writeCustomCatchtablePlaces(Array.from(byId.values()));
  return { places: saved, storage };
}

export async function deleteCustomCatchtablePlace(id: string): Promise<{
  places: Place[];
  storage: 'blob' | 'local';
}> {
  const { places: current, storage } = await readCustomCatchtablePlaces();
  const next = current.filter((p) => p.id !== id);
  const saved = await writeCustomCatchtablePlaces(next);
  return { places: saved, storage };
}
