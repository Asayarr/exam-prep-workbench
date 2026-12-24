import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { verifyWorkbench } from '../skills/exam-prep-workbench/scripts/verify_workbench.mjs';

const TEMPLATES_DIR = path.resolve('skills/exam-prep-workbench/assets/templates');

function loadTemplatesInSandbox() {
  const storage = new Map();
  const sandbox = {
    console, Math, Date, JSON, parseInt, parseFloat, isNaN, isFinite,
    Number, String, Array, Object, RegExp, Set, Map,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
      clear: () => storage.clear()
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const name of ['math.js', 'store.js', 'practice.js']) {
    const code = fs.readFileSync(path.join(TEMPLATES_DIR, name), 'utf8');
    vm.runInContext(code, sandbox, { filename: name });
  }
  return sandbox.EXAM_APP;
}

test('Store: persistence, heatmap matrix, overrideAttempt, and JSON backup round-trip', () => {
  const APP = loadTemplatesInSandbox();
  const store = APP.Store.createStore({ storageKey: 'test_wb_v1', questionTypes: ['mc', 'fill'] });

  const groups = [{ id: 'ch1', name: '第1章' }, { id: 'ch2', name: '第2章' }];
  const questions = [
    { id: 'q1', group: 'ch1', type: 'mc' },
    { id: 'q2', group: 'ch1', type: 'fill' },
    { id: 'q3', group: 'ch2', type: 'mc' }
  ];

  store.recordAttempt('q1', false, { group: 'ch1', type: 'mc' });
  assert.deepEqual(Array.from(store.getState().wrongIds), ['q1']);

  store.overrideAttempt('q1', true);
  assert.deepEqual(Array.from(store.getState().wrongIds), []);
  assert.equal(store.getState().attempts.q1.correctCount, 1);

  const matrix = store.getHeatmapMatrix(questions, groups);
  assert.equal(matrix[0].cells[0].level, 4); // ch1 mc 1/1 mastered
  assert.equal(matrix[0].cells[1].level, 0); // ch1 fill 0/1

  const exported = store.exportJSON();
  store.resetAll();
  assert.equal(Object.keys(store.getState().attempts).length, 0);
  assert.equal(store.importJSON(exported).ok, true);
  assert.equal(store.getState().attempts.q1.lastCorrect, true);
});

test('Practice: option shuffling with pinLast, dual-track errata grading, and loose fill matching', () => {
  const APP = loadTemplatesInSandbox();
  const qDispute = {
    id: 'q-disp',
    group: 'ch1',
    type: 'mc',
    stem: '测试争议题',
    options: ['选项A', '选项B', '选项C', '以上都不对'],
    answerIndex: 1,
    rawAnswerIndex: 0,
    pinLast: true,
    errataLevel: 'dispute',
    errata: '原题库选 A，严谨答案选 B'
  };

  const rng = APP.Practice.mulberry32(42);
  const view = APP.Practice.prepareQuestionView(qDispute, true, rng);
  assert.equal(view.originalIndexMap[3], 3, 'pinLast must keep last option fixed');

  // Compatible mode accepts both raw and rigorous answer on dispute
  assert.equal(APP.Practice.gradeQuestion(qDispute, { index: 0 }, 'compatible').correct, true);
  assert.equal(APP.Practice.gradeQuestion(qDispute, { index: 1 }, 'compatible').correct, true);
  // Raw mode strictly grades by rawAnswerIndex
  assert.equal(APP.Practice.gradeQuestion(qDispute, { index: 0 }, 'raw').correct, true);
  assert.equal(APP.Practice.gradeQuestion(qDispute, { index: 1 }, 'raw').correct, false);

  // Math-aware fill & C-case-sensitive fill
  const qMath = { id: 'q-m', type: 'fill', useMath: true, acceptedAnswers: [['0.5', '1/2']] };
  assert.equal(APP.Practice.gradeQuestion(qMath, { text: '50%' }, 'compatible').correct, true);
  assert.equal(APP.Practice.gradeQuestion(qMath, { text: '１／２' }, 'compatible').correct, true);

  const qCode = { id: 'q-c', type: 'fill', caseSensitive: true, acceptedAnswers: [['sizeof(int)']] };
  assert.equal(APP.Practice.gradeQuestion(qCode, { text: 'sizeof( int )' }, 'compatible').correct, true);
  assert.equal(APP.Practice.gradeQuestion(qCode, { text: 'SIZEOF(int)' }, 'compatible').correct, false);
});

test('verify_workbench: passes valid zero-CORS fixture and catches CORS/CDN/bad-data fixture', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-test-'));
  try {
    // 1. Valid fixture
    const okDir = path.join(tmpRoot, 'ok');
    fs.mkdirSync(path.join(okDir, 'data'), { recursive: true });
    fs.mkdirSync(path.join(okDir, 'styles'), { recursive: true });
    fs.writeFileSync(path.join(okDir, 'styles/github.css'), 'body{}');
    fs.writeFileSync(
      path.join(okDir, 'data/questions.js'),
      'window.EXAM_APP = window.EXAM_APP || {}; window.EXAM_APP.QUESTIONS = [{ id: "q1", type: "mc", stem: "测试题干", options: ["A","B"], answerIndex: 0 }];'
    );
    fs.writeFileSync(
      path.join(okDir, 'index.html'),
      '<!doctype html><link rel="stylesheet" href="styles/github.css"><script src="data/questions.js"></script>'
    );
    const okRes = verifyWorkbench(okDir, { noEmoji: true });
    assert.equal(okRes.ok, true, okRes.errors.join('; '));
    assert.equal(okRes.stats.questions, 1);

    // 2. Broken fixture (module script + CDN + fetch + duplicate ID + out-of-range answerIndex)
    const badDir = path.join(tmpRoot, 'bad');
    fs.mkdirSync(path.join(badDir, 'data'), { recursive: true });
    fs.writeFileSync(
      path.join(badDir, 'data/bad.js'),
      'fetch("./x.json"); window.EXAM_APP = { QUESTIONS: [{ id: "dup", type: "mc", stem: "题1", options: ["A","B"], answerIndex: 5 }, { id: "dup", type: "mc", stem: "题2", options: ["A","B"], answerIndex: 0, errataLevel: "error" }] };'
    );
    fs.writeFileSync(
      path.join(badDir, 'index.html'),
      '<link rel="stylesheet" href="https://cdn.example.com/a.css"><script type="module" src="data/bad.js"></script><img src="missing.png">'
    );
    const badRes = verifyWorkbench(badDir);
    assert.equal(badRes.ok, false);
    const joined = badRes.errors.join('\n');
    assert.match(joined, /type="module"/);
    assert.match(joined, /CDN/);
    assert.match(joined, /missing\.png/);
    assert.match(joined, /fetch\(\)/);
    assert.match(joined, /Duplicate question ID/);
    assert.match(joined, /out-of-range answerIndex/);
    assert.match(joined, /without errata explanation/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
