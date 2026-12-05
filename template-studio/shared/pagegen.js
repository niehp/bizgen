/**
 * Maskat 页面生成器（概要定义 → layout.xml）。
 *
 * 输入只有两类数据：
 *   header  = applicationId / moduleId / usecaseId / featureId / 画面名称 / 页面类型
 *   widgets = [{ tag, name, maxlength }]（widget 行：类型 / 名称 / 字数）
 *
 * 输出严格包含用户指定的固定骨架；widget 标签与属性合法性全部由 spec 决定，
 * 命名空间按 widget 所属 spec 文件（nsPrefix）输出，坐标是裸数字相对值。
 * 本模块是纯函数，前后端共用（前端实时预览、后端权威生成）。
 */
import { DEFAULT_NAME_PREFIXES } from './maskat-editor.js';

const str = (v, fallback = '') => {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'object') return '';
  return String(v);
};
const clampInt = (v, lo, hi, fallback) => {
  const n = Number(str(v).trim());
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback;
};
/** 层级不设上限：只要求非负整数 */
const levelOf = (v) => {
  const n = Number(str(v).trim());
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
};
const xmlEscape = (v) => str(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export const PAGE_TYPES = [
  { id: 'page', label: '普通页面' },
  { id: 'dialog', label: '对话框' },
];

export const DEFAULT_HEADER = {
  applicationId: 'fms',
  moduleId: 'fc',
  usecaseId: 'customer',
  featureId: 'entry',
  screenName: '得意先メンテナンス画面',
  pageType: 'page',
  dialogName: 'dlgAccountSearch',
};

/**
 * 自动生成 widget（不进入 widget 列表，只写入 featureId.xml）。
 * label 的 name 与被说明的 widget 同名（一个原始行只生成一个）；
 * itemFileWriteStore 沿用 sampleLayout 的 itmFlWrtStr+stem，适用于 filteringSelect / grid。
 */
const LABEL_TAGS = new Set([
  'textBox', 'dateTextBox', 'numberTextBox',
  'readTextBox', 'readDateTextBox', 'readNumberTextBox', 'textarea',
]);
const STORE_TAGS = new Set(['filteringSelect', 'grid']);
const TYPE_STEMS = ['nmbTxtBx', 'dtTxtBx', 'txtbx', 'txtBx', 'nmb', 'dt', 'stc', 'txa'];
function stemOf(name) {
  const s = String(name || '').trim();
  for (const p of TYPE_STEMS) {
    if (s.length > p.length && s.toLowerCase().startsWith(p.toLowerCase())) return s.slice(p.length);
  }
  return s;
}
function autoRow(tag, name, attrs, level) {
  return {
    tag, name, attrs, level, maxlength: '', hidden: false,
    valid: true, nameJa: '', dialog: false, fromTo: false, auto: true,
  };
}

/** From/To=ON：原 widget 不输出，替换为同类型的 +From / +To 两个自动 widget */
function replacementRows(row) {
  if (!row.fromTo) return [row];
  return ['From', 'To'].map((suffix) => ({
    ...row,
    name: `${row.name}${suffix}`,
    auto: true,
    fromTo: false,
  }));
}

/**
 * 行前置自动项：
 * - label：7 类输入 widget，一个原始行只生成一个，name = 该 widget 的 name。
 * - itemFileWriteStore：filteringSelect / grid，name 仍沿用 sampleLayout 的 itmFlWrtStr+stem。
 */
function pushAutoBefore(out, row, labelName = row.name) {
  if (LABEL_TAGS.has(row.tag)) {
    out.push(autoRow('label', labelName, {
      text: row.nameJa || row.name,
      required: 'true',
    }, row.level));
  }
  if (STORE_TAGS.has(row.tag)) {
    out.push(autoRow('itemFileWriteStore', `itmFlWrtStr${stemOf(row.name)}`, {}, row.level));
  }
}

/** 行后置项：dialog=ON 的任意 widget → 24×24 iconButton(name=widget名) + nameF4Text readTextBox */
function pushAfter(out, row) {
  if (!row.dialog) return;
  out.push(autoRow('iconButton', row.name, {
    width: '24', height: '24', label: 'F4', showLabel: 'false',
  }, row.level));
  out.push(autoRow('readTextBox', `${row.name}F4Text`, {
    ...(row.attrs?.width ? { width: row.attrs.width } : {}),
  }, row.level));
}

/**
 * 展开自动生成项：按「原始行 + 子树」递归输出。
 * 前置项紧跟每一行，后置项推迟到该行子树之后，避免抢走原有子树；
 * From/To 只给原始行生成一个 label，From/To 替换行与 dialog 后置项都只进 XML。
 */
function expandAutoWidgets(rows) {
  const out = [];
  const emit = (i) => {
    const row = rows[i];
    const units = replacementRows(row);
    if (row.fromTo) {
      // 一个原始行只出一个 label，名字用原 widget 的 name，不带 From/To 后缀
      pushAutoBefore(out, row, row.name);
      units.forEach((unit) => out.push(unit));
    } else {
      units.forEach((unit) => {
        pushAutoBefore(out, unit, unit.name);
        out.push(unit);
      });
    }
    let j = i + 1;
    while (j < rows.length && rows[j].level > row.level) j = emit(j);
    units.forEach((unit) => pushAfter(out, unit));
    return j;
  };
  let i = 0;
  while (i < rows.length) i = emit(i);
  return out;
}

/** 新建一行的默认名称：分类前缀 + 3 位序号 */
export function defaultWidgetName(tag, seq = 1, spec) {
  const prefix = spec?.widgets?.[tag]?.nsPrefix || 'intramart';
  void prefix;
  const map = DEFAULT_NAME_PREFIXES;
  const p = map[tag] || map[spec?.widgets?.[tag]?.widget] || 'wdg';
  return `${p}${String(seq).padStart(3, '0')}`;
}

/** 供前端下拉使用：spec 中可定位的 widget + 是否支持 maxlength + 默认名前缀 */
export function pagegenOptions(spec) {
  const tags = (spec?.positionableTags || []).filter((t) => spec?.widgets?.[t]?.positionable);
  return tags.map((tag) => {
    const def = spec.widgets[tag];
    return {
      tag,
      nsPrefix: def.nsPrefix || '',
      nsUri: def.nsUri || '',
      className: def.className,
      hasMaxlength: def.attributeNames.includes('maxlength'),
      // 每个 widget 可编辑的属性完全由 Maskat spec 决定
      attributes: [...(def.attributeNames || [])],
      namePrefix: DEFAULT_NAME_PREFIXES[tag] || 'wdg',
      container: (def.children || []).length > 0,
    };
  });
}

/** 规范化 header：ID 只允许安全字符，防止破坏 layout name / XML */
export function normalizeHeader(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    applicationId: str(r.applicationId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40),
    moduleId: str(r.moduleId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40),
    usecaseId: str(r.usecaseId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40),
    featureId: str(r.featureId).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40),
    screenName: str(r.screenName).slice(0, 120),
    pageType: str(r.pageType) === 'dialog' ? 'dialog' : 'page',
    // 对话框名称是固定契约，不接受输入覆盖
    dialogName: 'dlgAccountSearch',
  };
}

/**
 * 初始 body 行：骨架元素改为可编辑 widget 行。
 * 普通页面 = titleBar + toolbar + 隐藏用 contentPane（含 hiddenButton）；
 * 对话框 = toolbar + 隐藏用 contentPane（含 hiddenButton）。
 * 隐藏按钮行标记为 hidden，默认不在表格显示；contentPane 行可见（其隐藏性由 cssStyle 决定）。
 */
export function initialRows(header, options, pageType = header?.pageType || 'page') {
  const stamp = Date.now().toString(36);
  const make = (tag, name, attrs, level, hidden, index) => ({
    uid: `r_${stamp}_${index}`,
    tag,
    name,
    nameJa: '',
    level,
    hidden,
    attrs: { ...attrs },
    maxlength: attrs.maxlength ? String(attrs.maxlength) : '',
  });
  const rows = [];
  if (pageType !== 'dialog') {
    rows.push(make('titleBar', 'titleBar', {
      top: '5', left: '6', width: '1244', height: '35', titleName: header?.screenName || '',
    }, 0, false, 0));
  }
  rows.push(make('toolbar', 'toolBar', {
    top: '40', left: '6', width: '1244', height: '36',
  }, 0, false, 1));
  // contentPane 行本身在表格中可见；它「自身也是隐藏的」体现在 cssStyle=display:none
  rows.push(make('contentPane', 'cntPnHide', {
    top: '760', left: '6', width: '1244', height: '100', title: '', selected: 'true', cssStyle: 'display:none;',
  }, 0, false, 2));
  rows.push(make('hiddenButton', 'hidBtnInitializeLayout', {
    top: '14', left: '4', label: 'Initialize', showLabel: 'false',
  }, 1, true, 3));
  return rows;
}

export function normalizeWidgetRow(raw, spec, index = 0) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const tag = str(r.tag);
  const def = spec?.widgets?.[tag];
  const maxlength = str(r.maxlength).trim();
  // name 只允许 XML 属性值安全字符；词典未命中时英文名=日文名，故保留 Unicode 文字
  // （XML 属性允许日文，xmlEscape 会转义引号等危险字符）
  const rawName = str(r.name)
    .replace(/[\u0000-\u001f<>"'&]/g, '')
    .trim()
    .slice(0, 80);
  return {
    tag,
    name: rawName || defaultWidgetName(tag, index + 1, spec),
    nameJa: str(r.nameJa).slice(0, 120),
    maxlength: /^\d{1,4}$/.test(maxlength) ? String(clampInt(maxlength, 1, 9999, 0)) : '',
    level: levelOf(r.level),
    attrs: r.attrs && typeof r.attrs === 'object' && !Array.isArray(r.attrs)
      ? Object.fromEntries(Object.entries(r.attrs)
        .filter(([k, v]) => /^[A-Za-z][A-Za-z0-9]*$/.test(k) && v !== null && v !== undefined)
        .map(([k, v]) => [k, str(v).slice(0, 200)])) : {},
    hidden: Boolean(r.hidden),
    // dialog 兼容旧 openDialog：ON 时任意 widget 都追加 iconButton + readTextBox
    dialog: r.dialog === undefined ? Boolean(r.openDialog) : Boolean(r.dialog),
    // From/To：原 widget 不生成，替换为同名 +From / +To 两个同类型 widget
    fromTo: Boolean(r.fromTo),
    valid: Boolean(def && def.positionable),
  };
}

/** 是否允许直接嵌套：完全由 Maskat spec 的 children 决定（'*' 表示任意子 widget） */
export function allowsNest(spec, parentTag, childTag) {
  const children = spec?.widgets?.[parentTag]?.children || [];
  return children.includes('*') || children.includes(childTag);
}

/** 给出合理的默认几何值；嵌套 widget 使用相对兄弟序号与层级偏移，坐标仍为裸数字 */
function geometry(row, siblingIndex, level, spec) {
  const def = spec.widgets[row.tag];
  const attrs = def?.attributeNames || [];
  const labelLike = /label|header|title|static/i.test(row.tag);
  const wide = /grid|textarea/i.test(row.tag);
  const top = 10 + siblingIndex * 30;
  const left = (labelLike ? 10 : 140) - Math.min(level, 3) * 5;
  const container = (def?.children || []).length > 0;
  // 骨架类 widget 默认佔满整幅宽度，与 sampleLayout 保持一致
  const fullWidth = /titlebar|toolbar|contentpane|dialog/i.test(row.tag);
  const width = fullWidth ? 1244 : (labelLike ? 120 : (wide || container ? 560 : 300));
  const height = container ? 120 : (/grid/i.test(row.tag) ? 160 : (/textarea/i.test(row.tag) ? 60 : 24));
  return {
    top: attrs.includes('top') ? String(top) : '',
    left: attrs.includes('left') ? String(left) : '',
    width: attrs.includes('width') ? String(width) : '',
    height: attrs.includes('height') ? String(height) : '',
  };
}

/**
 * 由行的 level 构建父子树。非法层级（父 widget 的 spec.children 不允许，或缺少父行）
 * 自动降级到最近合法祖先 / 顶层，并给出告警；绝不生成 spec 不允许的嵌套。
 */
function buildTree(rows, spec, warnings) {
  const roots = [];
  const stack = [];
  rows.forEach((row, i) => {
    const node = { row, level: row.level, children: [], index: i };
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    let parent = stack[stack.length - 1];
    if (node.level > 0) {
      if (!parent || !allowsNest(spec, parent.row.tag, node.row.tag)) {
        const alt = [...stack].reverse().find((n) => allowsNest(spec, n.row.tag, node.row.tag));
        if (alt) {
          node.level = alt.level + 1;
          parent = alt;
        } else {
          warnings.push(`第 ${i + 1} 行：<${node.row.tag}> 不能嵌套在 <${parent?.row.tag || '顶层'}> 下，已提升为顶层`);
          node.level = 0;
          parent = null;
        }
      }
      while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    }
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack.push(node);
  });
  return roots;
}

/** 生成 widget XML；有子 widget 时输出开始/结束标签，否则自闭合。属性仅输出 spec 允许且用户有值的 */
function renderNode(node, spec, usedNs, indent, warnings, siblingIndex) {
  const row = node.row;
  const def = spec.widgets[row.tag];
  const g = geometry(row, siblingIndex, node.level, spec);
  const allowed = def.attributeNames || [];
  const values = new Map();
  if (allowed.includes('name') && row.name) values.set('name', row.name);
  // 属性集合完全由 Maskat spec 决定：只输出 spec 允许且用户有值的属性
  for (const k of allowed) {
    if (k === 'name') continue;
    const v = row.attrs?.[k];
    // 显式设置的空值（如 title=""）也要输出，以匹配 Maskat 固定契约
    if (v !== undefined && Object.prototype.hasOwnProperty.call(row.attrs || {}, k)) {
      values.set(k, String(v));
    }
  }
  // 未指定几何值时补默认值
  for (const k of ['top', 'left', 'width', 'height']) {
    if (!values.has(k) && g[k]) values.set(k, g[k]);
  }
  if (row.maxlength && !values.has('maxlength')) {
    if (allowed.includes('maxlength')) values.set('maxlength', row.maxlength);
    else warnings.push(`${row.name}: <${row.tag}> 的 spec 不支持 maxlength，已忽略字数 ${row.maxlength}`);
  }
  // 固定顺序：name / top / left / width / height 在前，其余按 spec 声明顺序
  const head = ['name', 'top', 'left', 'width', 'height'];
  const attrs = [...head, ...allowed.filter((k) => !head.includes(k))]
    .filter((k) => values.has(k))
    .map((k) => [k, values.get(k)]);
  const prefix = def.nsPrefix || spec.namespace?.prefix || 'intramart';
  usedNs.set(prefix, def.nsUri || spec.namespaces?.find((n) => n.prefix === prefix)?.uri || '');
  const attrText = attrs.map(([k, v]) => `${k}="${xmlEscape(v)}"`).join(' ');
  const open = `${indent}<${prefix}:${row.tag}${attrText ? ` ${attrText}` : ''}`;
  if (!node.children.length) return `${open}/>`;
  return [
    `${open}>`,
    ...node.children.map((child, i) => renderNode(child, spec, usedNs, `${indent}  `, warnings, i)),
    `${indent}</${prefix}:${row.tag}>`,
  ].join('\n');
}

/**
 * 生成页面 XML。
 * @returns {{xml:string, warnings:string[], errors:string[], layoutName:string}}
 */
export function generatePageXml(input, spec) {
  const header = normalizeHeader(input?.header);
  const rows = (Array.isArray(input?.widgets) ? input.widgets : [])
    .map((w, i) => normalizeWidgetRow(w, spec, i))
    .filter((w) => w.tag);
  const warnings = [];
  const errors = [];

  for (const key of ['applicationId', 'moduleId', 'usecaseId', 'featureId']) {
    if (!header[key]) errors.push(`${key} 不能为空`);
  }
  if (!header.screenName) errors.push('画面名称不能为空');
  const known = new Set(pagegenOptions(spec).map((o) => o.tag));
  rows.forEach((row, i) => {
    if (!row.name) errors.push(`第 ${i + 1} 行：name 不能为空`);
    if (!known.has(row.tag)) errors.push(`第 ${i + 1} 行：<${row.tag}> 不在 spec 可定位标签中`);
  });
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.name)) warnings.push(`widget name 重复：${row.name}`);
    seen.add(row.name);
  }

  const layoutName = ['applicationId', 'moduleId', 'usecaseId', 'featureId']
    .map((k) => header[k]).join('_');
  const usedNs = new Map();
  // 固定骨架自身使用 intramart: 标签，即使 body 为空也必须声明该命名空间。
  const intramartUri = spec.namespaces?.find((n) => n.prefix === 'intramart')?.uri
    || (spec.namespace?.prefix === 'intramart' ? spec.namespace.uri : '');
  if (intramartUri) usedNs.set('intramart', intramartUri);
  // titleBar 已改为 widget 行：titleName 跟随 header 的画面名称
  if (spec.widgets?.titleBar?.attributeNames?.includes('titleName')) {
    for (const row of rows) {
      if (row.tag === 'titleBar' && header.screenName && !row.attrs?.titleName) {
        row.attrs = { ...(row.attrs || {}), titleName: header.screenName };
      }
    }
  }
  const body = [];
  const bodyIndent = header.pageType === 'dialog' ? '      ' : '    ';
  // 自动生成的 label / itemFileWriteStore / F4 关联 widget 只进入 XML，不进入 widget 列表
  const roots = buildTree(expandAutoWidgets(rows).filter((r) => r.valid), spec, warnings);
  roots.forEach((node) => body.push(renderNode(node, spec, usedNs, bodyIndent, warnings, 0)));
  const nsDecl = [...usedNs.entries()]
    .filter(([, uri]) => uri)
    .map(([prefix, uri]) => ` xmlns:${prefix}="${xmlEscape(uri)}"`).join('');

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<layoutDef${nsDecl}>`,
    `  <layout name="${xmlEscape(layoutName)}">`,
  ];

  // 骨架元素（titleBar / toolbar / cntPnHide / hiddenButton）现在全部由 widget 行生成
  if (header.pageType === 'dialog') {
    lines.push(`    <intramart:dialog name="${xmlEscape(header.dialogName)}" width="700" height="650" title="${xmlEscape(header.screenName)}">`);
    lines.push(...body);
    lines.push('    </intramart:dialog>');
  } else {
    lines.push(...body);
  }
  lines.push('  </layout>', '</layoutDef>');

  return { xml: lines.join('\n') + '\n', warnings, errors, layoutName, header, rows };
}
