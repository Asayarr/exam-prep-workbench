/*
 * Exam Prep Workbench — 离线数学公式渲染封装与宽松判题器
 * 优先调用本地 vendor/katex/；若极端环境加载异常，自动降级为可读 Unicode/HTML，绝不白屏。
 * 零 CORS file:// 挂载到 window.EXAM_APP.Math
 */
(function (global) {
  'use strict';

  var app = (global.EXAM_APP = global.EXAM_APP || {});

  var FULLWIDTH_MAP = {
    '０': '0', '１': '1', '２': '2', '３': '3', '４': '4',
    '５': '5', '６': '6', '７': '7', '８': '8', '９': '9',
    '（': '(', '）': ')', '［': '[', '］': ']', '，': ',',
    '．': '.', '。': '.', '／': '/', '＋': '+', '－': '-',
    '＝': '=', '×': '*', '·': '*', '÷': '/', '；': ';',
    '：': ':', '≤': '<=', '≥': '>=', '≠': '!='
  };

  function toHalfWidth(str) {
    return String(str).replace(/[０-９（）［］，．。／＋－＝×·÷；：≤≥≠]/g, function (ch) {
      return FULLWIDTH_MAP[ch] || ch;
    });
  }

  function normalizeMathText(str) {
    if (str == null) return '';
    var s = toHalfWidth(String(str)).trim();
    s = s.replace(/^\$+|\$+$/g, '');
    s = s
      .replace(/\\sigma|\bsigma\b/gi, 'σ')
      .replace(/\\mu|\bmu\b/gi, 'μ')
      .replace(/\\lambda|\blambda\b/gi, 'λ')
      .replace(/\\alpha|\balpha\b/gi, 'α')
      .replace(/\\beta|\bbeta\b/gi, 'β')
      .replace(/\\rho|\brho\b/gi, 'ρ')
      .replace(/\\chi|\bchi\b/gi, 'χ')
      .replace(/\\theta|\btheta\b/gi, 'θ')
      .replace(/\\pi|\bpi\b/gi, 'π')
      .replace(/\\bar\{x\}|xbar/gi, 'x̄')
      .replace(/\\bar\{y\}|ybar/gi, 'ȳ')
      .replace(/\\infty/gi, '∞')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁻¹/g, '^-1');
    return s.replace(/\s+/g, '').toLowerCase();
  }

  function parseNumericValue(normStr) {
    if (!normStr) return null;
    if (/^[+-]?\d+(\.\d+)?$/.test(normStr)) {
      return parseFloat(normStr);
    }
    var frac = normStr.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
    if (frac) {
      var den = parseFloat(frac[2]);
      if (den !== 0) return parseFloat(frac[1]) / den;
    }
    if (/^[+-]?\d+(\.\d+)?%$/.test(normStr)) {
      return parseFloat(normStr.slice(0, -1)) / 100;
    }
    return null;
  }

  function checkMathFill(userInput, acceptedList, tolerance) {
    var eps = typeof tolerance === 'number' ? tolerance : 1e-4;
    var normUser = normalizeMathText(userInput);
    if (!normUser || !Array.isArray(acceptedList) || acceptedList.length === 0) {
      return { correct: false, normalizedUser: normUser };
    }
    var userNum = parseNumericValue(normUser);
    for (var i = 0; i < acceptedList.length; i++) {
      var normAcc = normalizeMathText(acceptedList[i]);
      if (!normAcc) continue;
      if (normUser === normAcc) return { correct: true, normalizedUser: normUser };
      if (userNum !== null) {
        var accNum = parseNumericValue(normAcc);
        if (accNum !== null && Math.abs(userNum - accNum) <= eps) {
          return { correct: true, normalizedUser: normUser };
        }
      }
    }
    return { correct: false, normalizedUser: normUser };
  }

  function fallbackFormatLatex(text) {
    if (!text) return '';
    return String(text)
      .replace(/\$\$([\s\S]+?)\$\$/g, '<div class="math-fallback-block">$1</div>')
      .replace(/\$([^$\n]+?)\$/g, '<span class="math-fallback-inline">$1</span>')
      .replace(/\\sigma/g, 'σ')
      .replace(/\\mu/g, 'μ')
      .replace(/\\lambda/g, 'λ')
      .replace(/\\alpha/g, 'α')
      .replace(/\\beta/g, 'β')
      .replace(/\\rho/g, 'ρ')
      .replace(/\\chi/g, 'χ')
      .replace(/\\varepsilon/g, 'ε')
      .replace(/\\theta/g, 'θ')
      .replace(/\\pi/g, 'π')
      .replace(/\\hat\{([^}]+)\}/g, '$1̂')
      .replace(/\\bar\{([^}]+)\}/g, '$1̄')
      .replace(/\\cup/g, '∪')
      .replace(/\\cap/g, '∩')
      .replace(/\\le/g, '≤')
      .replace(/\\ge/g, '≥')
      .replace(/\\neq/g, '≠')
      .replace(/\\approx/g, '≈')
      .replace(/\\times/g, '×')
      .replace(/\\cdot/g, '·')
      .replace(/\\pm/g, '±')
      .replace(/\\infty/g, '∞')
      .replace(/\\to/g, '→')
      .replace(/\\sum/g, 'Σ')
      .replace(/\\prod/g, 'Π')
      .replace(/\\int/g, '∫')
      .replace(/\\sqrt\{([^}]+)\}/g, '√($1)');
  }

  function renderElement(el) {
    if (!el) return;
    if (typeof global.renderMathInElement === 'function') {
      try {
        global.renderMathInElement(el, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false,
          strict: 'ignore'
        });
        return;
      } catch (e) {
        /* 降级到本地 Unicode 格式化 */
      }
    }
    if (typeof el.innerHTML === 'string') {
      el.innerHTML = fallbackFormatLatex(el.innerHTML);
    }
  }

  function formatRichHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
  }

  app.Math = {
    normalizeMathText: normalizeMathText,
    parseNumericValue: parseNumericValue,
    checkMathFill: checkMathFill,
    fallbackFormatLatex: fallbackFormatLatex,
    formatRichHtml: formatRichHtml,
    renderElement: renderElement
  };
})(typeof window !== 'undefined' ? window : globalThis);
