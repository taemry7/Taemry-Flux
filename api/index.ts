import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../src/lib/createApiApp.ts';

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (typeof req.url === 'string' && req.url.startsWith('/api/index')) {
    const parsed = new URL(req.url, 'http://localhost');
    const routePath = parsed.searchParams.get('__path');
    if (routePath !== null) {
      parsed.searchParams.delete('__path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${routePath}${qs ? `?${qs}` : ''}`;
    }
  }
  return app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
