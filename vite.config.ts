import crypto from 'node:crypto';
import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

const NONCE_PLACEHOLDER = '__EMBER_CSP_NONCE__';

function emberCspPlugin(): Plugin {
  let isBuild = false;

  return {
    name: 'ember-strict-csp',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (isBuild) {
          // Production bundle removes dev HMR websockets from <meta> CSP;
          // for static Capacitor Android builds, drop the unresolved nonce placeholder so bundled scripts execute cleanly.
          let out = html.replace(
            "connect-src 'self' ws://localhost:5173 ws://127.0.0.1:5173 wss://localhost:5173",
            "connect-src 'self'",
          );
          if (process.env.CAPACITOR_BUILD === '1' || process.env.VERCEL === '1') {
            out = out
              .replaceAll(` 'nonce-${NONCE_PLACEHOLDER}'`, '')
              .replaceAll(` nonce="${NONCE_PLACEHOLDER}"`, '')
              .replace(/<meta property="csp-nonce"[^>]*>\s*/i, '');
          }
          return out;
        }
        // In dev mode, Vite serves inline React Refresh script; ensure every script/style tag carries the nonce
        return html
          .replace(/<script(?![^>]*\bnonce=)([^>]*)>/gi, `<script nonce="${NONCE_PLACEHOLDER}"$1>`)
          .replace(/<style(?![^>]*\bnonce=)([^>]*)>/gi, `<style nonce="${NONCE_PLACEHOLDER}"$1>`);
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const accept = req.headers.accept || '';
        const isHtml =
          req.url === '/' ||
          req.url === '/index.html' ||
          (!req.url?.startsWith('/api') && accept.includes('text/html'));

        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

        if (!isHtml) {
          next();
          return;
        }

        const reqHost = (req.headers.host || 'localhost:5173').replace(/[^a-zA-Z0-9.:-]/g, '');
        const reqNonce = crypto.randomBytes(16).toString('base64');
        const devCsp = [
          "default-src 'self'",
          "base-uri 'self'",
          "object-src 'none'",
          "frame-ancestors 'none'",
          "form-action 'self'",
          `script-src 'self' 'nonce-${reqNonce}' https://apis.google.com https://www.gstatic.com`,
          `style-src 'self' 'nonce-${reqNonce}'`,
          "img-src 'self' data: blob: https://*.googleusercontent.com https://*.ggpht.com https://*.google.com",
          "font-src 'self' data:",
          `connect-src 'self' ws://localhost:5173 ws://127.0.0.1:5173 wss://localhost:5173 ws://${reqHost} wss://${reqHost} https://*.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com`,
          "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com",
          "media-src 'self' blob:",
          "worker-src 'self' blob:",
        ].join('; ');

        const origEnd = res.end.bind(res);
        const origWrite = res.write.bind(res);
        const chunks: Buffer[] = [];

        res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
          if (chunk) {
            chunks.push(
              Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'),
            );
          }
          if (typeof encoding === 'function') encoding();
          else if (typeof cb === 'function') cb();
          return true;
        }) as typeof res.write;

        res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
          if (chunk && typeof chunk !== 'function') {
            chunks.push(
              Buffer.isBuffer(chunk)
                ? chunk
                : Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8'),
            );
          }
          let body = Buffer.concat(chunks).toString('utf8');
          if (body.includes(NONCE_PLACEHOLDER) || /<!doctype html>/i.test(body)) {
            res.setHeader('Content-Security-Policy', devCsp);
            body = body.replaceAll(NONCE_PLACEHOLDER, reqNonce);
            res.removeHeader('Content-Length');
          }
          const finalCb = typeof chunk === 'function' ? chunk : typeof encoding === 'function' ? encoding : cb;
          return origEnd(body, 'utf8', finalCb as (() => void) | undefined);
        }) as typeof res.end;

        // Avoid unused warning while keeping clean signature
        void origWrite;
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), emberCspPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  html: process.env.CAPACITOR_BUILD === '1' || process.env.VERCEL === '1' ? undefined : {
    cspNonce: NONCE_PLACEHOLDER,
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
