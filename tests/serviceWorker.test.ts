// Runs public/sw.js against a small fake of the browser's cache and network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import source from '../public/sw.js?raw';

const ORIGIN = 'https://pondo.test';
const page = (v: string) => `<html><script src="/assets/${v}.js"></script><link href="/assets/${v}.css"></html>`;

let stores: Map<string, Map<string, Response>>;
let site: Record<string, () => Response | Promise<Response>>;
let handlers: Record<string, (event: unknown) => void>;

const url = (r: RequestInfo | URL) => new URL(typeof r === 'object' && 'url' in r ? r.url : String(r), ORIGIN).href;
const html = (body: string, status = 200) => () => new Response(body, { status, headers: { 'content-type': 'text/html' } });
const js = (body: string) => () => new Response(body, { headers: { 'content-type': 'text/javascript' } });

async function network(r: RequestInfo | URL): Promise<Response> {
  const answer = site[new URL(url(r)).pathname];
  if (!answer) throw new TypeError('offline');
  return answer();
}

function openStore(name: string) {
  if (!stores.has(name)) stores.set(name, new Map());
  const store = stores.get(name)!;
  return {
    match: async (r: RequestInfo) => store.get(url(r))?.clone(),
    put: async (r: RequestInfo, res: Response) => void store.set(url(r), res),
    addAll: async (all: RequestInfo[]) => {
      for (const r of all) store.set(url(r), await network(r));
    }
  };
}

function publish(version: string) {
  site = {
    '/': html(page(version)),
    // Cloudflare gives the page at other addresses only to the browser itself, not to this worker.
    '/app': html('Not found', 404),
    [`/assets/${version}.js`]: js(version),
    [`/assets/${version}.css`]: js(version),
    '/manifest.webmanifest': js('{}'),
    '/pondo-logo.png': js('logo'),
    '/pondo-icon-192.png': js('icon')
  };
}

async function lifecycle(name: 'install' | 'activate') {
  let work: Promise<unknown> | undefined;
  handlers[name]({ waitUntil: (p: Promise<unknown>) => (work = p) });
  await work;
}

/** What the page would receive, or undefined when the worker leaves the request alone. */
async function load(path: string, navigate = false) {
  const request = { url: new URL(path, ORIGIN).href, method: 'GET', mode: navigate ? 'navigate' : 'no-cors' };
  let answer: Promise<Response> | undefined;
  const background: Promise<unknown>[] = [];
  handlers.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => background.push(p) });
  const res = await answer;
  await Promise.allSettled(background);
  return res;
}
const open = async (path = '/app') => (await load(path, true))!.text();

beforeEach(async () => {
  stores = new Map();
  handlers = {};
  const caches = {
    open: async (name: string) => openStore(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: RequestInfo) => {
      for (const store of stores.values()) if (store.has(url(r))) return store.get(url(r))!.clone();
    }
  };
  const self = {
    addEventListener: (name: string, fn: (event: unknown) => void) => (handlers[name] = fn),
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    location: { origin: ORIGIN }
  };
  new Function('self', 'caches', 'fetch', source)(self, caches, network);
  publish('one');
  openStore('pondo-v3').put(ORIGIN + '/', new Response('v1.0 page'));
  await lifecycle('install');
  await lifecycle('activate');
});
afterEach(() => vi.useRealTimers());

describe('the offline cache', () => {
  it('shows the newest page when online', async () => {
    publish('two');
    expect(await open()).toBe(page('two'));
  });

  it('removes the cache of v1.0', () => {
    expect([...stores.keys()]).toEqual(['pondo-v4']);
  });

  it('opens offline right after installing, with its code', async () => {
    site = {};
    expect(await open('/app?tab=ledger')).toBe(page('one'));
    expect(await (await load('/assets/one.js'))!.text()).toBe('one');
  });

  it('opens the newest page offline, with its code, after seeing it once', async () => {
    publish('two');
    await open('/');
    site = {};
    expect(await open('/app')).toBe(page('two'));
    expect(await (await load('/assets/two.js'))!.text()).toBe('two');
  });

  it('keeps the old page for offline use when the new code cannot be fetched', async () => {
    publish('two');
    delete site['/assets/two.js'];
    expect(await open()).toBe(page('two'));
    site = {};
    expect(await open()).toBe(page('one'));
  });

  it('never keeps a web page that arrives in place of code', async () => {
    publish('two');
    site['/assets/two.js'] = html(page('two'));
    await open();
    site = {};
    expect(await open()).toBe(page('one'));
  });

  it('uses the saved page when the server fails', async () => {
    site['/'] = html('Bad gateway', 502);
    expect(await open()).toBe(page('one'));
  });

  it('uses the saved page when the host says "not found"', async () => {
    site['/'] = html('Not found', 404);
    expect(await open()).toBe(page('one'));
  });

  it('leaves a file opened by its own address alone', async () => {
    expect(await load('/icon.svg', true)).toBeUndefined();
  });

  it('uses the saved page when the network is too slow', async () => {
    vi.useFakeTimers();
    site['/'] = () => new Promise(() => {});
    const request = { url: ORIGIN + '/app', method: 'GET', mode: 'navigate' };
    let answer: Promise<Response> | undefined;
    handlers.fetch({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: () => {} });
    await vi.advanceTimersByTimeAsync(5000);
    expect(await (await answer!).text()).toBe(page('one'));
  });

  it('leaves other sites alone', async () => {
    expect(await load('https://fonts.example/a.css')).toBeUndefined();
  });
});
