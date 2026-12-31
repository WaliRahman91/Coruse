// Runs INSIDE the web page, so it must not use anything from outside itself.
// It only clicks radio buttons and types in text boxes. It never submits.
//   {op:'scan'}                    describe the form
//   {op:'rate', name, label}       choose one rating
//   {op:'text', index, value}      fill one text box
export function formTool(cmd) {
  const RATINGS = ['HIGHLY SATISFIED', 'SATISFIED', 'NEUTRAL', 'DISSATISFIED', 'HIGHLY DISSATISFIED'];
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim().toUpperCase();
  const labelOf = (r) => {
    const tries = [...(r.labels || [])].map((l) => l.textContent);
    tries.push(r.getAttribute('aria-label'));
    let text = '';
    for (let n = r.nextSibling; n && !(n.nodeType === 1 && (n.matches('input,br,p,div,table,textarea,button,select') || n.querySelector('input'))); n = n.nextSibling) text += n.textContent;
    tries.push(text);
    const cell = r.closest('td,th');
    if (cell) {
      tries.push(cell.textContent);
      if (cell.nextElementSibling && !cell.nextElementSibling.querySelector('input')) tries.push(cell.nextElementSibling.textContent);
      for (const row of cell.closest('table').rows) tries.push(row.cells[cell.cellIndex]?.textContent);
    }
    tries.push(r.value);
    // Whole-text match only: "SATISFIED" is contained in the other labels.
    return tries.map(norm).find((t) => RATINGS.includes(t)) || null;
  };
  const groups = new Map();
  for (const r of document.querySelectorAll('input[type=radio]')) {
    if (!groups.has(r.name)) groups.set(r.name, []);
    groups.get(r.name).push(r);
  }
  const boxes = [...document.querySelectorAll('textarea, input[type=text]')]
    .filter((b) => b.getClientRects().length && !b.disabled && !b.readOnly);

  if (cmd.op === 'rate') {
    const hit = (groups.get(cmd.name) || []).filter((r) => labelOf(r) === cmd.label);
    if (hit.length !== 1) return false;
    hit[0].click();
    return hit[0].checked;
  }
  if (cmd.op === 'text') {
    const b = boxes[cmd.index];
    const proto = b.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(b, cmd.value);
    b.dispatchEvent(new Event('input', { bubbles: true }));
    b.dispatchEvent(new Event('change', { bubbles: true }));
    return b.value === cmd.value;
  }
  const questions = [...groups].map(([name, rs]) => {
    const labels = rs.map(labelOf);
    const checked = rs.findIndex((r) => r.checked);
    return {
      name, labels,
      ok: rs.length === 5 && RATINGS.every((l) => labels.filter((x) => x === l).length === 1),
      answered: checked < 0 ? null : labels[checked] || '(unknown)',
    };
  });
  return { questions, boxes: boxes.map((b) => ({ tag: b.tagName, name: b.name, filled: b.value.trim() !== '' })) };
}
