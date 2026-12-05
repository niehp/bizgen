/**
 * 日文名 → 英文名（PascalCase）。
 * - 字典来自 spec/dict 的 txt：日文<TAB>英文
 * - 英文值可能是 camelCase / snake_case / PascalCase / UPPER_SNAKE，统一转成 PascalCase：
 *   customerCode → CustomerCode、customer_code → CustomerCode、CUSTOMER_CODE → CustomerCode
 * - 驼峰里的全大写缩写保持原样：customerID → CustomerID
 * - 日文复合词按最长词条做贪婪匹配，未命中的字符忽略；完全未命中返回空串
 */

const cap = (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** 全大写且很短（ID / URL / KBN / CD）视为缩写，保持原样 */
const isAcronym = (word) => /^[A-Z][A-Z0-9]{1,3}$/.test(word);

/** 把一段英文（可能含驼峰 / 下划线 / 连字符）拆成词数组 */
function splitWords(segment) {
  return segment
    // 小写/数字 → 大写：customerCode -> customer Code
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    // 大写串 → 大写+小写：IDCode -> ID Code
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
}

export function toPascal(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';

  // 单一全大写缩写（URL / ID）原样保留，避免被改写成 Url；长词（INVOICE）仍转 PascalCase
  if (isAcronym(text)) return text;

  const words = [];
  for (const segment of text.split(/[\s_.\-/]+/)) {
    if (!segment) continue;
    const parts = splitWords(segment);
    if (parts.length === 1 && isAcronym(parts[0])) {
      // 下划线切出来的全大写段（CUSTOMER_CODE 的 CODE）视为普通单词
      words.push(cap(parts[0]));
      continue;
    }
    for (const part of parts) {
      // 驼峰内保留缩写：customerID -> ID
      if (isAcronym(part) && parts.length > 1) words.push(part);
      else words.push(cap(part));
    }
  }
  return words.join('');
}

export function translateJaName(ja, entries) {
  const text = String(ja ?? '').trim();
  if (!text) return '';
  const dict = entries && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};

  // 完整名称优先，避免「得意先」被拆成更短词条
  if (dict[text]) return toPascal(dict[text]);

  const keys = Object.keys(dict).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!keys.length) return '';

  const tokens = [];
  let cursor = 0;
  let matched = false;
  while (cursor < text.length) {
    const char = text[cursor];
    if (/\s/.test(char)) { cursor += 1; continue; }
    const hit = keys.find((key) => text.startsWith(key, cursor));
    if (hit) {
      tokens.push(dict[hit]);
      cursor += hit.length;
      matched = true;
    } else {
      cursor += 1;
    }
  }
  return matched ? toPascal(tokens.join(' ')) : '';
}
