// Checks the practice question files. Run from the repository root: node tools/check-exams.js
const fs = require('fs'), vm = require('vm');
let bad = 0;
for (const file of fs.readdirSync('assets/exams').filter(f => f.endsWith('.js'))) {
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync('assets/exams/' + file, 'utf8'), box);
  const exam = box.window.PRACTICE_EXAM, ids = new Set(), stems = new Set(), count = {};
  const fail = (q, text) => { bad++; console.log(file, q.id || '(no id)', text); };
  for (const q of exam.questions) {
    if (!q.id || ids.has(q.id)) fail(q, 'needs its own id');
    if (stems.has(q.question)) fail(q, 'repeats another question');
    if (!exam.sections[q.section - 1]) fail(q, 'has an unknown section');
    if (!Array.isArray(q.options) || q.options.length !== 4 || new Set(q.options).size !== 4) fail(q, 'needs four different options');
    if (!(q.answer >= 0 && q.answer < 4)) fail(q, 'needs an answer from 0 to 3');
    if (!q.question || !q.why || !q.topic) fail(q, 'needs a question, a topic and an explanation');
    if (((q.question + q.options.join('') + q.why).match(/`/g) || []).length % 2) fail(q, 'has an unclosed backtick');
    ids.add(q.id); stems.add(q.question); count[q.section] = (count[q.section] || 0) + 1;
  }
  const total = exam.sections.reduce((n, s) => n + s.weight, 0);
  if (total !== 100) { bad++; console.log(file, 'section weights add up to', total); }
  console.log(file + ':', exam.questions.length, 'questions, by section', Object.values(count).join(', '));
}
process.exit(bad ? 1 : 0);
