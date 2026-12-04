/**
 * Maskat widget 体系加载器。
 *
 * maskat-spec/bindingConfiguration_*.json 是 Maskat 官方的 bindingConfiguration 定义
 * （JS 对象字面量语法：标签名 → { type, extend, attributes, children }；
 *  后缀虽为 .json，内容仍可含未加引号的类引用，故不能用 JSON.parse）。
 * 本模块把它们解析成规范化的 schema，再由 schema 派生「控件分类 → widget 标签/属性」映射规则。
 *
 * 纯 Node.js，无第三方依赖；前后端共用（前端通过 /api/config 获取结果）。
 */
import fs from 'node:fs';
import path from 'node:path';

/**
 * 加载顺序即覆盖顺序（同名标签以最后加载者为准）。
 * 用户指定的 intramart / intramartx 是主 widget 定义，放在最后；
 * 示例 sampleLayout.xml 全部使用 intramart 前缀，故 intramart 再覆盖 intramartx。
 */
export const SPEC_BASENAMES = [
  'bindingConfiguration_maskat',
  'bindingConfiguration_event',
  'bindingConfiguration_intramartx',
  'bindingConfiguration_intramart',
];

/**
 * 扫描目录内全部 bindingConfiguration_*.json / *.txt（新增的命名空间文件也能自动加载）。
 * 已知文件按 SPEC_BASENAMES 顺序；其余（如 intramarta-all）排在已知文件之前，作为补充定义。
 */
export function resolveSpecFiles(specDir) {
  if (!fs.existsSync(specDir)) return [];
  const found = fs.readdirSync(specDir)
    .filter((f) => /^bindingConfiguration_.+\.(json|txt)$/i.test(f));
  const rank = (f) => {
    const base = f.replace(/\.(json|txt)$/i, '');
    const idx = SPEC_BASENAMES.indexOf(base);
    return idx >= 0 ? `${String(idx + 1).padStart(2, '0')}_${f}` : `00_${f}`;
  };
  return found.sort((a, b) => rank(a).localeCompare(rank(b)));
}

export const SPEC_FILES = SPEC_BASENAMES.map((base) => `${base}.json`);

/** 命名空间前缀：优先按已知 URI 映射，其次取文件名中的体系名（intramart / intramartx / maskat …） */
export function nsPrefixFor(file, uri = '') {
  const known = {
    'http://intra_mart.co.jp/maskat/1.0.0': 'intramart',
    'http://biz-integral.com/intramartx/2.0.0': 'intramartx',
  };
  if (known[uri]) return known[uri];
  const base = String(file || '').replace(/^bindingConfiguration_/i, '').replace(/\.(json|txt)$/i, '');
  if (/intramarta/i.test(base)) return 'intramart';
  const m = /^(intramartx|intramart|maskat|event)/i.exec(base);
  return m ? m[1].toLowerCase() : '';
}

/**
 * 命名空间约定写在 bindingConfiguration JSON 的顶层（由用户维护），支持以下写法：
 *   "#namespace": { prefix: "im", uri: "urn:..." }
 *   "xmlns": { im: "urn:..." }
 *   "namespace": "im"
 * 也兼容标签键本身带前缀（如 "im:textBox"），由 buildWidgetSchema 保留为 xmlTag。
 */
export function detectNamespaceConfig(merged = {}) {
  for (const key of ['#namespace', 'namespace', 'xmlns', '#xmlns', 'namespaces']) {
    const v = merged[key];
    if (!v) continue;
    if (typeof v === 'string') return { prefix: v, uri: '', source: key };
    if (Array.isArray(v)) {
      const first = v.find((x) => x && typeof x === 'object');
      if (first) return detectNamespaceConfig({ '#namespace': first });
    }
    if (typeof v === 'object') {
      if (v.prefix || v.p || v.name) {
        return {
          prefix: String(v.prefix || v.p || v.name),
          uri: String(v.uri || v.url || v.namespace || ''),
          source: key,
        };
      }
      const entries = Object.entries(v).filter(([k]) => !k.startsWith('#'));
      if (entries.length) {
        const [prefix, uri] = entries[0];
        return { prefix: String(prefix), uri: typeof uri === 'string' ? uri : '', source: key };
      }
    }
  }
  return { prefix: '', uri: '', source: '' };
}

const text = (v, fallback = '') => String(v ?? fallback).trim();

/** 类引用 / plugin 调用的惰性代理：读到哪里就把路径拼成字符串 */
function refProxy(base) {
  const fn = function () {};
  return new Proxy(fn, {
    get(_t, key) {
      const k = String(key);
      if (k === Symbol.toPrimitive.toString() || k === 'toString' || k === 'valueOf') {
        return () => base;
      }
      if (k === 'getProperty') return () => undefined; // 让 `plugin.getProperty(x) || "默认"` 取默认值
      if (k === Symbol.iterator.toString()) return undefined;
      return refProxy(base ? `${base}.${k}` : k);
    },
    apply() { return base; },
  });
}

/**
 * 把 JS 对象字面量求值成普通对象。
 * 配置里混有未加引号的类引用（maskat.xxx.Wrapper）与 plugin.getProperty(...) 调用，
 * 用 with + Proxy 把这些未知标识符解析成路径字符串（仅处理本地可信文件）。
 */
export function evaluateBindingSource(src) {
  let s = String(src || '');
  s = s.replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/(^|[^:])\/\/[^\n]*/g, '$1'); // 不误伤 http:// 这类字符串
  const t = s.trim();
  if (!t.startsWith('{')) s = `{\n${s}\n}`; // intramartx / maskat 是裸片段
  const scope = new Proxy({}, {
    has: () => true,
    get: (_t, key) => (key === Symbol.unscopables ? undefined : refProxy(String(key))),
  });
  // eslint-disable-next-line no-new-func
  const evaluate = new Function('scope', `with (scope) { return (${s}); }`);
  return evaluate(scope);
}

/** 读取并合并全部 bindingConfiguration；每个文件顶层的 namespaceURI 绑定到该文件定义的 widget */
export function loadBindingConfig(specDir) {
  const merged = {};
  const fileStats = [];
  const namespaces = [];
  for (const file of resolveSpecFiles(specDir)) {
    const p = path.join(specDir, file);
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, 'utf8');
    let obj;
    try {
      obj = evaluateBindingSource(raw);
    } catch (e) {
      throw new Error(`${file} 解析失败: ${e.message}`);
    }
    const uri = text(obj?.namespaceURI, '');
    const prefix = nsPrefixFor(file, uri);
    if (uri && prefix && !namespaces.some((n) => n.prefix === prefix)) {
      namespaces.push({ prefix, uri, source: file });
    }
    let n = 0;
    for (const [tag, def] of Object.entries(obj || {})) {
      if (!def || typeof def !== 'object') continue;
      // 同名标签以后加载的定义为准，命名空间随最终定义文件走
      merged[tag] = {
        ...(merged[tag] || {}), ...def,
        _source: file, _nsPrefix: prefix, _nsUri: uri,
      };
      n += 1;
    }
    fileStats.push({ file, bytes: Buffer.byteLength(raw), definitions: n, nsPrefix: prefix, namespaceURI: uri });
  }
  if (!fileStats.length) throw new Error(`maskat-spec 中未找到 bindingConfiguration_*.json / *.txt（${specDir}）`);
  return { merged, fileStats, namespaces };
}

const ATTR_TYPE_MAP = {
  string: 'string', length: 'length', number: 'number', boolean: 'boolean',
  enum: 'enum', function: 'function', object: 'object', array: 'array', any: 'any',
};

/** 事件属性：type=function，或属性名以 on 开头 */
export function isEventAttribute(name, def = {}) {
  return def?.type === 'function' || /^on[A-Z_]/.test(name) || /^(?:click|change|blur|focus|keydown|keyup)$/i.test(name);
}

/**
 * 规范化成 widget schema：
 * { tag, className, extend, attributes: {name:{type,required,defaultValue,values,property,event}},
 *   eventAttributes: [...], children: [...], positionable, source }
 */
export function buildWidgetSchema(merged) {
  const widgets = {};
  for (const [rawTag, def] of Object.entries(merged)) {
    if (rawTag === '#document' || rawTag.startsWith('#')) continue;
    // spec 里可能直接写 "im:textBox"；内部统一用裸标签名，原始名保留在 xmlTag
    const tag = rawTag.includes(':') ? rawTag.slice(rawTag.indexOf(':') + 1) : rawTag;
    const attrs = {};
    const eventAttributes = [];
    for (const [name, a] of Object.entries(def.attributes || {})) {
      if (!a || typeof a !== 'object') continue;
      const type = ATTR_TYPE_MAP[text(a.type, 'string').toLowerCase()] || 'string';
      const rec = {
        name,
        type,
        required: Boolean(a.required),
        property: text(a.property),
        values: Array.isArray(a.values) ? a.values.map(String) : undefined,
        defaultValue: a.defaultValue === undefined || typeof a.defaultValue === 'object'
          ? undefined : a.defaultValue,
      };
      if (type === 'function' && rec.defaultValue !== undefined) rec.defaultValue = String(rec.defaultValue);
      attrs[name] = rec;
      if (isEventAttribute(name, a)) eventAttributes.push(name);
    }
    // descriptor 型的 function 定义（如 onChange: { type: "function", property: "..." }）已包含在上面
    const attrNames = Object.keys(attrs);
    widgets[tag] = {
      tag,
      xmlTag: rawTag,
      className: text(def.type),
      extend: text(def.extend),
      attributes: attrs,
      attributeNames: attrNames,
      eventAttributes,
      children: Object.keys(def.children || {}),
      repeatChildren: Object.entries(def.children || {})
        .filter(([, c]) => c && c.repeat).map(([k]) => k),
      // 可定位 widget：拥有 top / left（Maskat 用绝对定位）
      positionable: Boolean(attrs.top && attrs.left),
      hasSize: Boolean(attrs.width || attrs.height),
      requiredAttributes: attrNames.filter((n) => attrs[n].required),
      source: text(def._source),
      nsPrefix: text(def._nsPrefix),
      nsUri: text(def._nsUri),
    };
  }
  return widgets;
}

/** 顶层容器 / 事件定义（layoutDef / layout / eventDef / event 等；spec 中不存在 frame） */
export function buildContainerSchema(widgets) {
  const pick = (tag) => widgets[tag] || null;
  return {
    document: pick('#document'),
    layoutDef: pick('layoutDef'),
    layout: pick('layout'),
    eventDef: pick('eventDef'),
    event: pick('event'),
  };
}

/** spec 未写命名空间时，从 sampleLayout.xml 的 <layoutDef xmlns:xx> 读取（书写惯例以示例为准） */
export function detectSampleNamespace(specDir) {
  const file = path.join(specDir, 'sampleLayout.xml');
  if (!fs.existsSync(file)) return { prefix: '', uri: '', source: '' };
  const head = fs.readFileSync(file, 'utf8').slice(0, 8000);
  const m = /<layoutDef\b[^>]*\bxmlns:([A-Za-z_][\w.-]*)\s*=\s*["']([^"']+)["']/.exec(head);
  return m ? { prefix: m[1], uri: m[2], source: 'sampleLayout.xml' } : { prefix: '', uri: '', source: '' };
}

export function loadSpec(specDir) {
  const { merged, fileStats, namespaces } = loadBindingConfig(specDir);
  const widgets = buildWidgetSchema(merged);
  const containers = buildContainerSchema(widgets);
  const configured = detectNamespaceConfig(merged);
  const sample = detectSampleNamespace(specDir);
  const namespace = configured.prefix ? configured : (namespaces[0] || sample);
  return {
    specDir,
    fileStats,
    widgets,
    containers,
    namespace,
    namespaces: namespaces.length ? namespaces : (namespace.prefix ? [namespace] : []),
    tagCount: Object.keys(widgets).length,
    positionableTags: Object.values(widgets).filter((w) => w.positionable).map((w) => w.tag),
  };
}
