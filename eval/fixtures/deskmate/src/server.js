import { createApp } from './app.js';
import { openStore } from './store.js';

const { PORT = 8080, HELPDESK_SECRET, MODEL_URL, MODEL_NAME, MODEL_KEY, DATA_DIR = 'data' } = process.env;

const app = createApp({
  secret: HELPDESK_SECRET,
  store: openStore(DATA_DIR),
  model: { url: MODEL_URL, name: MODEL_NAME, key: MODEL_KEY },
});
app.listen(PORT, () => console.log(`deskmate on :${PORT}`));
