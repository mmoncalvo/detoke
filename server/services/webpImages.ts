// The seed photos are JPEG files in the repo. Browsers that accept WebP get a converted copy
// (made once per file and kept in memory), usually less than half the size.
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import sharp from 'sharp';
import { config } from '../config.js';

const MAX_CACHED = 400;
const cache = new Map<string, { mtimeMs: number; data: Buffer }>();

export async function serveWebpPhoto(req: Request, res: Response, next: NextFunction) {
  if (!/\.jpe?g$/i.test(req.path) || !req.accepts('image/webp') || !/image\/webp/.test(req.get('accept') ?? '')) return next();
  const root = path.join(config.dataDir, 'images');
  try {
    const file = path.join(root, path.normalize(decodeURIComponent(req.path)));
    if (!file.startsWith(root + path.sep)) return next();
    const { mtimeMs } = await fs.stat(file);
    let hit = cache.get(file);
    if (!hit || hit.mtimeMs !== mtimeMs) {
      hit = { mtimeMs, data: await sharp(await fs.readFile(file)).rotate().webp({ quality: 78 }).toBuffer() };
      if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
      cache.set(file, hit);
    }
    res.set({ 'Content-Type': 'image/webp', Vary: 'Accept', 'Cache-Control': 'public, max-age=86400' }).send(hit.data);
  } catch {
    next();
  }
}
