/**
 * Synthetic in-memory behaviour for spec operations the emulator has no
 * hand-written route for. Shapes are whatever the caller stored; no role or
 * entitlement rules are emulated.
 */
import { LEARN_OPERATIONS } from '../rest-operations';

const ROUTES = Object.keys(LEARN_OPERATIONS).map((operation) => {
  const [method, template] = operation.split(' ') as [string, string];
  const parts = template.split('/');
  return { method, parts, literals: parts.filter((part) => !part.startsWith('{')).length };
});

function matchRoute(method: string, path: string) {
  const parts = path.split('/');
  return ROUTES.filter(
    (route) =>
      route.method === method &&
      route.parts.length === parts.length &&
      route.parts.every((part, index) => (part.startsWith('{') ? parts[index] !== '' : part === parts[index])),
  ).sort((a, b) => b.literals - a.literals)[0];
}

export class SpecResources {
  private readonly collections = new Map<string, Map<string, Record<string, unknown>>>();
  private nextId = 1;

  async handle(request: Request, path: string): Promise<Response | null> {
    const method = request.method.toUpperCase();
    const route = matchRoute(method, path);
    if (!route) return null;

    if (route.parts.at(-1) === 'download') return new Response('synthetic file content');

    const cut = path.lastIndexOf('/');
    const isItem = route.parts.at(-1)!.startsWith('{');
    const key = isItem ? path.slice(0, cut) : path;
    const id = isItem ? path.slice(cut + 1) : '';
    const items = this.collections.get(key) ?? new Map<string, Record<string, unknown>>();
    this.collections.set(key, items);

    const body: Record<string, unknown> =
      method === 'GET' || method === 'DELETE' ? {} : await request.json().then((value) => value ?? {}, () => ({}));

    if (method === 'POST') {
      const created = { ...body, id: '_' + this.nextId++ + '_1' };
      items.set(created.id, created);
      return Response.json(created, { status: 201 });
    }
    if (isItem) {
      const existing = items.get(id);
      if (method === 'PUT') {
        const saved = { ...existing, ...body, id };
        items.set(id, saved);
        return Response.json(saved, { status: existing ? 200 : 201 });
      }
      if (!existing) return Response.json({ status: 404, message: 'Synthetic resource not found.' }, { status: 404 });
      if (method === 'DELETE') {
        items.delete(id);
        return new Response(null, { status: 204 });
      }
      if (method === 'PATCH') Object.assign(existing, body);
      return Response.json(existing);
    }
    if (method === 'GET') return Response.json({ results: [...items.values()] });
    if (method === 'DELETE') {
      items.clear();
      return new Response(null, { status: 204 });
    }
    return Response.json(body);
  }
}
