import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';
import { Sequelize } from 'sequelize-typescript';
import { config } from './config.js';
import { models } from './models/index.js';

const db = config.database;
if (db.dialect === 'sqlite') fs.mkdirSync(path.dirname(db.storage), { recursive: true });

export const isPostgres = db.dialect === 'postgres';

export const sequelize =
  db.dialect === 'postgres'
    ? new Sequelize(db.url, {
        dialect: 'postgres',
        logging: false,
        models,
        define: { underscored: true },
        // Render's external connection strings need TLS; its internal ones do not.
        dialectOptions: db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
      })
    : new Sequelize({ dialect: 'sqlite', storage: db.storage, logging: false, models, define: { underscored: true } });

/**
 * Creates missing tables. Postgres also adjusts columns (alter); SQLite does not,
 * because alter recreates tables and breaks foreign keys. While the project is in
 * test mode a schema change is applied with `npm run db:seed`, which resets everything.
 */
export async function initDb(opts: { reset?: boolean } = {}) {
  await sequelize.authenticate();
  if (opts.reset) {
    await sequelize.getQueryInterface().dropAllTables();
    await sequelize.sync();
    return;
  }
  await sequelize.sync(isPostgres ? { alter: true } : {});
  // Businesses saved before the shared list of localities get theirs from their texts or map point.
  const { backfillBusinessZones } = await import('./services/businessZone.js');
  await backfillBusinessZones();
}
