import fs from 'node:fs/promises';
import path from 'node:path';
import { list, put } from '@vercel/blob';
import { AuditRecord, AuditStatus } from '@/types/place';

const AUDIT_BLOB_PATH = 'themes/audit-status.json';
const LOCAL_AUDIT_FILE = path.join(process.cwd(), '.local-audit.json');

function hasBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

function sanitizeAuditMap(raw: unknown): Record<string, AuditRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, AuditRecord> = {};
  for (const [sid, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!sid || !val || typeof val !== 'object') continue;
    const rec = val as Partial<AuditRecord>;
    if (rec.status !== 'OPEN' && rec.status !== 'CLOSED' && rec.status !== 'SUSPECT') continue;
    cleaned[sid] = {
      status: rec.status as AuditStatus,
      reason: typeof rec.reason === 'string' ? rec.reason : '',
      checkedAt: typeof rec.checkedAt === 'string' ? rec.checkedAt : new Date().toISOString(),
      ...(rec.manual ? { manual: true } : {}),
    };
  }
  return cleaned;
}

export async function readAuditMap(): Promise<{
  records: Record<string, AuditRecord>;
  storage: 'blob' | 'local';
}> {
  if (hasBlobToken()) {
    const res = await list({ prefix: AUDIT_BLOB_PATH });
    const match = res.blobs.find((b) => b.pathname === AUDIT_BLOB_PATH);
    if (!match) {
      return { records: {}, storage: 'blob' };
    }
    const blobRes = await fetch(`${match.url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!blobRes.ok) {
      return { records: {}, storage: 'blob' };
    }
    const parsed = await blobRes.json().catch(() => ({}));
    return { records: sanitizeAuditMap(parsed), storage: 'blob' };
  }

  try {
    const raw = await fs.readFile(LOCAL_AUDIT_FILE, 'utf8');
    return { records: sanitizeAuditMap(JSON.parse(raw)), storage: 'local' };
  } catch {
    return { records: {}, storage: 'local' };
  }
}

async function writeAuditMap(records: Record<string, AuditRecord>): Promise<Record<string, AuditRecord>> {
  const sanitized = sanitizeAuditMap(records);
  const body = `${JSON.stringify(sanitized)}\n`;

  if (hasBlobToken()) {
    await put(AUDIT_BLOB_PATH, body, {
      access: 'public',
      contentType: 'application/json; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });
    return sanitized;
  }

  await fs.writeFile(LOCAL_AUDIT_FILE, body, 'utf8');
  return sanitized;
}

export async function mergeAuditRecords(
  updates: Record<string, AuditRecord>,
  allowOverwriteManual = false
): Promise<{
  records: Record<string, AuditRecord>;
  storage: 'blob' | 'local';
}> {
  const { records, storage } = await readAuditMap();
  const next = { ...records };

  for (const [sid, rec] of Object.entries(updates)) {
    const prev = next[sid];
    if (prev?.manual && !rec.manual && !allowOverwriteManual) {
      continue;
    }
    next[sid] = rec;
  }

  const saved = await writeAuditMap(next);
  return { records: saved, storage };
}
