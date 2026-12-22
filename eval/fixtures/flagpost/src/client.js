import { fetchRules, startRefreshing } from './refresh.js';
import { evaluate } from './rules.js';

export function createClient({
  url, refreshMs = 30_000, timeoutMs = 3_000, onError = () => {}, fetch,
}) {
  if (!url) throw new TypeError('createClient needs a url');
  let rules = new Map();
  let etag = null;

  const refresh = async () => {
    const next = await fetchRules(url, { etag, timeoutMs, fetch });
    if (next) ({ rules, etag } = next);
  };

  const first = refresh().catch(onError);
  const stop = startRefreshing(refresh, refreshMs, onError);

  return {
    // Resolves once the first download has finished, whether or not it worked.
    ready: () => first,
    isEnabled(flag, user) {
      const rule = rules.get(flag);
      return rule ? evaluate(flag, rule, user) : true;
    },
    close: stop,
  };
}
