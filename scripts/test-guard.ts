/** Preloaded by bun test: real network requests may only reach loopback. */
const realFetch = globalThis.fetch;
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])$/;

globalThis.fetch = Object.assign(
  async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!LOOPBACK.test(url.hostname)) throw new Error(`Tests may not reach ${url.hostname}`);
    return realFetch(input, init);
  },
  { preconnect: realFetch.preconnect },
);
