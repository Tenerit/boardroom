import { checkRules } from './rules.js';

export async function fetchRules(url, { etag, timeoutMs, fetch = globalThis.fetch }) {
  const res = await fetch(url, {
    headers: etag ? { 'if-none-match': etag } : {},
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 304) return null;
  if (!res.ok) throw new Error(`flag server answered ${res.status}`);
  return { rules: checkRules(await res.json()), etag: res.headers.get('etag') };
}

// Calls `refresh` every `refreshMs`, spread by up to 20%. Returns a stop function.
export function startRefreshing(refresh, refreshMs, onError) {
  let timer;
  let stopped = false;

  const tick = async () => {
    try {
      await refresh();
      schedule();
    } catch (err) {
      onError(err);
    }
  };
  const schedule = () => {
    if (stopped) return;
    timer = setTimeout(tick, refreshMs * (1 + Math.random() * 0.2));
    timer.unref();
  };

  schedule();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
