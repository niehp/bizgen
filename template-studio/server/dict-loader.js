/**
 * 日英词典加载：spec/dict 下的 txt（也兼容 md 表格）。
 * txt 行格式：[日文<TAB>英文]，# 开头与空行忽略。
 * 英文值可以是 snake_case / camelCase / PascalCase，生成名称时统一转 PascalCase。
 * 字典文件可以有多个，**按文件名升序**读取，同一日文先出现的翻译优先，冲突只记 warning。
 */
import fs from 'node:fs';
import path from 'node:path';

const isMarkdownRow = (line) => line.trimStart().startsWith('|');

/** 解析一行：txt 用 TAB 分隔；md 表格取第 2/3 列；其余用 2 个以上空格兜底 */
function parseLine(line) {
  const raw = String(line).replace(/\r$/, '');
  if (!raw.trim() || raw.trimStart().startsWith('#')) return null;

  if (isMarkdownRow(raw)) {
    const cells = raw.split('|').map((c) => c.trim());
    // | 日本語 | 英語 | → ['', '日本語', '英語', '']
    if (cells.length < 4) return null;
    const ja = cells[1];
    const en = cells[2];
    if (!ja || !en) return null;
    if (/^[-:]+$/.test(ja) || ja === '日本語' || ja === '日文') return null;
    return [ja, en];
  }

  const tab = raw.indexOf('\t');
  if (tab >= 0) {
    const ja = raw.slice(0, tab).trim();
    const en = raw.slice(tab + 1).trim();
    return ja && en ? [ja, en] : null;
  }

  const m = raw.trim().match(/^(\S+)\s{2,}(.+)$/);
  return m ? [m[1].trim(), m[2].trim()] : null;
}

/** 候选目录：环境变量 > spec/dict > maskat-spec/dict > 仓库内 codegen-agent/spec/dict */
export function resolveDictDirs(baseDir) {
  const candidates = [
    process.env.MASKAT_DICT_DIR,
    path.join(baseDir, 'spec', 'dict'),
    path.join(baseDir, 'maskat-spec', 'dict'),
    path.join(baseDir, '..', 'codegen-agent', 'spec', 'dict'),
  ].filter(Boolean);
  const seen = new Set();
  return candidates.filter((dir) => {
    const resolved = path.resolve(dir);
    if (seen.has(resolved)) return false;
    seen.add(resolved);
    try {
      return fs.statSync(resolved).isDirectory();
    } catch {
      return false;
    }
  });
}

export function loadDictionary(baseDir) {
  const dirs = resolveDictDirs(baseDir);
  const entries = new Map();
  const files = [];
  const warnings = [];

  // 先把所有目录里的字典文件收集起来，按文件名（不看目录）升序，同名的按目录优先级
  const collected = [];
  dirs.forEach((dir, dirIndex) => {
    let names = [];
    try {
      names = fs.readdirSync(dir).filter((n) => /\.(txt|md)$/i.test(n));
    } catch (err) {
      warnings.push(`读取字典目录失败：${dir} (${err.message})`);
      return;
    }
    names.forEach((name) => collected.push({ dir, dirIndex, name, file: path.join(dir, name) }));
  });
  collected.sort((a, b) => a.name.localeCompare(b.name, 'ja') || a.dirIndex - b.dirIndex);

  for (const { dir, name, file } of collected) {
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    } catch (err) {
      warnings.push(`读取字典失败：${file} (${err.message})`);
      continue;
    }
    let count = 0;
    text.split(/\r?\n/).forEach((line, i) => {
      const pair = parseLine(line);
      if (!pair) return;
      const [ja, en] = pair;
      if (entries.has(ja)) {
        if (entries.get(ja) !== en) {
          warnings.push(`${name}:${i + 1} 「${ja}」重复，保留先出现的「${entries.get(ja)}」`);
        }
        return;
      }
      entries.set(ja, en);
      count += 1;
    });
    files.push({ dir, file, name, count });
  }

  return {
    entries: Object.fromEntries(entries),
    files,
    dirs,
    warnings,
  };
}
