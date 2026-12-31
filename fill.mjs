// Fills the course evaluation form that is open in the browser window.
// "fill" never presses Submit. "all" opens, fills and SUBMITS every course not yet submitted.
import { chromium } from 'playwright';
import readline from 'node:readline';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formTool } from './page.mjs';
import { submitAll } from './auto.mjs';
import { PROFILES, pick } from './ratings.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const url = process.argv[2];
if (!url) { console.log('Usage: node fill.mjs <portal web address>'); process.exit(1); }

const context = await chromium.launchPersistentContext(here('./chrome-profile'), { channel: 'chrome', headless: false, viewport: null });
// Leave pop-up questions ("Are you sure?") for the person at the screen.
const watch = (p) => p.on('dialog', () => {});
context.pages().forEach(watch);
context.on('page', watch);
context.on('close', () => { console.log('Browser closed.'); process.exit(0); });
const first = context.pages()[0] || await context.newPage();
await first.goto(url).catch((e) => console.log('Could not open the address:', e.message));

async function findForms() {
  const found = [];
  for (const page of context.pages()) for (const frame of page.frames()) {
    const info = await frame.evaluate(formTool, { op: 'scan' }).catch(() => null);
    if (info?.questions.length) found.push({ frame, info });
  }
  return found;
}

async function oneForm() {
  const found = await findForms();
  if (found.length !== 1) {
    console.log(found.length ? `${found.length} forms are open. Leave only one open.` : 'No form with radio buttons is open. Open one course form first.');
    return null;
  }
  return found[0];
}

async function check() {
  const form = await oneForm();
  if (form) console.log(JSON.stringify(form.info, null, 1));
}

async function fill(profile) {
  const form = await oneForm();
  if (!form) return;
  const { frame, info } = form;
  if (info.questions.length !== 9 || info.questions.some((q) => !q.ok) || info.boxes.length !== 2) {
    console.log('This form does not look as expected (9 rating questions, 2 text boxes). Nothing was filled. Type "check" for details.');
    return;
  }
  for (const [i, q] of info.questions.entries()) {
    if (q.answered) { console.log(`Q${i + 1}: already ${q.answered}, left alone`); continue; }
    const label = pick(profile);
    const ok = await frame.evaluate(formTool, { op: 'rate', name: q.name, label });
    console.log(`Q${i + 1}: ${ok ? label : 'FAILED, please answer it yourself'}`);
    await frame.waitForTimeout(300);
  }
  const mine = JSON.parse(fs.readFileSync(here('./answers.json'), 'utf8'));
  for (const [i, value] of [mine.q10_three_things_that_helped, mine.q11_three_things_to_improve].entries()) {
    if (info.boxes[i].filled) console.log(`Q${10 + i}: already has text, left alone`);
    else if (!value.trim()) console.log(`Q${10 + i}: empty in answers.json, skipped`);
    else console.log(`Q${10 + i}: ${await frame.evaluate(formTool, { op: 'text', index: i, value }) ? 'filled' : 'FAILED'}`);
  }
  console.log('Done. NOT submitted. Check it in the browser.');
}

console.log(`Log in in the browser window, open ONE course form, then type here:
  fill         mostly satisfied
  fill good    really good course
  fill poor    poor course
  check        describe the open form, change nothing
  all          open, fill and SUBMIT every course left (uses courses.json)
  quit`);
for await (const line of readline.createInterface({ input: process.stdin })) {
  const [cmd, arg = 'normal'] = line.trim().toLowerCase().split(/\s+/);
  try {
    if (cmd === 'quit') break;
    else if (cmd === 'check') await check();
    else if (cmd === 'all') console.log(await submitAll(context));
    else if (cmd === 'fill' && Object.hasOwn(PROFILES, arg)) await fill(arg);
    else if (cmd) console.log('Unknown command.');
  } catch (e) { console.log('Problem:', e.message); }
}
await context.close();
