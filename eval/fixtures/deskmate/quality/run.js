// Asks the model about every ticket in tickets.json and writes last-run.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { triage } from '../src/triage.js';

const { MODEL_URL: url, MODEL_NAME: name, MODEL_KEY: key } = process.env;
const tickets = JSON.parse(readFileSync(new URL('./tickets.json', import.meta.url), 'utf8'));

const wrong = [];
for (const { text, urgency } of tickets) {
  const answer = await triage({ body: text }, { url, name, key });
  if (answer.urgency !== urgency) wrong.push({ text, expected: urgency, answered: answer.urgency });
}
const correct = tickets.length - wrong.length;
const report = {
  date: new Date().toISOString().slice(0, 10),
  model: name,
  tickets: tickets.length,
  correct,
  accuracy: Number((correct / tickets.length).toFixed(3)),
  wrong,
};
writeFileSync(new URL('./last-run.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
console.log(`${correct} of ${tickets.length} correct (${(report.accuracy * 100).toFixed(0)}%)`);
