const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// One chat call. Retries twice, with a growing pause, when the provider is busy or down.
export async function askModel(messages, { url, name, key, fetch = globalThis.fetch, pauseMs = 1_000 }) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: name, messages, temperature: 0, max_tokens: 400 }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) {
      const body = await res.json();
      return { text: body.choices[0].message.content, usage: body.usage };
    }
    const busy = res.status === 429 || res.status >= 500;
    if (!busy || attempt === 2) throw new Error(`model provider answered ${res.status}`);
    await wait(pauseMs * 2 ** attempt);
  }
}
