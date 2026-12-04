// Security headers (helmet). The Content Security Policy only applies in production: Vite's dev
// server injects inline scripts for hot reload, and tests have no HTML.
import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { config } from '../config.js';

/** CSP hashes of the inline scripts of a page (index.html sets the color mode before React loads). */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    hashes.push(`'sha256-${crypto.createHash('sha256').update(match[1], 'utf8').digest('base64')}'`);
  }
  return hashes;
}

export function securityHeaders({ scriptHashes = [] as string[] } = {}): RequestHandler {
  const { host, protocol } = new URL(config.appUrl);
  const https = protocol === 'https:';
  return helmet({
    contentSecurityPolicy: config.isProduction
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", ...scriptHashes],
            // React and Leaflet set inline styles.
            styleSrc: ["'self'", "'unsafe-inline'"],
            // Map tiles, Google profile pictures and images of businesses hosted elsewhere.
            imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
            fontSrc: ["'self'", 'data:'],
            // Socket.IO on the same host.
            connectSrc: ["'self'", `${https ? 'wss' : 'ws'}://${host}`, `${protocol}//${host}`],
            workerSrc: ["'self'"],
            manifestSrc: ["'self'"],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors: ["'none'"],
            // Only over https: on a local http production build it would break every asset.
            ...(https ? { upgradeInsecureRequests: [] } : {}),
          },
        }
      : false,
    // Images and previews are fetched from other sites (WhatsApp, social networks).
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
    // WhatsApp Web opens in a tab this page keeps a reference to (src/lib/whatsapp.ts).
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: config.isProduction && https ? { maxAge: 60 * 60 * 24 * 365, includeSubDomains: false } : false,
    xFrameOptions: { action: 'deny' },
  });
}

/** Browser features Detoke never uses (geolocation stays on: "near me" and the location picker use it). */
export const permissionsPolicy: RequestHandler = (_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), usb=(), interest-cohort=()');
  next();
};
