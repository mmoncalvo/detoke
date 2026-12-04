// Where uploaded images live: the database (UPLOADS_STORAGE=database) or files in UPLOADS_DIR.
// Reads try both, so images saved before a change of setting keep working.
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';
import { StoredImage } from '../models/index.js';

export const UPLOADS_PREFIX = '/data/uploads/';

/** Only names the server itself creates: letters, digits and dashes, and an image extension. */
const SAFE_NAME = /^[a-z0-9-]{1,100}\.(webp|jpe?g|png)$/i;
const TYPES: Record<string, string> = { webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
const typeOf = (name: string) => TYPES[name.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream';

/** Stores an image and returns its public path. */
export async function saveUpload(name: string, data: Buffer): Promise<string> {
  if (!SAFE_NAME.test(name)) throw new Error(`Unsafe upload name: ${name}`);
  if (config.uploadsStorage === 'database') {
    await StoredImage.create({ name, contentType: typeOf(name), size: data.length, data });
  } else {
    await fs.mkdir(config.uploadsDir, { recursive: true });
    await fs.writeFile(path.join(config.uploadsDir, name), data);
  }
  return `${UPLOADS_PREFIX}${name}`;
}

/** The bytes of an uploaded image by name, from either place, or null. */
export async function readUpload(name: string): Promise<Buffer | null> {
  if (!SAFE_NAME.test(name)) return null;
  const stored = await StoredImage.findByPk(name);
  if (stored) return Buffer.from(stored.data);
  return fs.readFile(path.join(config.uploadsDir, name)).catch(() => null);
}

/** Deletes uploaded images (stored paths); seed photos and remote URLs are left alone. */
export async function removeUploads(paths: (string | null | undefined)[]) {
  const names = paths.filter((p): p is string => !!p && p.startsWith(UPLOADS_PREFIX)).map((p) => path.basename(p)).filter((n) => SAFE_NAME.test(n));
  if (!names.length) return;
  await StoredImage.destroy({ where: { name: names } });
  await Promise.all(names.map((n) => fs.unlink(path.join(config.uploadsDir, n)).catch(() => undefined)));
}

/** GET /data/uploads/:name. Names are random and never reused, so browsers may keep them for a year. */
export async function serveUpload(req: Request, res: Response, next: NextFunction) {
  try {
    const name = req.params.name;
    const data = await readUpload(name);
    if (!data) return res.status(404).type('text').send('No encontrado');
    res.set({ 'Content-Type': typeOf(name), 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
    res.send(data);
  } catch (err) {
    next(err);
  }
}
