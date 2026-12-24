/*
 * Exam Prep Workbench — 通用本地持久化与热力图统计骨架
 * 纯 file:// 运行：挂载到 window.EXAM_APP.Store，Node 测试可传入 mock storage。
 */
(function (global) {
  'use strict';

  var app = (global.EXAM_APP = global.EXAM_APP || {});
  var DEFAULT_TYPES = ['mc', 'fill', 'tf', 'short'];
  var NOTE_STATES = ['mastered', 'fuzzy'];

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function uniqStrings(arr) {
    if (!Array.isArray(arr)) return [];
    var seen = {};
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      if (typeof x === 'string' && x && !seen[x]) {
        seen[x] = true;
        out.push(x);
      }
    }
    return out;
  }

  function createDefaultState() {
    return {
      version: 1,
      settings: {
        theme: 'light',
        shuffleOptions: true,
        gradingMode: 'compatible', // 'compatible' | 'raw'
        practiceMode: 'quiz',      // 'quiz' | 'study'
        maskEnabled: false
      },
      attempts: {},       // qId -> { count, correctCount, lastCorrect, group, type, updatedAt }
      wrongIds: [],       // string[]
      favorites: [],      // string[]
      notesStatus: {},    // noteId -> 'mastered' | 'fuzzy'
      lessonsDone: [],    // string[]
      examplesDone: [],   // string[]
      customExamples: [], // CustomExample[]
      examHistory: [],    // ExamRecord[]
      activeExam: null
    };
  }

  function sanitizeState(raw, allowedTypes) {
    var def = createDefaultState();
    var types = Array.isArray(allowedTypes) && allowedTypes.length ? allowedTypes : DEFAULT_TYPES;
    if (!isPlainObject(raw)) return def;

    var s = isPlainObject(raw.settings) ? raw.settings : {};
    def.settings.theme = s.theme === 'dark' ? 'dark' : 'light';
    def.settings.shuffleOptions = typeof s.shuffleOptions === 'boolean' ? s.shuffleOptions : true;
    def.settings.gradingMode = s.gradingMode === 'raw' ? 'raw' : 'compatible';
    def.settings.practiceMode = s.practiceMode === 'study' ? 'study' : 'quiz';
    def.settings.maskEnabled = !!s.maskEnabled;

    if (isPlainObject(raw.attempts)) {
      Object.keys(raw.attempts).forEach(function (k) {
        var v = raw.attempts[k];
        if (isPlainObject(v) && typeof v.count === 'number' && isFinite(v.count)) {
          var count = Math.max(0, Math.floor(v.count));
          def.attempts[k] = {
            count: count,
            correctCount: Math.min(count, Math.max(0, Math.floor(Number(v.correctCount) || 0))),
            lastCorrect: !!v.lastCorrect,
            group: String(v.group != null ? v.group : (v.module != null ? v.module : (v.chapter != null ? v.chapter : ''))),
            type: types.indexOf(v.type) !== -1 ? v.type : types[0],
            updatedAt: Number(v.updatedAt) || 0
          };
        }
      });
    }

    def.wrongIds = uniqStrings(raw.wrongIds);
    def.favorites = uniqStrings(raw.favorites);
    def.lessonsDone = uniqStrings((raw.lessonsDone || []).map(String));
    def.examplesDone = uniqStrings(raw.examplesDone);

    if (isPlainObject(raw.notesStatus)) {
      Object.keys(raw.notesStatus).forEach(function (k) {
        if (NOTE_STATES.indexOf(raw.notesStatus[k]) !== -1) {
          def.notesStatus[k] = raw.notesStatus[k];
        }
      });
    }

    if (Array.isArray(raw.customExamples)) {
      def.customExamples = raw.customExamples
        .filter(function (ex) { return isPlainObject(ex) && typeof ex.title === 'string' && typeof ex.problem === 'string'; })
        .map(function (ex, idx) {
          return {
            id: typeof ex.id === 'string' && ex.id ? ex.id : 'custom-ex-' + Date.now() + '-' + idx,
            group: String(ex.group != null ? ex.group : (ex.chapter != null ? ex.chapter : 'custom')),
            title: ex.title,
            sourceTag: typeof ex.sourceTag === 'string' ? ex.sourceTag : '自定义追加例题',
            points: Number(ex.points) || 8,
            problem: ex.problem,
            hint: typeof ex.hint === 'string' ? ex.hint : '',
            steps: Array.isArray(ex.steps) ? ex.steps : [],
            finalAnswer: typeof ex.finalAnswer === 'string' ? ex.finalAnswer : '',
            isCustom: true
          };
        });
    }

    if (Array.isArray(raw.examHistory)) {
      def.examHistory = raw.examHistory
        .filter(function (r) { return isPlainObject(r) && isFinite(Number(r.totalScore)) && isFinite(Number(r.finishedAt)); })
        .slice(0, 50);
    }

    if (isPlainObject(raw.activeExam)) {
      def.activeExam = raw.activeExam;
    }

    return def;
  }

  /**
   * options: { storageKey?: string, questionTypes?: string[], storage?: StorageLike, initialWrongIds?: string[] }
   */
  function createStore(options) {
    var opts = isPlainObject(options) ? options : {};
    var storageKey = opts.storageKey || 'exam_prep_workbench_v1';
    var questionTypes = Array.isArray(opts.questionTypes) && opts.questionTypes.length ? opts.questionTypes : DEFAULT_TYPES;
    var storage = opts.storage || null;

    if (!storage) {
      try {
        storage = typeof global.localStorage !== 'undefined' ? global.localStorage : null;
      } catch (e) {
        storage = null;
      }
    }

    function load() {
      if (!storage || typeof storage.getItem !== 'function') {
        var fresh = createDefaultState();
        fresh.wrongIds = uniqStrings(opts.initialWrongIds || []);
        return fresh;
      }
      try {
        var rawStr = storage.getItem(storageKey);
        if (!rawStr) {
          var init = createDefaultState();
          init.wrongIds = uniqStrings(opts.initialWrongIds || []);
          return init;
        }
        return sanitizeState(JSON.parse(rawStr), questionTypes);
      } catch (e) {
        return createDefaultState();
      }
    }

    var state = load();

    function persist() {
      if (!storage || typeof storage.setItem !== 'function') return;
      try {
        storage.setItem(storageKey, JSON.stringify(state));
      } catch (e) {
        /* 隐私模式或存储配额不足时静默失败 */
      }
    }

    function setWrong(qId, isWrong) {
      var idx = state.wrongIds.indexOf(qId);
      if (isWrong && idx === -1) state.wrongIds.push(qId);
      if (!isWrong && idx !== -1) state.wrongIds.splice(idx, 1);
    }

    function recordAttempt(qId, isCorrect, meta) {
      var m = isPlainObject(meta) ? meta : {};
      var prev = state.attempts[qId] || {
        count: 0,
        correctCount: 0,
        lastCorrect: false,
        group: '',
        type: questionTypes[0],
        updatedAt: 0
      };
      prev.count += 1;
      if (isCorrect) prev.correctCount += 1;
      prev.lastCorrect = !!isCorrect;
      if (m.group != null) prev.group = String(m.group);
      else if (m.module != null) prev.group = String(m.module);
      else if (m.chapter != null) prev.group = String(m.chapter);
      if (m.type) prev.type = m.type;
      prev.updatedAt = Date.now();
      state.attempts[qId] = prev;
      setWrong(qId, !isCorrect);
      persist();
      return prev;
    }

    function overrideAttempt(qId, isCorrect) {
      var a = state.attempts[qId];
      if (!a || a.count === 0) return null;
      if (a.lastCorrect && !isCorrect) a.correctCount = Math.max(0, a.correctCount - 1);
      if (!a.lastCorrect && isCorrect) a.correctCount = Math.min(a.count, a.correctCount + 1);
      a.lastCorrect = !!isCorrect;
      a.updatedAt = Date.now();
      setWrong(qId, !isCorrect);
      persist();
      return a;
    }

    function toggleFavorite(qId) {
      var idx = state.favorites.indexOf(qId);
      if (idx === -1) state.favorites.push(qId);
      else state.favorites.splice(idx, 1);
      persist();
      return idx === -1;
    }

    function setNoteStatus(noteId, status) {
      if (NOTE_STATES.indexOf(status) === -1 || state.notesStatus[noteId] === status) {
        delete state.notesStatus[noteId];
      } else {
        state.notesStatus[noteId] = status;
      }
      persist();
      return state.notesStatus[noteId] || null;
    }

    function toggleListId(listName, id) {
      var strId = String(id);
      var arr = state[listName];
      var idx = arr.indexOf(strId);
      if (idx === -1) arr.push(strId);
      else arr.splice(idx, 1);
      persist();
      return idx === -1;
    }

    function setSetting(key, value) {
      var st = state.settings;
      if (key === 'theme') st.theme = value === 'dark' ? 'dark' : 'light';
      else if (key === 'shuffleOptions') st.shuffleOptions = !!value;
      else if (key === 'gradingMode') st.gradingMode = value === 'raw' ? 'raw' : 'compatible';
      else if (key === 'practiceMode') st.practiceMode = value === 'study' ? 'study' : 'quiz';
      else if (key === 'maskEnabled') st.maskEnabled = !!value;
      persist();
    }

    function addCustomExample(ex) {
      var item = Object.assign({}, ex, {
        id: ex.id || 'custom-ex-' + Date.now(),
        sourceTag: ex.sourceTag || '自定义追加例题',
        points: Number(ex.points) || 8,
        isCustom: true
      });
      state.customExamples.unshift(item);
      persist();
      return item;
    }

    function deleteCustomExample(id) {
      state.customExamples = state.customExamples.filter(function (x) { return x.id !== id; });
      persist();
    }

    function saveExamRecord(rec) {
      state.examHistory.unshift(rec);
      if (state.examHistory.length > 50) state.examHistory = state.examHistory.slice(0, 50);
      persist();
    }

    function setActiveExam(exam) {
      state.activeExam = exam || null;
      persist();
    }

    /**
     * 生成 GitHub 风格掌握度热力图矩阵：groups × types
     * groups: [{ id, name, shortName? }]
     * groupGetter: (q) => String(q.group ?? q.module ?? q.chapter)
     */
    function getHeatmapMatrix(allQuestions, groups, typesOverride) {
      var list = Array.isArray(allQuestions) ? allQuestions : [];
      var gs = Array.isArray(groups) ? groups : [];
      var types = Array.isArray(typesOverride) && typesOverride.length ? typesOverride : questionTypes;

      return gs.map(function (g) {
        var gid = String(g.id);
        var cells = types.map(function (qType) {
          var bucket = list.filter(function (q) {
            var qg = String(q.group != null ? q.group : (q.module != null ? q.module : (q.chapter != null ? q.chapter : '')));
            return qg === gid && q.type === qType;
          });
          var total = bucket.length;
          var attempted = 0;
          var mastered = 0;
          for (var i = 0; i < bucket.length; i++) {
            var a = state.attempts[bucket[i].id];
            if (a && a.count > 0) {
              attempted += 1;
              if (a.lastCorrect) mastered += 1;
            }
          }
          var ratio = total > 0 ? mastered / total : 0;
          var level = 0;
          if (total > 0) {
            if (ratio >= 0.95) level = 4;
            else if (ratio >= 0.65) level = 3;
            else if (ratio >= 0.35) level = 2;
            else if (attempted > 0) level = 1;
          }
          return { group: gid, type: qType, total: total, attempted: attempted, mastered: mastered, ratio: ratio, level: level };
        });
        return { group: gid, name: g.name, shortName: g.shortName || g.name, cells: cells };
      });
    }

    function exportJSON() {
      return JSON.stringify(state, null, 2);
    }

    function importJSON(rawStr) {
      try {
        var parsed = JSON.parse(rawStr);
        if (!isPlainObject(parsed) || typeof parsed.version !== 'number' || !isPlainObject(parsed.settings) || !isPlainObject(parsed.attempts)) {
          return { ok: false, error: '备份文件格式不正确，缺少 version / settings / attempts 字段' };
        }
        state = sanitizeState(parsed, questionTypes);
        persist();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: 'JSON 解析失败：' + e.message };
      }
    }

    function resetAll() {
      var theme = state.settings.theme;
      state = createDefaultState();
      state.settings.theme = theme;
      state.wrongIds = uniqStrings(opts.initialWrongIds || []);
      persist();
    }

    return {
      getState: function () { return state; },
      persist: persist,
      recordAttempt: recordAttempt,
      overrideAttempt: overrideAttempt,
      addWrong: function (qId) { setWrong(qId, true); persist(); },
      removeWrong: function (qId) { setWrong(qId, false); persist(); },
      toggleFavorite: toggleFavorite,
      isFavorite: function (qId) { return state.favorites.indexOf(qId) !== -1; },
      setNoteStatus: setNoteStatus,
      toggleLessonDone: function (id) { return toggleListId('lessonsDone', id); },
      toggleExampleDone: function (id) { return toggleListId('examplesDone', id); },
      setSetting: setSetting,
      addCustomExample: addCustomExample,
      deleteCustomExample: deleteCustomExample,
      saveExamRecord: saveExamRecord,
      setActiveExam: setActiveExam,
      getActiveExam: function () { return state.activeExam; },
      getHeatmapMatrix: getHeatmapMatrix,
      exportJSON: exportJSON,
      importJSON: importJSON,
      resetAll: resetAll
    };
  }

  app.Store = {
    DEFAULT_TYPES: DEFAULT_TYPES,
    createDefaultState: createDefaultState,
    sanitizeState: sanitizeState,
    createStore: createStore
  };
})(typeof window !== 'undefined' ? window : globalThis);
