import { handleRequest } from '../server.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = req.query?.__route || url.searchParams.get('__route') || url.pathname.slice(1);
  if (typeof route !== 'string' || !/^(?:api|media|design-art)\/[A-Za-z0-9_./-]+$/.test(route) || route.includes('..') || route === 'api/index') {
    res.statusCode = 404;
    return res.end('Not found');
  }
  url.searchParams.delete('__route');
  if (typeof req.query?.kind === 'string' && !url.searchParams.has('kind')) url.searchParams.set('kind', req.query.kind);
  req.url = '/' + route + (url.search ? url.search : '');
  return handleRequest(req, res);
}
