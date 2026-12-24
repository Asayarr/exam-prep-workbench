#!/usr/bin/env node
/**
 * Exam Prep Workbench — 纯离线 HTML 复习工作台通用静态与沙盒审计脚本
 * 用法：node scripts/verify_workbench.mjs <workbenchDir> [--no-emoji]
 *
 * 检查项：
 *   1. index.html 存在且无 <script type="module">（防 file:// CORS 白屏）
 *   2. 无外部 http(s):// CDN <script> / <link> 依赖（保证纯离线秒开）
 *   3. 所有本地相对引用的 script/css/img 文件在磁盘上真实存在
 *   4. 所有本地 JS 文件无非法 fetch() 读取本地文件、且通过 Node vm 语法编译
 *   5. 按 index.html 顺序在沙盒中执行数据与引擎脚本，自动扫描题库数组：
 *      - ID 唯一性
 *      - 单选题选项非空且 answerIndex 不越界
 *      - 勘误题（errataLevel 非空）必须带 errata 说明
 *   6. 可选 --no-emoji 扫描 HTML/CSS/JS 中是否混入 Emoji
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const EMOJI_RE = /\p{Extended_Pictographic}|\p{Emoji_Presentation}/u;

function collectLocalRefs(html) {
  const scripts = [];
  const links = [];
  const imgs = [];
  const cdnRefs = [];
  let hasModuleScript = false;

  const scriptTagRe = /<script\b([^>]*)>/gi;
  let m;
  while ((m = scriptTagRe.exec(html)) !== null) {
    const attrs = m[1];
    if (/\btype\s*=\s*["']?module["']?/i.test(attrs)) hasModuleScript = true;
    const srcM = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (srcM) {
      const src = srcM[1].trim();
      if (/^https?:\/\//i.test(src) || /^\/\//.test(src)) cdnRefs.push(`script:${src}`);
      else if (!/^data:/i.test(src)) scripts.push(src);
    }
  }

  const linkTagRe = /<link\b([^>]*)>/gi;
  while ((m = linkTagRe.exec(html)) !== null) {
    const attrs = m[1];
    const hrefM = attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (hrefM) {
      const href = hrefM[1].trim();
      if (/^https?:\/\//i.test(href) || /^\/\//.test(href)) cdnRefs.push(`link:${href}`);
      else if (!/^data:/i.test(href)) links.push(href);
    }
  }

  const imgTagRe = /<img\b([^>]*)>/gi;
  while ((m = imgTagRe.exec(html)) !== null) {
    const srcM = m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (srcM) {
      const src = srcM[1].trim();
      if (/^https?:\/\//i.test(src) || /^\/\//.test(src)) cdnRefs.push(`img:${src}`);
      else if (!/^data:/i.test(src)) imgs.push(src);
    }
  }

  return { scripts, links, imgs, cdnRefs, hasModuleScript };
}

function findQuestionArrays(rootObj, depth = 0, seen = new Set(), found = []) {
  if (!rootObj || typeof rootObj !== 'object' || depth > 5 || seen.has(rootObj)) return found;
  seen.add(rootObj);
  if (Array.isArray(rootObj)) {
    if (
      rootObj.length > 0 &&
      rootObj[0] &&
      typeof rootObj[0] === 'object' &&
      typeof rootObj[0].id === 'string' &&
      (typeof rootObj[0].stem === 'string' || typeof rootObj[0].question === 'string' || typeof rootObj[0].prompt === 'string')
    ) {
      found.push(rootObj);
      return found;
    }
    for (const item of rootObj) {
      if (item && typeof item === 'object') findQuestionArrays(item, depth + 1, seen, found);
    }
    return found;
  }
  for (const key of Object.keys(rootObj)) {
    try {
      findQuestionArrays(rootObj[key], depth + 1, seen, found);
    } catch {
      /* ignore inaccessible host getters */
    }
  }
  return found;
}

export function verifyWorkbench(targetDir, options = {}) {
  const errors = [];
  const warnings = [];
  const stats = { scripts: 0, links: 0, questionBanks: 0, questions: 0 };

  const absDir = path.resolve(targetDir);
  const indexPath = path.join(absDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return { ok: false, errors: [`Missing index.html in ${absDir}`], warnings, stats };
  }

  const html = fs.readFileSync(indexPath, 'utf8');
  const refs = collectLocalRefs(html);
  stats.scripts = refs.scripts.length;
  stats.links = refs.links.length;

  if (refs.hasModuleScript) {
    errors.push('index.html uses <script type="module">, which fails under file:// CORS');
  }
  if (refs.cdnRefs.length > 0) {
    errors.push(`External CDN dependency found (breaks offline mode): ${refs.cdnRefs.join(', ')}`);
  }

  const allCheckedFiles = ['index.html'];
  for (const rel of [...refs.links, ...refs.scripts, ...refs.imgs]) {
    const cleanRel = rel.split('?')[0].split('#')[0];
    const full = path.join(absDir, cleanRel);
    if (!fs.existsSync(full)) {
      errors.push(`Missing referenced asset: ${cleanRel}`);
    } else if (/\.(css|js|html)$/i.test(cleanRel)) {
      allCheckedFiles.push(cleanRel);
    }
  }

  // Sandbox execution & syntax/fetch scan
  const storage = new Map();
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Set,
    Map,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
      clear: () => storage.clear()
    },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    fetch: () => Promise.resolve({})
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  for (const rel of refs.scripts) {
    const cleanRel = rel.split('?')[0].split('#')[0];
    const full = path.join(absDir, cleanRel);
    if (!fs.existsSync(full)) continue;
    const code = fs.readFileSync(full, 'utf8');

    // Skip vendor files from fetch/emoji checks
    const isVendor = /^vendor[/\\]/i.test(cleanRel);
    if (!isVendor && /\bfetch\s*\(/.test(code)) {
      errors.push(`Local script "${cleanRel}" calls fetch(), which fails under file:// CORS`);
    }

    try {
      new vm.Script(code, { filename: cleanRel });
    } catch (e) {
      errors.push(`JS syntax error in ${cleanRel}: ${e.message}`);
      continue;
    }

    // Execute data & pure engine scripts (skip DOM-bootstrapping scripts when document is undefined)
    if (!isVendor) {
      try {
        vm.runInContext(code, sandbox, { filename: cleanRel });
      } catch (e) {
        // Only flag if not a pure DOM-missing guard issue
        if (!/document is not defined/i.test(e.message)) {
          warnings.push(`Runtime note while sandboxing ${cleanRel}: ${e.message}`);
        }
      }
    }
  }

  // Validate discovered question banks in sandbox namespaces
  const candidateRoots = Object.keys(sandbox).filter((k) => /APP|DATA|BANK/i.test(k));
  const banks = [];
  for (const k of candidateRoots) {
    findQuestionArrays(sandbox[k], 0, new Set(), banks);
  }
  stats.questionBanks = banks.length;

  const seenIds = new Set();
  for (const bank of banks) {
    for (const q of bank) {
      stats.questions += 1;
      if (seenIds.has(q.id)) errors.push(`Duplicate question ID: ${q.id}`);
      seenIds.add(q.id);
      const stemText = q.stem ?? q.question ?? q.prompt ?? '';
      if (!stemText || String(stemText).trim().length < 2) errors.push(`Empty stem on question ${q.id}`);
      if (q.type === 'mc') {
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push(`MC question ${q.id} must have >=2 options`);
        } else if (typeof q.answerIndex !== 'number' || q.answerIndex < 0 || q.answerIndex >= q.options.length) {
          errors.push(`MC question ${q.id} has out-of-range answerIndex: ${q.answerIndex}`);
        }
      }
      if (q.errataLevel && !q.errata && !q.errataNote) {
        errors.push(`Question ${q.id} sets errataLevel="${q.errataLevel}" without errata explanation`);
      }
      if (Array.isArray(q.images)) {
        for (const imgRel of q.images) {
          if (!fs.existsSync(path.join(absDir, imgRel))) {
            errors.push(`Question ${q.id} references missing image: ${imgRel}`);
          }
        }
      }
    }
  }

  if (options.noEmoji) {
    for (const rel of allCheckedFiles) {
      if (/^vendor[/\\]/i.test(rel)) continue;
      const full = path.join(absDir, rel);
      const txt = fs.readFileSync(full, 'utf8');
      if (EMOJI_RE.test(txt)) {
        errors.push(`Emoji detected in ${rel} (--no-emoji enabled)`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings, stats };
}

// CLI entrypoint
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirectRun) {
  const args = process.argv.slice(2);
  const noEmoji = args.includes('--no-emoji');
  const dirArg = args.find((a) => !a.startsWith('--'));
  if (!dirArg) {
    console.error('Usage: node scripts/verify_workbench.mjs <workbenchDir> [--no-emoji]');
    process.exit(2);
  }
  const res = verifyWorkbench(dirArg, { noEmoji });
  console.log(`[verify_workbench] Dir: ${path.resolve(dirArg)}`);
  console.log(`[verify_workbench] Assets: ${res.stats.links} stylesheets, ${res.stats.scripts} scripts | Question banks: ${res.stats.questionBanks} (${res.stats.questions} questions)`);
  if (res.warnings.length) {
    console.log('Warnings:');
    res.warnings.forEach((w) => console.log(`  - ${w}`));
  }
  if (!res.ok) {
    console.error('FAILED with errors:');
    res.errors.forEach((e) => console.error(`  [ERROR] ${e}`));
    process.exit(1);
  }
  console.log('ALL CHECKS PASSED.');
}
