/**
 * Maskat Widget 编辑器的纯模型层（前后端共用，无第三方依赖）。
 *
 * 唯一真源是 /maskat-spec/bindingConfiguration_*.json 解析出的 spec；
 * 布局书写惯例参照 /maskat-spec/sampleLayout.xml：
 *   <layoutDef xmlns:intramart="..."><layout name="...">
 *     <intramart:contentPane name="cntPn..." top="4" left="4" width="..." height="...">
 *       <intramart:textBox name="txtBx..." ... />
 *     </intramart:contentPane>
 *   </layout></layoutDef>
 * - 坐标是相对父容器的整数，不带 px
 * - widget 可嵌套：是否允许由 spec.widgets[父].children 决定
 * - attrs 只保存用户显式修改过的属性；与 spec 默认值相同的不写入 XML
 */
import { WIDGET_TYPES, CONTROL_BY_ID } from './layout.js';

const GEOMETRY = ['top', 'left', 'width', 'height'];
const TAG_BY_WIDGET = {
  text: 'textBox', number: 'numberTextBox', date: 'dateTextBox', password: 'textBox',
  textarea: 'textarea', select: 'filteringSelect', radio: 'radioButton', checkbox: 'checkBox',
  list: 'selectBox', label: 'label', button: 'button', header: 'headerLabel',
  title: 'label', grid: 'grid', static: 'readTextBox',
};
const WIDGET_BY_TAG = Object.fromEntries(
  Object.entries(TAG_BY_WIDGET).filter(([w, t], i, all) => all.findIndex(([, v]) => v === t) === i)
    .map(([w, t]) => [t, w]),
);
const WIDGET_DEF_BY_ID = Object.fromEntries(WIDGET_TYPES.map((w) => [w.id, w]));
const TYPE_LABELS = Object.fromEntries(WIDGET_TYPES.map((w) => [w.id, w.label]));

const SIZE_BY_WIDGET = {
  label: [130, 22], header: [120, 24], title: [220, 28], button: [100, 30],
  checkbox: [110, 24], radio: [110, 24], grid: [360, 180], textarea: [220, 64],
  static: [160, 24], select: [160, 26], list: [160, 90],
};

/** 分类 → name 前缀（用户示例 textbox:txtbx；示例 layout.xml 中的容器前缀也一并收录） */
export const DEFAULT_NAME_PREFIXES = {
  text: 'txtbx', number: 'nmb', date: 'dt', textarea: 'txa', password: 'pwd',
  select: 'flrSlct', radio: 'rdoBtn', checkbox: 'chk', list: 'lst',
  label: 'lbl', button: 'btn', header: 'hdr', title: 'ttl', grid: 'grd',
  static: 'stc', other: 'wdg',
  textBox: 'txtbx', numberTextBox: 'nmbTxtBx', dateTextBox: 'dtTxtBx',
  filteringSelect: 'flrSlct', radioButton: 'rdoBtn', checkBox: 'chk',
  readTextBox: 'stc', textarea: 'txa', button: 'btn', hiddenButton: 'hidBtn',
  iconButton: 'icnBtn', label: 'lbl', headerLabel: 'hdr', contentPane: 'cntPn',
  tabContainer: 'tabCtnr', toolbar: 'toolBar', titleBar: 'ttlBar', grid: 'grd',
  itemFileWriteStore: 'itmFlWrtStr',
  panelRepeatContainer: 'xprc', header: 'xh', rowPanel: 'rp', headerLabel: 'xhl',
};

const str = (v, fallback = '') => {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'object') return '';
  return String(v);
};
const toInt = (v, fallback = 0) => {
  const s = String(v ?? '').replace(/px$/i, '').trim();
  if (!s) return fallback;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : fallback;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const xmlEscape = (v) => str(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const decodeXml = (v) => str(v)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const bareTag = (tag) => (str(tag).includes(':') ? str(tag).slice(str(tag).indexOf(':') + 1) : str(tag));

let uidSeq = 0;
export const newUid = () => `w_${Date.now().toString(36)}_${(uidSeq++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

const safeLayoutName = (v) => {
  const s = str(v, 'pageLayout').replace(/[^A-Za-z0-9_\-.]/g, '_').replace(/^[^A-Za-z]+/, '');
  return (s || 'pageLayout').slice(0, 80);
};

/** 命名空间 + name 前缀规则；spec 里写了配置时作为默认值，界面可覆盖 */
export function defaultNaming(spec) {
  const ns = spec?.namespace || {};
  return {
    prefix: str(ns.prefix),
    uri: str(ns.uri),
    namespaces: (Array.isArray(spec?.namespaces) ? spec.namespaces : [])
      .filter((n) => n && n.prefix && n.uri)
      .map((n) => ({ prefix: str(n.prefix), uri: str(n.uri), source: str(n.source) })),
    namePrefixes: { ...DEFAULT_NAME_PREFIXES },
  };
}

function parsePrefixMap(value, fallback) {
  const out = { ...fallback };
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) {
      if (/^[A-Za-z][A-Za-z0-9_]*$/.test(k) && str(v).trim()) out[k] = str(v).trim().slice(0, 24);
    }
    return out;
  }
  for (const part of str(value).split(/[\n,;]+/)) {
    const m = /^\s*([A-Za-z][A-Za-z0-9_]*)\s*[:=]\s*([A-Za-z][A-Za-z0-9_]*)\s*$/.exec(part);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

export function normalizeNaming(raw, spec) {
  const base = defaultNaming(spec);
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    prefix: str(r.prefix ?? base.prefix).replace(/[^A-Za-z0-9_]/g, '').slice(0, 24),
    uri: str(r.uri ?? base.uri).slice(0, 300),
    namespaces: (() => {
      const list = [...(Array.isArray(r.namespaces) ? r.namespaces : []), ...base.namespaces];
      const seen = new Set();
      return list.filter((n) => n && n.prefix && n.uri && !seen.has(n.prefix) && seen.add(n.prefix))
        .map((n) => ({ prefix: str(n.prefix), uri: str(n.uri), source: str(n.source) }));
    })(),
    namePrefixes: parsePrefixMap(r.namePrefixes, base.namePrefixes),
  };
}

/** 按标签名或分类取 name 前缀；未配置时回退 wdg */
export function namePrefixFor(widget, naming, tag) {
  return naming?.namePrefixes?.[tag]
    || naming?.namePrefixes?.[widget]
    || naming?.namePrefixes?.other
    || 'wdg';
}

/** spec 里某个标签是否可作为画布上的独立 widget */
export function isPlaceable(spec, tag) {
  const def = spec?.widgets?.[tag];
  return Boolean(def && def.positionable && tag !== 'layout' && tag !== 'layoutDef');
}

/**
 * 父容器是否允许放入子 widget。
 * 直接读 spec.children；'*' 表示任意；tabContainer → tabInnerContainer → '*' 这类别名递归一跳。
 */
export function canNest(spec, parentTag, childTag) {
  if (!parentTag || !childTag || !spec?.widgets?.[parentTag] || !spec?.widgets?.[childTag]) return false;
  const walk = (tag, depth) => {
    if (depth > 4) return false;
    const children = spec.widgets[tag]?.children || [];
    if (children.includes('*') || children.includes(childTag)) return true;
    for (const c of children) {
      if (c === childTag) return true;
      if (spec.widgets[c] && !isPlaceable(spec, c) && walk(c, depth + 1)) return true;
    }
    return false;
  };
  return walk(parentTag, 0);
}

/** 供左侧控件面板使用：可定位标签 + 中文控件分类 */
export function paletteGroups(spec) {
  const groups = [
    { id: 'input', label: '输入框', items: [] },
    { id: 'choice', label: '选择项', items: [] },
    { id: 'other', label: '其它控件', items: [] },
    { id: 'more', label: '更多 Maskat 标签', items: [] },
  ];
  const byId = Object.fromEntries(groups.map((g) => [g.id, g]));
  const tags = Object.values(spec?.widgets || {})
    .filter((w) => isPlaceable(spec, w.tag))
    .sort((a, b) => a.tag.localeCompare(b.tag));
  for (const def of tags) {
    const widget = WIDGET_BY_TAG[def.tag];
    const control = widget
      ? (CONTROL_BY_ID[WIDGET_DEF_BY_ID[widget]?.control] ? WIDGET_DEF_BY_ID[widget].control : 'other')
      : 'more';
    byId[control].items.push({
      tag: def.tag,
      widget: widget || 'other',
      label: widget ? TYPE_LABELS[widget] : def.tag,
      control,
      className: def.className,
      required: def.requiredAttributes.filter((a) => !GEOMETRY.includes(a)),
      source: def.source,
      container: (def.children || []).length > 0,
    });
  }
  return groups.filter((g) => g.items.length);
}

/** spec 的必填/默认值兜底：仅用于属性面板显示与校验，不写入 XML */
function baselineAttrs(def, id, label) {
  const attrs = {};
  for (const name of def?.attributeNames || []) {
    if (GEOMETRY.includes(name) || name === 'name' || (def?.eventAttributes || []).includes(name)) continue;
    const a = def.attributes[name] || {};
    if (name === 'field') attrs[name] = id;
    else if (name === 'maxlength') attrs[name] = '100';
    else if (name === 'group') attrs[name] = `${id}Group`;
    else if (name === 'text' || name === 'label') attrs[name] = label || id;
    else if (name === 'name') attrs[name] = id;
    else if (name === 'value') attrs[name] = '';
    else if (a.defaultValue !== undefined && a.defaultValue !== null) attrs[name] = str(a.defaultValue);
  }
  return attrs;
}

/** 只保留与 spec 默认值不同的属性（用户没改过的不输出） */
function pruneAttrs(src, def, id, label) {
  const base = baselineAttrs(def, id, label);
  const out = {};
  for (const [k, v] of Object.entries(src && typeof src === 'object' ? src : {})) {
    if (!(def?.attributeNames || []).includes(k)) continue;
    if (GEOMETRY.includes(k) || k === 'name' || (def?.eventAttributes || []).includes(k)) continue;
    const s = str(v);
    const a = def?.attributes?.[k] || {};
    const hasSpecDefault = a.defaultValue !== undefined && a.defaultValue !== null;
    // 只有“spec 定义了默认值且当前值等于它”才算未改变；必填但无默认值的属性必须保留
    if (hasSpecDefault && s === str(a.defaultValue)) continue;
    if (hasSpecDefault && s === base[k]) continue;
    out[k] = s;
  }
  return out;
}

/** 属性面板用：显式值 + 继承默认值 */
export function effectiveAttrs(widget, spec) {
  const def = spec?.widgets?.[widget?.tag];
  return { ...baselineAttrs(def, widget?.id, widget?.label), ...(widget?.attrs || {}) };
}

function normalizeExtras(raw, depth = 0) {
  if (!Array.isArray(raw) || depth > 6) return [];
  return raw.slice(0, 60).filter((n) => n && typeof n === 'object').map((n) => ({
    tag: bareTag(n.tag || n).slice(0, 80),
    nsPrefix: str(n.nsPrefix || tagPrefix(n.tag)),
    attrs: Object.fromEntries(Object.entries(n.attrs || {})
      .filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object')
      .map(([k, v]) => [k, str(v)])),
    children: normalizeExtras(n.children, depth + 1),
  })).filter((n) => n.tag);
}

const tagPrefix = (tag) => (str(tag).includes(':') ? str(tag).slice(0, str(tag).indexOf(':')) : '');

/** 从 spec 新建一个 widget；tag 不存在时回退到第一个可定位标签 */
export function createWidget(tag, spec, options = {}) {
  const fallback = spec?.positionableTags?.find((t) => isPlaceable(spec, t)) || 'textBox';
  const realTag = isPlaceable(spec, tag) ? tag : fallback;
  const def = spec.widgets[realTag];
  const widget = WIDGET_BY_TAG[realTag] || 'other';
  const [dw, dh] = SIZE_BY_WIDGET[widget] || [160, 26];
  const used = options.used || [];
  const naming = normalizeNaming(options.naming, spec);
  const base = `${namePrefixFor(widget, naming, realTag)}${String(options.seq || 1).padStart(3, '0')}`;
  let id = str(options.id, base).replace(/[^A-Za-z0-9_\-.]/g, '_') || base;
  let n = 2;
  while (used.includes(id)) id = `${base}${n++}`;
  const label = str(options.label, id);
  return {
    uid: newUid(),
    id,
    tag: realTag,
    nsPrefix: str(def?.nsPrefix || naming.prefix),
    widget,
    label,
    left: toInt(options.left, 20),
    top: toInt(options.top, 20),
    width: toInt(options.width, dw),
    height: toInt(options.height, dh),
    sizeSet: { width: options.sizeSet?.width !== false, height: options.sizeSet?.height !== false },
    attrs: pruneAttrs(options.attrs || {}, def, id, label),
    events: {},
    options: (def?.children || []).includes('itemFileWriteStore') ? [] : [],
    extras: [],
    parentUid: str(options.parentUid),
    enabled: true,
  };
}

/** 归一化外部传入的 widget：过滤非法标签 / 属性 / 事件，并剔除未变化的属性 */
export function normalizeWidget(raw, spec, options = {}) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const fallback = spec?.positionableTags?.find((t) => isPlaceable(spec, t)) || 'textBox';
  const tag = isPlaceable(spec, r.tag) ? r.tag
    : (isPlaceable(spec, TAG_BY_WIDGET[r.widget]) ? TAG_BY_WIDGET[r.widget] : fallback);
  const def = spec.widgets[tag];
  const naming = normalizeNaming(options.naming, spec);
  const fallbackPrefix = namePrefixFor(WIDGET_BY_TAG[tag] || 'other', naming, tag);
  const id = str(r.id || r.attrs?.name, `${fallbackPrefix}001`).slice(0, 120);
  const label = str(r.label || r.attrs?.text || r.attrs?.label, id);
  const events = {};
  for (const [k, v] of Object.entries(r.events && typeof r.events === 'object' ? r.events : {})) {
    if ((def?.eventAttributes || []).includes(k) && str(v).trim()) events[k] = str(v).slice(0, 200);
  }
  return {
    uid: str(r.uid, newUid()),
    id,
    tag,
    nsPrefix: str(r.nsPrefix || def?.nsPrefix || naming.prefix),
    widget: WIDGET_BY_TAG[tag] || str(r.widget, 'other'),
    label,
    left: clamp(toInt(r.left, 0), -100000, 100000),
    top: clamp(toInt(r.top, 0), -100000, 100000),
    width: clamp(toInt(r.width, 160), 1, 100000),
    height: clamp(toInt(r.height, 26), 1, 100000),
    sizeSet: {
      width: r.sizeSet?.width ?? (r.width !== undefined && r.width !== null && str(r.width) !== ''),
      height: r.sizeSet?.height ?? (r.height !== undefined && r.height !== null && str(r.height) !== ''),
    },
    attrs: pruneAttrs(r.attrs, def, id, label),
    events,
    options: (Array.isArray(r.options) ? r.options : []).map((o) => str(o)).filter(Boolean).slice(0, 30),
    extras: normalizeExtras(r.extras),
    parentUid: str(r.parentUid),
    enabled: r.enabled !== false,
    _source: options.fromXml ? 'xml' : r._source,
  };
}

/** 父链累加得到画布绝对坐标（编辑时保存的 left/top 是相对父容器的） */
export function widgetAbs(program, uid) {
  const byUid = new Map((program?.widgets || []).map((w) => [w.uid, w]));
  let w = byUid.get(uid);
  let left = 0;
  let top = 0;
  const chain = [];
  const seen = new Set();
  while (w && !seen.has(w.uid) && chain.length < 40) {
    seen.add(w.uid);
    left += w.left || 0;
    top += w.top || 0;
    chain.push(w.uid);
    w = w.parentUid ? byUid.get(w.parentUid) : null;
  }
  return { left, top, depth: Math.max(0, chain.length - 1), chain, cyclic: Boolean(w) };
}

export const childrenOf = (program, uid) => (program?.widgets || []).filter((w) => w.parentUid === uid);

/** 连同所有后代一起取 uid（删除 / 复制 / 移动时使用） */
export function descendantUids(program, uid) {
  const out = [uid];
  for (let i = 0; i < out.length && out.length < 3000; i++) {
    for (const c of childrenOf(program, out[i])) if (!out.includes(c.uid)) out.push(c.uid);
  }
  return out;
}

export function normalizeProgram(raw, spec) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const canvas = r.canvas && typeof r.canvas === 'object' ? r.canvas : {};
  const naming = normalizeNaming(r.naming, spec);
  const widgets = (Array.isArray(r.widgets) ? r.widgets : []).map((w) => normalizeWidget(w, spec, { naming }));
  const byUid = new Map(widgets.map((w) => [w.uid, w]));
  for (const w of widgets) {
    if (!w.parentUid) continue;
    if (!byUid.has(w.parentUid) || widgetAbs({ widgets }, w.uid).cyclic) w.parentUid = '';
  }
  return {
    id: str(r.id),
    name: str(r.name, '無題の画面'),
    layoutName: safeLayoutName(r.layoutName || r.name || 'pageLayout'),
    naming,
    canvas: {
      width: clamp(toInt(canvas.width, 900), 320, 4000),
      height: clamp(toInt(canvas.height, 520), 240, 4000),
      grid: clamp(toInt(canvas.grid, 10), 1, 100),
      snap: canvas.snap !== false,
    },
    widgets,
    layoutExtras: normalizeExtras(r.layoutExtras),
  };
}

/** 编辑时的实时校验：错误阻止生成，警告仅提示 */
export function validateProgram(program, spec) {
  const errors = [];
  const warnings = [];
  const seen = new Set();
  if (!safeLayoutName(program?.layoutName)) errors.push('画面名（layout name）不合法');
  const byUid = new Map((program?.widgets || []).map((w) => [w.uid, w]));
  for (const w of program?.widgets || []) {
    const def = spec?.widgets?.[w.tag];
    const who = `${w.id || '?'}(<${w.tag}>)`;
    if (!def) { errors.push(`${who}: spec 中不存在该标签`); continue; }
    if (seen.has(w.id)) errors.push(`${who}: widget name 重复`);
    seen.add(w.id);
    if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(w.id)) errors.push(`${who}: name 不是合法的标识符`);
    const expectedPrefix = namePrefixFor(w.widget, program.naming, w.tag);
    if (expectedPrefix && !w.id.toLowerCase().startsWith(expectedPrefix.toLowerCase())) {
      warnings.push(`${who}: name 未按规则以「${expectedPrefix}」开头`);
    }
    const eff = effectiveAttrs(w, spec);
    for (const name of def.requiredAttributes) {
      const value = GEOMETRY.includes(name) ? w[name] : (name === 'name' ? w.id : eff[name]);
      if (value === undefined || value === null || str(value).trim() === '') {
        errors.push(`${who}: 必填属性 ${name} 未设置`);
      }
    }
    if (w.parentUid) {
      const parent = byUid.get(w.parentUid);
      if (!parent) errors.push(`${who}: 父容器不存在`);
      else if (!canNest(spec, parent.tag, w.tag)) {
        errors.push(`${who}: spec 不允许放入 <${parent.tag}>`);
      }
      if (widgetAbs(program, w.uid).cyclic) errors.push(`${who}: 容器嵌套出现循环`);
    }
    const abs = widgetAbs(program, w.uid);
    if (abs.left + w.width > program.canvas.width || abs.top + w.height > program.canvas.height) {
      warnings.push(`${who}: 超出画布范围，导出时仍会保留原坐标`);
    }
  }
  return { errors, warnings, ok: errors.length === 0 };
}

/** XML 节点树（轻量扫描器，无第三方依赖） */
function xmlTree(xml) {
  const clean = str(xml).replace(/<!--[\s\S]*?-->/g, '').replace(/<\?[\s\S]*?\?>/g, '');
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const token = /<(\/?)([A-Za-z_][\w:.-]*)([^<>]*?)(\/?)>/g;
  let m;
  while ((m = token.exec(clean))) {
    const closing = m[1] === '/';
    const tag = m[2];
    if (closing) {
      const idx = stack.map((n) => n.tag).lastIndexOf(tag);
      if (idx > 0) stack.length = idx;
      continue;
    }
    const node = { tag, attrs: parseXmlAttrs(m[3]), children: [], selfClosing: Boolean(m[4]) || /\/\s*$/.test(m[3]) };
    stack[stack.length - 1].children.push(node);
    if (!node.selfClosing) stack.push(node);
  }
  return root;
}

function findNode(node, tag, depth = 0) {
  if (!node || depth > 8) return null;
  if (bareTag(node.tag) === tag) return node;
  for (const child of node.children || []) {
    const found = findNode(child, tag, depth + 1);
    if (found) return found;
  }
  return null;
}

function toExtra(node) {
  return {
    tag: bareTag(node.tag),
    nsPrefix: tagPrefix(node.tag),
    attrs: { ...node.attrs },
    children: (node.children || []).map(toExtra),
  };
}

/** 解析既有 Maskat layout.xml → 编辑器模型（保留嵌套、相对坐标与非 widget 子节点） */
export function parseLayoutXml(xml, spec, rawNaming) {
  const root = xmlTree(xml);
  const defNode = findNode(root, 'layoutDef');
  const layout = findNode(defNode || root, 'layout');
  if (!layout) throw new Error('未找到 <layout ...> 开始标签');
  const layoutAttrs = layout.attrs || {};

  // 读取根节点全部 xmlns:xx 声明；每个 widget 按自身标签前缀恢复命名空间
  const rootAttrs = defNode?.attrs || {};
  const xmlnsMap = {};
  for (const [k, v] of Object.entries(rootAttrs)) {
    const m = /^xmlns:([A-Za-z_][\w.-]*)$/.exec(k);
    if (m) xmlnsMap[m[1]] = str(v);
  }
  const firstEntry = Object.entries(xmlnsMap)[0];
  const detected = { prefix: firstEntry?.[0] || '', uri: firstEntry?.[1] || '' };
  const naming = normalizeNaming({
    ...(rawNaming || {}),
    prefix: detected.prefix || rawNaming?.prefix,
    uri: detected.uri || rawNaming?.uri,
    namespaces: [
      ...Object.entries(xmlnsMap).map(([prefix, uri]) => ({ prefix, uri, source: 'layout.xml' })),
      ...(Array.isArray(rawNaming?.namespaces) ? rawNaming.namespaces : []),
    ],
  }, spec);

  const warnings = [];
  const widgets = [];
  const layoutExtras = [];

  const walk = (nodes, parentUid, extrasTarget, depth) => {
    if (depth > 12) return;
    for (const node of nodes || []) {
      const tag = bareTag(node.tag);
      if (isPlaceable(spec, tag)) {
        const def = spec.widgets[tag];
        const attrs = node.attrs || {};
        const raw = {
          uid: newUid(),
          id: attrs.name || tag,
          tag,
          nsPrefix: str(tagPrefix(node.tag) || naming.prefix),
          label: attrs.text || attrs.label || attrs.name || tag,
          left: attrs.left || 0,
          top: attrs.top || 0,
          width: attrs.width || 160,
          height: attrs.height || 26,
          sizeSet: { width: attrs.width !== undefined, height: attrs.height !== undefined },
          attrs: {}, events: {}, options: [], extras: [], parentUid,
        };
        for (const [k, v] of Object.entries(attrs)) {
          if (k === 'name' || GEOMETRY.includes(k)) continue;
          if ((def.eventAttributes || []).includes(k)) raw.events[k] = v;
          else raw.attrs[k] = v;
        }
        const w = normalizeWidget(raw, spec, { fromXml: true, naming });
        widgets.push(w);
        const supportsStore = (def.children || []).includes('itemFileWriteStore');
        for (const child of node.children || []) {
          if (bareTag(child.tag) === 'itemFileWriteStore' && supportsStore) {
            for (const item of child.children || []) {
              if (bareTag(item.tag) !== 'item') continue;
              const value = item.attrs?.value || item.attrs?.name || '';
              if (value) w.options.push(value);
            }
          } else {
            walk([child], w.uid, w.extras, depth + 1);
          }
        }
      } else if (tag === 'itemFileWriteStore') {
        // 布局级的共通 store（示例文件中有）作为附加节点原样保留
        extrasTarget.push(toExtra(node));
      } else if (tag !== 'layout') {
        extrasTarget.push(toExtra(node));
        if ((node.children || []).some((c) => isPlaceable(spec, bareTag(c.tag)))) {
          warnings.push(`<${tag}> 中的可定位 widget 已提升到外层，请检查嵌套关系`);
        }
      }
    }
  };
  walk(layout.children, '', layoutExtras, 0);

  let maxRight = 900;
  let maxBottom = 520;
  for (const w of widgets) {
    const abs = widgetAbs({ widgets }, w.uid);
    maxRight = Math.max(maxRight, abs.left + w.width);
    maxBottom = Math.max(maxBottom, abs.top + w.height);
  }
  return {
    widgets,
    layoutName: safeLayoutName(layoutAttrs.name || 'importedLayout'),
    naming,
    layoutExtras,
    canvas: {
      width: clamp(Math.ceil(maxRight / 10) * 10, 320, 4000),
      height: clamp(Math.ceil(maxBottom / 10) * 10, 240, 4000),
      grid: 10, snap: true,
    },
    warnings,
  };
}

function parseXmlAttrs(src) {
  const out = {};
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(src || ''))) out[m[1]] = decodeXml(m[2] ?? m[3] ?? '');
  return out;
}

/** 从当前 model 生成四件套。属性/事件是否允许完全由 spec 决定。 */
export function buildProgramFiles(program, spec) {
  const p = normalizeProgram(program, spec);
  const validation = validateProgram(p, spec);
  const warnings = [...validation.warnings];
  const naming = p.naming;
  const ns = naming.prefix;
  // 每个 widget 按自身 spec 文件（或导入 XML 的标签前缀）决定命名空间；根节点声明所有实际用到的前缀
  const nsCatalog = new Map((naming.namespaces || []).map((n) => [n.prefix, n.uri]));
  if (ns && naming.uri && !nsCatalog.has(ns)) nsCatalog.set(ns, naming.uri);
  const usedNs = new Map();
  const remember = (prefix) => {
    const uri = nsCatalog.get(prefix);
    if (prefix && uri) usedNs.set(prefix, uri);
  };
  const qualified = (tag, wantedPrefix) => {
    const def = spec.widgets[tag];
    const own = def?.xmlTag;
    if (own && own.includes(':')) {
      remember(own.slice(0, own.indexOf(':')));
      return own;
    }
    const prefix = str(wantedPrefix || def?.nsPrefix || ns);
    remember(prefix);
    return prefix ? `${prefix}:${tag}` : tag;
  };
  // 先遍历一遍，确保在写 <layoutDef> 之前收集齐 xmlns 声明
  const scanExtras = (list) => {
    for (const ex of list || []) {
      qualified(ex.tag, ex.nsPrefix);
      scanExtras(ex.children);
    }
  };
  const scanWidgets = (list) => {
    for (const w of list) {
      if (w.enabled === false) continue;
      qualified(w.tag, w.nsPrefix);
      if ((spec.widgets[w.tag]?.children || []).includes('itemFileWriteStore')) remember(w.nsPrefix);
      scanExtras(w.extras);
      scanWidgets(childrenOf(p, w.uid));
    }
  };
  scanExtras(p.layoutExtras);
  scanWidgets(p.widgets.filter((w) => !w.parentUid));
  const nsDecl = [...usedNs.entries()]
    .map(([prefix, uri]) => ` xmlns:${prefix}="${xmlEscape(uri)}"`).join('');
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- Maskat layout.xml - generated by template-studio. 依据 ${(spec.fileStats || []).map((f) => f.file).join(', ')}。 -->`,
    `<layoutDef${nsDecl}>`,
    `  <layout name="${xmlEscape(p.layoutName)}">`,
  ];

  const renderExtra = (ex, indent) => {
    const attrs = Object.entries(ex.attrs || {})
      .map(([k, v]) => `${k}="${xmlEscape(v)}"`).join(' ');
    const qTag = qualified(ex.tag, ex.nsPrefix);
    if (!(ex.children || []).length) lines.push(`${indent}<${qTag}${attrs ? ` ${attrs}` : ''} />`);
    else {
      lines.push(`${indent}<${qTag}${attrs ? ` ${attrs}` : ''}>`);
      for (const c of ex.children) renderExtra(c, `${indent}  `);
      lines.push(`${indent}</${qTag}>`);
    }
  };

  const renderWidget = (w, indent) => {
    if (w.enabled === false) return;
    const def = spec.widgets[w.tag];
    const allowed = new Set(def?.attributeNames || []);
    const pairs = [['name', w.id]];
    // 示例 layout.xml：坐标为相对父容器的裸数字，不带 px
    if (allowed.has('top')) pairs.push(['top', String(w.top)]);
    if (allowed.has('left')) pairs.push(['left', String(w.left)]);
    if (allowed.has('width') && w.sizeSet?.width !== false) pairs.push(['width', String(w.width)]);
    if (allowed.has('height') && w.sizeSet?.height !== false) pairs.push(['height', String(w.height)]);
    // attrs 是稀疏的：这里只输出用户显式修改过的属性
    for (const [k, v] of Object.entries(w.attrs || {})) {
      if (!allowed.has(k) || GEOMETRY.includes(k) || k === 'name'
        || (def?.eventAttributes || []).includes(k)) continue;
      pairs.push([k, str(v)]);
    }
    for (const [k, v] of Object.entries(w.events || {})) {
      if ((def?.eventAttributes || []).includes(k) && str(v).trim()) pairs.push([k, v]);
    }
    const attrs = pairs.map(([k, v]) => `${k}="${xmlEscape(v)}"`).join(' ');
    const qTag = qualified(w.tag, w.nsPrefix);
    const children = childrenOf(p, w.uid).filter((c) => c.enabled !== false);
    const storeTag = (def?.children || []).includes('itemFileWriteStore');
    const hasChildren = children.length || (storeTag && w.options.length) || (w.extras || []).length;
    if (!hasChildren) {
      lines.push(`${indent}<${qTag} ${attrs} />`);
      return;
    }
    lines.push(`${indent}<${qTag} ${attrs}>`);
    if (storeTag && w.options.length) {
      const qStore = qualified('itemFileWriteStore', w.nsPrefix);
      const qItem = qualified('item', w.nsPrefix);
      lines.push(`${indent}  <${qStore} name="${xmlEscape(`${w.id}_store`)}">`);
      for (const opt of w.options) {
        lines.push(`${indent}    <${qItem} name="${xmlEscape(opt)}" value="${xmlEscape(opt)}" />`);
      }
      lines.push(`${indent}  </${qStore}>`);
    }
    for (const ex of w.extras || []) renderExtra(ex, `${indent}  `);
    for (const c of children) renderWidget(c, `${indent}  `);
    lines.push(`${indent}</${qTag}>`);
  };

  for (const ex of p.layoutExtras || []) renderExtra(ex, '    ');
  for (const w of p.widgets) if (!w.parentUid) renderWidget(w, '    ');
  lines.push('  </layout>', '</layoutDef>');

  const eventLines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Maskat event.xml - eventDef > component(id) > event(id, type=local, ref=関数名) -->',
    '<eventDef>',
  ];
  const withEvents = p.widgets.filter((w) => w.enabled && Object.keys(w.events || {}).length);
  if (!withEvents.length) eventLines.push('  <!-- 事件未绑定 -->');
  for (const w of withEvents) {
    eventLines.push(`  <component id="${xmlEscape(w.id)}">`);
    for (const [name, handler] of Object.entries(w.events)) {
      eventLines.push(`    <event id="${xmlEscape(name)}" type="local" ref="${xmlEscape(handler)}" />`);
    }
    eventLines.push('  </component>');
  }
  eventLines.push('</eventDef>');

  const jsLines = [
    '/** Maskat 页面脚本骨架（自动生成；widget 标签与属性来自当前 bindingConfiguration spec）。 */',
    `var ${p.layoutName.replace(/[^A-Za-z0-9_]/g, '_')}_widgets = ${JSON.stringify(
      p.widgets.filter((w) => w.enabled).map((w) => {
        const abs = widgetAbs(p, w.uid);
        return {
          id: w.id, tag: w.tag, parent: p.widgets.find((x) => x.uid === w.parentUid)?.id || '',
          left: w.left, top: w.top, width: w.width, height: w.height,
          absLeft: abs.left, absTop: abs.top, events: Object.keys(w.events || {}),
        };
      }), null, 2,
    )};`,
    '',
    'function initPage() {',
    '  // TODO: 按项目 Maskat 版本取得 widget 实例并绑定初始值',
    '}',
    '',
    'function validatePage() {',
    '  return true;',
    '}',
    '',
  ];

  const files = {
    'layout.xml': `${lines.join('\n')}\n`,
    'widgets.json': `${JSON.stringify({
      schemaVersion: 'maskat-widget-editor.v2',
      specSources: (spec.fileStats || []).map((f) => f.file),
      layoutName: p.layoutName,
      naming,
      canvas: p.canvas,
      widgetCount: p.widgets.filter((w) => w.enabled).length,
      widgets: p.widgets.map((w) => ({
        id: w.id, label: w.label, tag: w.tag, qualifiedTag: qualified(w.tag),
        className: spec.widgets[w.tag]?.className || '',
        parent: p.widgets.find((x) => x.uid === w.parentUid)?.id || '',
        left: w.left, top: w.top, width: w.width, height: w.height, sizeSet: w.sizeSet,
        attrs: w.attrs, events: w.events, options: w.options, extras: w.extras,
        enabled: w.enabled,
      })),
    }, null, 2)}\n`,
    'event.xml': `${eventLines.join('\n')}\n`,
    'page.js': `${jsLines.join('\n')}\n`,
  };
  return { program: p, files, validation, warnings };
}

/** 零配置示例：含一个容器与嵌套子控件，全部标签均取自当前 spec */
export function createDemoProgram(spec) {
  const naming = defaultNaming(spec);
  const widgets = [];
  const used = [];
  const add = (tag, label, opts = {}) => {
    const w = createWidget(tag, spec, {
      seq: widgets.length + 1, label, naming,
      used: [...used, ...widgets.map((v) => v.id)], ...opts,
    });
    used.push(w.id);
    widgets.push(w);
    return w;
  };
  const pane = add('contentPane', '基本情報', { left: 30, top: 30, width: 620, height: 120 });
  add('label', '得意先コード', { parentUid: pane.uid, left: 4, top: 6, width: 120 });
  add('textBox', '得意先名', { parentUid: pane.uid, left: 130, top: 4, width: 240, height: 24 });
  add('button', '検索', { parentUid: pane.uid, left: 380, top: 4 });
  add('numberTextBox', '数量', { left: 30, top: 170 });
  add('dateTextBox', '受注日', { left: 210, top: 170 });
  add('textarea', '備考', { left: 30, top: 210 });
  const sel = add('filteringSelect', '区分', { left: 270, top: 210 });
  sel.options = ['選択してください', 'A:通常', 'B:緊急'];
  add('checkBox', '確認', { left: 450, top: 210 });
  const grid = add('grid', '受注一覧', { left: 30, top: 290, width: 620, height: 180 });
  grid.width = 620;
  grid.height = 180;
  add('readTextBox', '合計', { left: 30, top: 490 });
  const btn = widgets.find((w) => w.tag === 'button' && !w.parentUid);
  if (btn && (spec.widgets[btn.tag]?.eventAttributes || []).includes('onClick')) btn.events = { onClick: 'onSearch' };
  return normalizeProgram({
    id: '', name: '受注管理サンプル画面', layoutName: 'sampleOrderScreen', naming,
    canvas: { width: 900, height: 560, grid: 10, snap: true }, widgets,
  }, spec);
}
