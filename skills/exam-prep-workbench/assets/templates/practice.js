/*
 * Exam Prep Workbench — 通用离线刷题与双轨勘误判分引擎
 * 支持：Fisher-Yates 选项洗牌（支持 pinLast 固定尾项）、多维筛选、双轨勘误判分、
 * 多空宽松匹配（区分代码大小写敏感与数值/中文宽松）、键盘快捷键映射。
 * 零 CORS file:// 挂载到 window.EXAM_APP.Practice
 */
(function (global) {
  'use strict';

  var app = (global.EXAM_APP = global.EXAM_APP || {});
  var LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fisherYates(arr, rng) {
    var r = typeof rng === 'function' ? rng : Math.random;
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  /* 过滤题库：支持 group/module/chapter、type、tier、scope(core/all)、status、keyword */
  function filterQuestions(allQuestions, state, filters) {
    var f = Object.assign({
      group: 'all',
      type: 'all',
      tier: 'all',
      scope: 'all',   // 'all' | 'core'
      status: 'all',  // 'all' | 'unanswered' | 'wrong' | 'starred' | 'errata'
      keyword: ''
    }, filters || {});

    var attempts = (state && state.attempts) || {};
    var wrongSet = {};
    var favSet = {};
    ((state && state.wrongIds) || []).forEach(function (id) { wrongSet[id] = true; });
    ((state && state.favorites) || []).forEach(function (id) { favSet[id] = true; });
    var kw = String(f.keyword || '').trim().toLowerCase();

    return (allQuestions || []).filter(function (q) {
      var qg = String(q.group != null ? q.group : (q.module != null ? q.module : (q.chapter != null ? q.chapter : '')));
      if (f.group !== 'all' && qg !== String(f.group)) return false;
      if (f.type !== 'all' && q.type !== f.type) return false;
      if (f.tier !== 'all' && String(q.tier) !== String(f.tier)) return false;
      if (f.scope === 'core' && !q.isCore) return false;
      if (f.status === 'unanswered' && attempts[q.id] && attempts[q.id].count > 0) return false;
      if (f.status === 'wrong' && !wrongSet[q.id]) return false;
      if (f.status === 'starred' && !favSet[q.id]) return false;
      if (f.status === 'errata' && !q.errataLevel) return false;
      if (kw) {
        var hay = [q.id, q.rawNo, q.stem, (q.options || []).join(' '), q.analysis, q.displayAnswer].join(' ').toLowerCase();
        if (hay.indexOf(kw) === -1) return false;
      }
      return true;
    });
  }

  /* 选项洗牌视图：支持 pinLast=true 时固定最后一项（如“以上都对/均不正确”） */
  function prepareQuestionView(q, shuffleOptions, rng) {
    if (q.type !== 'mc' || !Array.isArray(q.options)) {
      var base = (q.options || []).map(function (_, i) { return i; });
      return { question: q, displayOptions: (q.options || []).slice(), originalIndexMap: base };
    }
    var indices = q.options.map(function (_, i) { return i; });
    if (shuffleOptions && indices.length > 1) {
      if (q.pinLast && indices.length > 2) {
        var head = fisherYates(indices.slice(0, indices.length - 1), rng);
        head.push(indices[indices.length - 1]);
        indices = head;
      } else {
        indices = fisherYates(indices, rng);
      }
    }
    return {
      question: q,
      displayOptions: indices.map(function (i) { return q.options[i]; }),
      originalIndexMap: indices
    };
  }

  /* 填空归一化 */
  function toHalfWidth(s) {
    return String(s == null ? '' : s)
      .replace(/[\uFF01-\uFF5E]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      })
      .replace(/\u3000/g, ' ')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");
  }

  function normalizeFill(s) {
    var v = toHalfWidth(s).replace(/\\n/g, ' ').trim().replace(/\s+/g, ' ');
    if (v === ';') return ';';
    return v.replace(/\s*;+\s*$/, '').trim();
  }

  function stripSpaces(s) {
    return s.replace(/\s+/g, '');
  }

  function caseLooseAllowed(accepted, forceCaseSensitive) {
    if (forceCaseSensitive) return false;
    return /^[\s0-9a-fA-FxXuUlL.+\-eE]*$/.test(accepted) || /[\u4e00-\u9fa5]/.test(accepted);
  }

  function matchBlank(input, acceptedList, opts) {
    var options = opts || {};
    var a = normalizeFill(input);
    if (!a) return false;
    var list = Array.isArray(acceptedList) ? acceptedList : [acceptedList];

    if (options.useMath && app.Math && typeof app.Math.checkMathFill === 'function') {
      if (app.Math.checkMathFill(input, list).correct) return true;
    }

    for (var i = 0; i < list.length; i++) {
      var b = normalizeFill(list[i]);
      if (!b) continue;
      if (a === b) return true;
      if (stripSpaces(a) === stripSpaces(b)) return true;
      if (!options.caseSensitive && (options.caseInsensitive || caseLooseAllowed(b, false))) {
        if (stripSpaces(a).toLowerCase() === stripSpaces(b).toLowerCase()) return true;
      }
    }
    return false;
  }

  function splitFillInput(text, blankCount) {
    var n = Math.max(1, blankCount || 1);
    var t = String(text == null ? '' : text);
    if (n === 1) return [t];
    var parts = t.split(/\s*[;\uFF1B\u3001|]\s*|\n+/).filter(function (x) { return x.trim() !== ''; });
    if (parts.length !== n) parts = t.trim().split(/\s+/);
    while (parts.length < n) parts.push('');
    return parts.slice(0, n);
  }

  function checkFillAnswer(inputs, acceptedAnswers, opts) {
    var acc = Array.isArray(acceptedAnswers) ? acceptedAnswers : [];
    var n = Math.max(1, acc.length);
    var arr = Array.isArray(inputs) ? inputs : splitFillInput(inputs, n);
    var perBlank = [];
    for (var i = 0; i < n; i++) {
      var list = acc[i];
      if (!Array.isArray(list)) list = list == null ? [] : [String(list)];
      perBlank.push(matchBlank(arr[i], list, opts));
    }
    return { correct: perBlank.length > 0 && perBlank.every(Boolean), perBlank: perBlank };
  }

  /* 双轨勘误判分：errataLevel = null | 'error' | 'dispute' */
  function expectedIndicesFor(q, gradingMode) {
    var raw = typeof q.rawAnswerIndex === 'number' ? q.rawAnswerIndex : q.answerIndex;
    if (gradingMode === 'raw') return [raw];
    var out = [q.answerIndex];
    if (q.errataLevel === 'dispute') {
      if (typeof raw === 'number' && out.indexOf(raw) === -1) out.push(raw);
      (q.acceptedIndices || []).forEach(function (i) {
        if (typeof i === 'number' && out.indexOf(i) === -1) out.push(i);
      });
    }
    return out.filter(function (i) { return typeof i === 'number'; });
  }

  function optionLabel(q, idx) {
    if (q.type === 'tf') return idx === 0 ? '对' : '错';
    var text = (q.options || [])[idx];
    return (LETTERS[idx] || '?') + '. ' + (text == null ? '' : text);
  }

  function gradeQuestion(q, submission, gradingMode) {
    var mode = gradingMode === 'raw' ? 'raw' : 'compatible';
    var sub = submission || {};
    var isErrata = !!q.errataLevel;

    if (q.type === 'mc' || q.type === 'tf') {
      var idx = typeof sub.index === 'number' ? sub.index : sub.originalIndex;
      var expected = expectedIndicesFor(q, mode);
      var primary = mode === 'raw' && typeof q.rawAnswerIndex === 'number' ? q.rawAnswerIndex : q.answerIndex;
      return {
        correct: typeof idx === 'number' && expected.indexOf(idx) !== -1,
        answered: typeof idx === 'number',
        expectedIndices: expected,
        primaryIndex: primary,
        expectedDisplay: expected.map(function (i) { return optionLabel(q, i); }).join(' / '),
        perBlank: null,
        isErrata: isErrata,
        mode: mode
      };
    }

    if (q.type === 'fill') {
      var useRaw = mode === 'raw' && Array.isArray(q.rawAcceptedAnswers) && q.rawAcceptedAnswers.length;
      var accepted = useRaw ? q.rawAcceptedAnswers : q.acceptedAnswers;
      if (!Array.isArray(accepted) || !accepted.length) accepted = [[q.displayAnswer || '']];
      var inputs = Array.isArray(sub.texts) ? sub.texts : splitFillInput(sub.text, accepted.length);
      var check = checkFillAnswer(inputs, accepted, {
        useMath: !!q.useMath,
        caseSensitive: !!q.caseSensitive,
        caseInsensitive: !!q.caseInsensitive
      });
      var anyInput = inputs.some(function (t) { return String(t || '').trim() !== ''; });
      return {
        correct: check.correct,
        answered: anyInput,
        expectedIndices: null,
        primaryIndex: null,
        expectedDisplay: q.displayAnswer || accepted.map(function (x) { return Array.isArray(x) ? x[0] : x; }).join(' ; '),
        perBlank: check.perBlank,
        isErrata: isErrata,
        mode: mode
      };
    }

    return { correct: false, answered: false, expectedIndices: null, primaryIndex: null, expectedDisplay: '', perBlank: null, isErrata: isErrata, mode: mode };
  }

  function keyToAction(key, q) {
    if (!q) return null;
    var k = String(key || '');
    if (k === 'Enter') return { action: 'enter' };
    if (k === 's' || k === 'S') return { action: 'star' };
    if (k === 'ArrowRight') return { action: 'next' };
    if (k === 'ArrowLeft') return { action: 'prev' };
    if (q.type === 'tf') {
      if (k === 't' || k === 'T' || k === '1') return { action: 'choose', index: 0 };
      if (k === 'f' || k === 'F' || k === '2') return { action: 'choose', index: 1 };
    }
    if (q.type === 'mc' && /^[1-8]$/.test(k)) {
      var n = Number(k) - 1;
      if (n < (q.options || []).length) return { action: 'choose', displayIndex: n };
    }
    return null;
  }

  app.Practice = {
    LETTERS: LETTERS,
    mulberry32: mulberry32,
    fisherYates: fisherYates,
    filterQuestions: filterQuestions,
    prepareQuestionView: prepareQuestionView,
    normalizeFill: normalizeFill,
    checkFillAnswer: checkFillAnswer,
    expectedIndicesFor: expectedIndicesFor,
    gradeQuestion: gradeQuestion,
    keyToAction: keyToAction
  };
})(typeof window !== 'undefined' ? window : globalThis);
