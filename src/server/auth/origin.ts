import { requiredEnv } from '../config';

const loopback = new Set(['127.0.0.1', 'localhost', '[::1]']);

function authUrl(name: string) {
  const url = new URL(requiredEnv(name));
  if (url.username || url.password || url.hash || url.search ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback.has(url.hostname)))) {
    throw new Error(`Invalid server URL for ${name}`);
  }
  return url;
}

export function appOrigin() {
  const url = authUrl('APP_ORIGIN');
  if (url.pathname !== '/') throw new Error('APP_ORIGIN must be an origin');
  return url.origin;
}
