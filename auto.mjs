// Opens each "Not Submitted" course, fills it, submits it ONCE and checks the list.
// Stops at the first unexpected thing. Results are saved in results.json.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formTool } from './page.mjs';
import { pick } from './ratings.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const LIST = 'https://eduboard.uit.edu/StudentPortal/Survey/1';
const GRID = '#ctl00_ContentPlaceHolder1_TgridSurvey_ctl00';
const CONFIRM = /^Are you sure you want to Submit \?\s+Total Numbers of Questions 11\s+Total Attempt 11\s+Remaining 0$/;
const need = (ok, why) => { if (!ok) throw new Error(why); };

async function readList(page) {
  await page.goto(LIST);
  await page.waitForSelector(GRID, { timeout: 30000 }).catch(() => { throw new Error('The course list did not open. You may be logged out.'); });
  return page.$$eval(`${GRID} tr[id]`, (rows) => rows.map((r) => {
    const t = (k) => r.querySelector(`[id$=_${k}]`)?.textContent.trim();
    return { id: r.id, form: t('lblSurveyOrExamName'), course: t('lblCourse'), faculty: t('lblEmployeeName'), status: t('lblStatus') };
  }));
}

export async function submitAll(context, max = Infinity) {
  const courses = JSON.parse(fs.readFileSync(here('./courses.json'), 'utf8'));
  const file = here('./results.json');
  const results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const save = () => fs.writeFileSync(file, JSON.stringify(results, null, 2));
  const page = context.pages()[0];
  const seen = [];
  let mayConfirm = false;
  const onDialog = async (d) => {
    if (d.type() === 'beforeunload') return d.accept().catch(() => {});
    seen.push(`${d.type()}: ${d.message()}`);
    if (mayConfirm && d.type() === 'confirm' && CONFIRM.test(d.message().trim())) { mayConfirm = false; return d.accept(); }
    return d.dismiss().catch(() => {});
  };
  page.on('dialog', onDialog);
  try {
    for (let n = 0; n < max; n++) {
      const row = (await readList(page)).find((r) => r.status === 'Not Submitted' && r.form === 'Course Evaluation');
      if (!row) return 'No course is left to submit.';
      const plan = courses[row.course];
      need(plan, `${row.course}: not in courses.json`);
      need(!results.some((r) => r.course === row.course), `${row.course}: was tried before but still shows Not Submitted`);

      await page.locator(`[id="${row.id}"] .BtnGrid`).click();
      await page.waitForSelector('input[type=radio]', { timeout: 30000 });
      await page.waitForTimeout(1500);
      const heading = await page.evaluate(() => document.body.innerText.match(/Faculty:\s*(.+?)\s*\|\s*Course:\s*([^\n|]+)/)?.slice(1).map((s) => s.trim()));
      need(heading && heading[0] === row.faculty && heading[1].startsWith(row.course) && !/^\s*\(/.test(heading[1].slice(row.course.length)), `${row.course}: the form is for ${JSON.stringify(heading)}`);

      const scan = await page.evaluate(formTool, { op: 'scan' });
      need(scan.questions.length === 9 && scan.questions.every((q) => q.ok) && scan.boxes.length === 2, `${row.course}: different form layout`);
      const asked = await page.$$eval('textarea', (ts) => ts.map((t) => { const q = t.closest('[id^=ques]'); return (document.getElementById(q?.id.replace('ques', 'quesHead')) || q)?.innerText || ''; }));
      need(/help/i.test(asked[0]) && /improv/i.test(asked[1]), `${row.course}: text questions are ${JSON.stringify(asked)}`);

      const want = scan.questions.map((q) => q.answered || pick(plan.type));
      for (const [i, q] of scan.questions.entries()) {
        if (!q.answered) need(await page.evaluate(formTool, { op: 'rate', name: q.name, label: want[i] }), `${row.course}: could not set question ${i + 1}`);
        await page.waitForTimeout(200);
      }
      for (const [i, value] of [plan.q10, plan.q11].entries()) await page.evaluate(formTool, { op: 'text', index: i, value });
      const now = await page.evaluate(formTool, { op: 'scan' });
      const texts = await page.$$eval('textarea', (ts) => ts.map((t) => t.value));
      need(now.questions.every((q, i) => q.answered === want[i]) && texts[0] === plan.q10 && texts[1] === plan.q11, `${row.course}: answers did not stay in place`);

      const rec = { course: row.course, faculty: row.faculty, ratings: want, q10: plan.q10, q11: plan.q11, status: 'Submit pressed, not confirmed' };
      results.push(rec); save();
      seen.length = 0; mayConfirm = true;
      await page.click('#btnSubmit');
      await page.waitForSelector('#greetingModel.show, #greetingModel.in', { timeout: 45000 }).catch(() => {});
      mayConfirm = false;
      need(seen.length === 1 && seen[0].startsWith('confirm: Are you sure'), `${row.course}: unexpected message ${JSON.stringify(seen)}`);

      rec.status = (await readList(page)).find((r) => r.id === row.id && r.course === row.course)?.status || 'missing from list';
      save();
      console.log(`${row.course}: ${rec.status}`);
      need(rec.status === 'Submitted', `${row.course}: the list shows "${rec.status}" after submitting`);
    }
    return `Done with ${max}.`;
  } catch (e) {
    return `STOPPED: ${e.message}${seen.length ? ' | messages: ' + JSON.stringify(seen) : ''}`;
  } finally { page.off('dialog', onDialog); }
}
