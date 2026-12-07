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
const CELL_TAGS = new Set(['cell', 'sanitizeCell', 'iconCell']);
const GRID_AUTO_TAGS = new Set(['model', 'structure', 'view', 'row']);
const REPEAT_AUTO_TAGS = new Set(['header', 'rowPanel', 'headerLabel']);

/**
 * itemFileWriteStore の name = 自身の spec prefix + 対象 widget の英文名称。
 * 対象 widget の name は「自 widget の prefix + 英文名称」なので、自 prefix を剥がしてから連結する
 * （sampleLayout.xml の flrSlctLocaleId → itmFlWrtStrLocaleId と同じ慣例）。
 * filteringSelect / grid の両方で同じ規則を使い、model.store もこの値を指す。
 */
function storeNameOf(row, spec) {
  const storePrefix = widgetNamePrefix('itemFileWriteStore', spec);
  const english = englishNameOf(row.name, widgetNamePrefix(row.tag, spec));
  return withNamePrefix(storePrefix, english);
}

/**
 * grid の配下に自動生成する構造ノード。これらは UI の widget 一覧には出さず、
 * 生成時だけ spec にマージして描画する（既存の resolver と同じく spec 起源の属性のみ出力）。
 */
const AUTO_WIDGET_SPEC = {
  model: {
    tag: 'model',
    attributeNames: ['query', 'rowsPerPage', 'store', 'identifier'],
    children: [],
    nsPrefix: 'intramart',
    positionable: false,
  },
  structure: {
    tag: 'structure',
    attributeNames: [],
    children: ['view'],
    nsPrefix: 'intramart',
    positionable: false,
  },
  view: {
    tag: 'view',
    attributeNames: ['noscroll', 'type', 'defaultWidth', 'autoWidth', 'rowPad', 'onBeforeRow', 'onAfterRow'],
    children: ['row'],
    nsPrefix: 'intramart',
    positionable: false,
  },
  row: {
    tag: 'row',
    attributeNames: [],
    children: ['cell', 'sanitizeCell', 'iconCell', 'editor', 'option'],
    nsPrefix: 'intramart',
    positionable: false,
  },
  // panelRepeatContainer 配下の自動構造。spec に定義が無い場合でも生成できるよう補完する。
  header: {
    tag: 'header',
    attributeNames: ['name', 'top', 'left', 'width', 'height', 'cssStyle', 'cssClass'],
    children: ['headerLabel'],
    nsPrefix: 'intramartx',
    positionable: false,
  },
  rowPanel: {
    tag: 'rowPanel',
    attributeNames: ['name', 'top', 'left', 'width', 'height', 'cssStyle', 'cssClass'],
    children: ['*'],
    nsPrefix: 'intramartx',
    positionable: false,
  },
  headerLabel: {
    tag: 'headerLabel',
    attributeNames: ['name', 'top', 'left', 'width', 'height', 'cssStyle', 'cssClass', 'text', 'sortable', 'field', 'forWidgetId', 'sortOrder', 'scaleWidth', 'minWidth', 'maxWidth', 'fieldGroup'],
    children: [],
    nsPrefix: 'intramartx',
    positionable: false,
  },
};

/** 生成専用 spec：自動構造ノードだけを足し、ユーザー選択肢（pagegenOptions）には影響させない */
function effectiveSpec(spec) {
  const widgets = { ...(spec.widgets || {}) };
  for (const [tag, def] of Object.entries(AUTO_WIDGET_SPEC)) {
    if (!widgets[tag]) widgets[tag] = def;
  }
  if (widgets.grid) {
    widgets.grid = {
      ...widgets.grid,
      children: [...new Set([...(widgets.grid.children || []), 'structure', 'model'])],
    };
  }
  if (widgets.panelRepeatContainer) {
    widgets.panelRepeatContainer = {
      ...widgets.panelRepeatContainer,
      children: [...new Set([...(widgets.panelRepeatContainer.children || []), ...REPEAT_AUTO_TAGS])],
    };
  }
  return { ...spec, widgets };
}
function autoRow(tag, name, attrs, row) {
  return {
    tag, name, attrs, level: row.level, maxlength: '', hidden: false,
    valid: true, nameJa: '', dialog: false, fromTo: false, auto: true,
    // panelRepeatContainer 配下の自動生成 widget も intramartx 名前空間に揃える
    nsPrefixOverride: row.nsPrefixOverride || '',
    _insideRepeat: Boolean(row._insideRepeat),
    _repeatIndex: row._repeatIndex ?? -1,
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
function pushAutoBefore(out, row, labelName, spec) {
  // panelRepeatContainer 配下では通常の label を出さず、header 配下の headerLabel に置き換える
  if (LABEL_TAGS.has(row.tag) && !row._insideRepeat) {
    out.push(autoRow('label', labelName, {
      text: row.nameJa || row.name,
    }, row));
  }
  if (row.tag === 'grid') {
    // pager は grid と同階層の直前に置き、grid 属性で対象を指す
    out.push(autoRow('pager', `pg${row.name}`, {
      top: String(row.attrs?.top ?? '0'),
      left: String(row.attrs?.left ?? '0'),
      grid: row.name,
    }, row));
  }
  if (STORE_TAGS.has(row.tag)) {
    out.push(autoRow('itemFileWriteStore', storeNameOf(row, spec), {}, row));
  }
}

/** 行后置项：dialog=ON 的任意 widget → 24×24 iconButton(name=widget名) + nameF4Text readTextBox */
function pushAfter(out, row) {
  if (!row.dialog) return;
  out.push(autoRow('iconButton', row.name, {
    width: '24', height: '24', label: 'F4', showLabel: 'false',
  }, row));
  out.push(autoRow('readTextBox', `${row.name}F4Text`, {
    ...(row.attrs?.width ? { width: row.attrs.width } : {}),
  }, row));
}

/**
 * 展开自动生成项：按「原始行 + 子树」递归输出。
 * 前置项紧跟每一行，后置项推迟到该行子树之后，避免抢走原有子树；
 * From/To 只给原始行生成一个 label，From/To 替换行与 dialog 后置项都只进 XML。
 */
function expandAutoWidgets(rows, spec) {
  const out = [];
  const emit = (i) => {
    const row = rows[i];
    const units = replacementRows(row);
    if (row.fromTo) {
      // 一个原始行只出一个 label，名字用原 widget 的 name，不带 From/To 后缀
      pushAutoBefore(out, row, row.name, spec);
      units.forEach((unit) => out.push(unit));
    } else {
      units.forEach((unit) => {
        pushAutoBefore(out, unit, unit.name, spec);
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

const REPEAT_TAG = 'panelRepeatContainer';
const REPEAT_STRUCTURAL_TAGS = new Set([REPEAT_TAG, 'header', 'rowPanel', 'headerLabel']);

function uniqueName(base, used) {
  let n = 1;
  let name = `${base}${String(n).padStart(3, '0')}`;
  while (used.has(name)) {
    n += 1;
    name = `${base}${String(n).padStart(3, '0')}`;
  }
  used.add(name);
  return name;
}

/**
 * panelRepeatContainer 直下に widget が置かれた場合、spec 準拠の rowPanel を自動挿入して
 * その配下へ移す（header / rowPanel はそのまま）。生成 XML だけに現れ、widget 列表には出ない。
 */
function ensureRepeatRowPanel(rows) {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i].tag !== REPEAT_TAG) continue;
    const pl = levelOf(rows[i].level);
    let end = i + 1;
    while (end < rows.length && levelOf(rows[end].level) > pl) end += 1;
    let headerEnd = i + 1;
    const direct = [];
    for (let k = i + 1; k < end; k += 1) {
      if (levelOf(rows[k].level) !== pl + 1) continue;
      direct.push(k);
      if (rows[k].tag === 'header') {
        headerEnd = k + 1;
        while (headerEnd < end && levelOf(rows[headerEnd].level) > pl + 1) headerEnd += 1;
      }
    }
    if (!direct.some((k) => !REPEAT_STRUCTURAL_TAGS.has(rows[k].tag))) continue;
    const used = new Set(rows.map((r) => String(r.name || '')));
    const rp = autoRow('rowPanel', uniqueName('rpRepeat', used), { height: '100%' }, {
      ...rows[i], level: pl + 1, nsPrefixOverride: 'intramartx',
    });
    rp._insideRepeat = true;
    rp._repeatIndex = i;
    rows.splice(headerEnd, 0, rp);
    // 挿入した rowPanel 以降の元行を一段下げ、rowPanel の子にする
    for (let k = headerEnd + 1; k < end + 1; k += 1) {
      rows[k] = { ...rows[k], level: levelOf(rows[k].level) + 1 };
    }
  }
}

/**
 * panelRepeatContainer 配下（rowPanel 配下を含む）にフラグと intramartx 上書きを付与する。
 * rowPanel 配下では dialog / From/To は UI に出さないため、保存済みフラグも生成時に無視する。
 */
function markRepeatContext(rows) {
  const stack = [];
  rows.forEach((row, i) => {
    const level = levelOf(row.level);
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    const isSelf = row.tag === REPEAT_TAG;
    const inside = Boolean(parent && (parent.inside || parent.isSelf));
    const inheritedOwner = parent ? parent.ownerIndex : -1;
    const ownerIndex = isSelf ? i : inheritedOwner;
    row._insideRepeat = inside;
    row._repeatIndex = inside ? inheritedOwner : (isSelf ? i : -1);
    if (inside) {
      row.nsPrefixOverride = 'intramartx';
      // 非表示プロパティが密かに XML へ効かないように、生成スコープでのみ無効化する
      row.dialog = false;
      row.fromTo = false;
    }
    stack.push({ level, inside, isSelf, ownerIndex });
  });
}

/**
 * panelRepeatContainer 配下の各 widget に対応する intramartx:headerLabel を生成し、
 * <intramartx:header> 配下へ入れる。既存 header があればその末尾に追加し、
 * 無ければ header 自身も自動生成する。
 */
function injectRepeatHeaderLabels(rows, spec) {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i].tag !== REPEAT_TAG) continue;
    const pl = levelOf(rows[i].level);
    let end = i + 1;
    while (end < rows.length && levelOf(rows[end].level) > pl) end += 1;
    const targets = [];
    let headerIdx = -1;
    let headerEnd = i + 1;
    for (let k = i + 1; k < end; k += 1) {
      if (rows[k].tag === 'header' && levelOf(rows[k].level) === pl + 1 && headerIdx < 0) {
        headerIdx = k;
        headerEnd = k + 1;
        while (headerEnd < end && levelOf(rows[headerEnd].level) > pl + 1) headerEnd += 1;
      }
      if (!rows[k].auto && rows[k]._insideRepeat && rows[k]._repeatIndex === i
        && !REPEAT_STRUCTURAL_TAGS.has(rows[k].tag)) targets.push(k);
    }
    if (!targets.length) continue;

    const used = new Set(rows.map((r) => String(r.name || '')));
    const headerLevel = pl + 1;
    const insertions = [];
    if (headerIdx < 0) {
      const header = autoRow('header', uniqueName('xhRepeat', used), { height: '24' }, {
        ...rows[i], level: headerLevel, nsPrefixOverride: 'intramartx',
      });
      header._insideRepeat = true;
      header._repeatIndex = i;
      insertions.push(header);
    }
    targets.forEach((k) => {
      const target = rows[k];
      const english = englishNameOf(target.name, widgetNamePrefix(target.tag, spec)) || target.name;
      const baseName = withNamePrefix(widgetNamePrefix('headerLabel', spec), english);
      let labelName = baseName;
      let n = 2;
      while (used.has(labelName)) { labelName = `${baseName}_${n}`; n += 1; }
      used.add(labelName);
      const label = autoRow('headerLabel', labelName, {
        text: target.nameJa || english,
      }, {
        ...target, level: headerLevel + 1, nsPrefixOverride: 'intramartx',
      });
      label._insideRepeat = true;
      label._repeatIndex = i;
      insertions.push(label);
    });
    rows.splice(headerIdx >= 0 ? headerEnd : i + 1, 0, ...insertions);
  }
}

/**
 * grid 配下を Maskat の標準構造に揃える。
 * - 既存の cell / sanitizeCell / iconCell（とその子树）を <row> 配下へ移す
 * - structure → view → row を grid 直下に自動挿入し、model.store に自動 store 名を設定する
 * 自動挿入行は widget 一覧には戻さず、生成時だけ rows に現れる。
 */
function ensureGridStructure(rows, spec) {
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i].tag !== 'grid') continue;
    const gridLevel = levelOf(rows[i].level);
    const childLevel = gridLevel + 1;
    let end = i + 1;
    while (end < rows.length && levelOf(rows[end].level) > gridLevel) end += 1;

    const kept = [];
    const moved = [];
    for (let k = i + 1; k < end; k += 1) {
      const level = levelOf(rows[k].level);
      // 旧数据に残る自動構造ノードは破棄して作り直す
      if (level === childLevel && GRID_AUTO_TAGS.has(rows[k].tag)) {
        let subEnd = k + 1;
        while (subEnd < end && levelOf(rows[subEnd].level) > childLevel) subEnd += 1;
        k = subEnd - 1;
        continue;
      }
      if (level === childLevel && CELL_TAGS.has(rows[k].tag)) {
        let subEnd = k + 1;
        while (subEnd < end && levelOf(rows[subEnd].level) > childLevel) subEnd += 1;
        moved.push(...rows.slice(k, subEnd).map((r) => ({ ...r, level: levelOf(r.level) + 3 })));
        k = subEnd - 1;
        continue;
      }
      kept.push(rows[k]);
    }

    const grid = rows[i];
    const base = { ...grid, auto: true, valid: true };
    const structure = autoRow('structure', '', {}, { ...base, level: childLevel });
    const view = autoRow('view', '', {}, { ...base, level: childLevel + 1 });
    const row = autoRow('row', '', {}, { ...base, level: childLevel + 2 });
    const model = autoRow('model', '', { store: storeNameOf(grid, spec) }, {
      ...base, level: childLevel,
    });
    rows.splice(i + 1, end - i - 1, ...kept, structure, view, row, ...moved, model);
  }
}

/**
 * widget 名前缀：唯一权威是 spec 里该 widget 的 prefix 字段（bindingConfiguration 自带）。
 * 仅当 spec 未定义该 tag / 未写 prefix 时（抽象分类键、少数结构节点），才回退到兼容用硬编码表。
 * XML name = 此前缀 + 英文名称。
 */
export function widgetNamePrefix(tag, spec) {
  const def = spec?.widgets?.[tag];
  // prefix 来自 spec；namePrefix 供前端用 options 构造的轻量 spec 回传时兼容
  const fromSpec = str(def?.prefix || def?.namePrefix).trim();
  if (fromSpec) return fromSpec;
  const map = DEFAULT_NAME_PREFIXES;
  return map[tag] || map[def?.widget] || 'wdg';
}

/** 新建一行的默认名称：spec prefix + 3 位序号 */
export function defaultWidgetName(tag, seq = 1, spec) {
  return `${widgetNamePrefix(tag, spec)}${String(seq).padStart(3, '0')}`;
}

/** 从完整 widget name 中剥掉分类前缀，得到表格「英」列显示的英文名称 */
export function englishNameOf(name, prefix) {
  const raw = str(name).trim();
  const p = str(prefix).trim();
  if (p && raw.toLowerCase().startsWith(p.toLowerCase())) {
    const rest = raw.slice(p.length);
    return rest || raw;
  }
  return raw;
}

/** 英文名称补齐分类前缀；已带前缀时不重复添加 */
export function withNamePrefix(prefix, englishName) {
  const p = str(prefix).trim();
  const e = str(englishName).trim();
  if (!p) return e;
  if (!e) return p;
  if (e.toLowerCase().startsWith(p.toLowerCase())) return e;
  return `${p}${e}`;
}

/**
 * 供前端下拉使用：spec 中定义的全部 widget（含无 top/left 的内部结构节点）。
 * positionable 仅作标记：为 false 时 XML 不补 top/left 坐标，其余规则与可定位 widget 一致。
 */
export function pagegenOptions(spec) {
  return Object.values(spec?.widgets || {}).map((def) => {
    const tag = def.tag;
    return {
      tag,
      nsPrefix: def.nsPrefix || '',
      nsUri: def.nsUri || '',
      className: def.className,
      positionable: Boolean(def.positionable),
      hasMaxlength: def.attributeNames.includes('maxlength'),
      // 每个 widget 可编辑的属性完全由 Maskat spec 决定
      attributes: [...(def.attributeNames || [])],
      namePrefix: widgetNamePrefix(tag, spec),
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
    // spec 中定义的 widget 均有效；无 top/left 的内部结构节点不生成坐标属性
    valid: Boolean(def),
  };
}

/** 是否允许直接嵌套：完全由 Maskat spec 的 children 决定（'*' 表示任意子 widget） */
export function allowsNest(spec, parentTag, childTag) {
  const children = spec?.widgets?.[parentTag]?.children || [];
  return children.includes('*') || children.includes(childTag);
}

/**
 * 属性生成契约（本版需求）：
 *   - widget 一覧で明示設定した属性 → 必ず生成
 *   - spec の required 属性 → 必ず生成
 *   - spec の defaultValue だけが理由の属性 → 生成しない（旧版の自動填充を廃止）
 *   - 下記の固定属性 → 種別・配置ごとに必ず生成（値も固定、spec の属性表に無いキーも許可）
 */
function forcedAttrs(row, node, spec, ctx, siblingIndex) {
  const f = {};
  const tag = row.tag;
  const inHeader = node.ancestors.includes('header');
  const inRowPanel = node.ancestors.includes('rowPanel');
  const english = englishNameOf(row.name, widgetNamePrefix(tag, spec)) || row.name;

  if (tag === 'label') f.cssClass = 'inputLabelOption';
  if (tag === 'filteringSelect') f.store = storeNameOf(row, spec);
  if (tag === 'textBox') f.onEdit = `${ctx.layoutPath}.${row.name}.onEdit`;
  if (tag === 'numberTextBox') f.constraints = "{pattern:'#,###,###,###,##0.#####'}";
  if (tag === 'dateTextBox') f.constraints = "{datePattern:'yyyy/MM/dd'}";
  if (tag === 'cell' || tag === 'sanitizeCell') f.field = english;
  if (tag === 'hiddenButton') {
    f.top = '0'; f.left = '0'; f.label = '----'; f.showLabel = 'false';
  }

  // <intramartx:header> / <intramartx:rowPanel> 配下の widget
  if (inHeader || inRowPanel) {
    f.field = english;
    f.fieldGroup = english;
  }
  if (inHeader) {
    f.sortOrder = 'asc';
    f.sortable = 'true';
    if (row.attrs?.text === undefined) f.text = row.nameJa || english;
  }
  if (inRowPanel) {
    f.readOnly = 'false';
    f.sequence = String(siblingIndex);
  }
  return f;
}

/** 「属性が必ず存在しなければならない」キー集合（値は明示設定 / 幾何 / 既定値から取る） */
function mustHaveKeys(row) {
  const s = new Set();
  const add = (...ks) => ks.forEach((k) => s.add(k));
  switch (row.tag) {
    case 'label': add('top', 'left', 'width', 'name', 'text'); break;
    case 'textBox': add('top', 'left', 'width', 'height', 'name', 'tabIndex', 'maxlength'); break;
    case 'numberTextBox':
    case 'dateTextBox': add('tabIndex', 'maxlength'); break;
    case 'cell':
    case 'sanitizeCell': add('field'); break;
    case 'hiddenButton': add('top', 'left', 'label', 'showLabel'); break;
    default: break;
  }
  return s;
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
    // ancestors は header / rowPanel 配下判定用（固定属性の注入に使う）
    const node = { row, level: row.level, children: [], index: i, ancestors: [] };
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
    if (parent) {
      node.ancestors = [...(parent.ancestors || []), parent.row.tag];
      parent.children.push(node);
    } else roots.push(node);
    stack.push(node);
  });
  return roots;
}

/**
 * 生成 widget XML；有子 widget 时输出开始/结束标签，否则自闭合。
 * 属性契约：用户显式设定 / spec required / 硬性必生成属性 ＞ 几何兜底。
 * spec 的 defaultValue 不再自动填充（「有 defaultValue 的属性不需生成」）。
 */
function renderNode(node, spec, usedNs, indent, warnings, siblingIndex, ctx) {
  const row = node.row;
  const def = spec.widgets[row.tag];
  const g = geometry(row, siblingIndex, node.level, spec);
  const allowed = def.attributeNames || [];
  const forced = forcedAttrs(row, node, spec, ctx, siblingIndex);
  const must = mustHaveKeys(row);
  const required = allowed.filter((k) => def.attributes?.[k]?.required);
  // 用户显式设定只接受 spec 声明过的键；硬性规则键（fieldGroup / sequence 等）由 forced 单独放行
  const explicit = Object.keys(row.attrs || {}).filter((k) => allowed.includes(k));
  const keys = new Set([...explicit, ...required, ...must, ...Object.keys(forced)]);
  // widget の name は常に必須（itemFileWriteStore / cell など required が空の widget も含む）
  if (row.name) keys.add('name');
  const english = englishNameOf(row.name, widgetNamePrefix(row.tag, spec)) || row.name;

  const values = new Map();
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(forced, k)) { values.set(k, String(forced[k])); continue; }
    if (Object.prototype.hasOwnProperty.call(row.attrs || {}, k)) { values.set(k, String(row.attrs[k])); continue; }
    if (k === 'name') { if (row.name) values.set(k, row.name); continue; }
    if (['top', 'left', 'width', 'height'].includes(k)) { values.set(k, g[k] || ''); continue; }
    if (k === 'maxlength') { values.set(k, row.maxlength || ''); continue; }
    if (k === 'tabIndex') { values.set(k, '0'); continue; }
    if (k === 'text') { values.set(k, row.nameJa || english); continue; }
    if (k === 'field' || k === 'fieldGroup') { values.set(k, english); continue; }
    values.set(k, '');
  }
  if (row.maxlength && !allowed.includes('maxlength') && !values.has('maxlength')) {
    warnings.push(`${row.name}: <${row.tag}> 的 spec 不支持 maxlength，已忽略字数 ${row.maxlength}`);
  }
  // 固定顺序：name / top / left / width / height 在前，其余按 spec 声明顺序，最后是硬性新增键
  const head = ['name', 'top', 'left', 'width', 'height'];
  const order = [
    ...head.filter((k) => values.has(k)),
    ...allowed.filter((k) => !head.includes(k) && values.has(k)),
    ...[...values.keys()].filter((k) => !head.includes(k) && !allowed.includes(k)),
  ];
  const attrs = order.map((k) => [k, values.get(k)]);
  // panelRepeatContainer 配下の widget は spec の所属に関わらず intramartx で出力する
  const basePrefix = def.nsPrefix || spec.namespace?.prefix || 'intramart';
  const prefix = row.nsPrefixOverride || basePrefix;
  const overridden = Boolean(row.nsPrefixOverride && row.nsPrefixOverride !== basePrefix);
  const uri = overridden
    ? (spec.namespaces?.find((n) => n.prefix === prefix)?.uri || '')
    : (row.nsUriOverride || def.nsUri
      || spec.namespaces?.find((n) => n.prefix === prefix)?.uri || '');
  usedNs.set(prefix, uri);
  const attrText = attrs.map(([k, v]) => `${k}="${xmlEscape(v)}"`).join(' ');
  const open = `${indent}<${prefix}:${row.tag}${attrText ? ` ${attrText}` : ''}`;
  if (!node.children.length) return `${open}/>`;
  return [
    `${open}>`,
    ...node.children.map((child, i) => renderNode(child, spec, usedNs, `${indent}  `, warnings, i, ctx)),
    `${indent}</${prefix}:${row.tag}>`,
  ].join('\n');
}

/**
 * 生成页面 XML。
 * @returns {{xml:string, warnings:string[], errors:string[], layoutName:string}}
 */
export function generatePageXml(input, spec) {
  const header = normalizeHeader(input?.header);
  // 生成専用ノード（grid 構造 / repeat 構造）を補完した spec を、正規化・検証・注入・描画で共通利用する
  const renderSpec = effectiveSpec(spec);
  const rows = (Array.isArray(input?.widgets) ? input.widgets : [])
    .map((w, i) => normalizeWidgetRow(w, renderSpec, i))
    .filter((w) => w.tag);
  const warnings = [];
  const errors = [];

  // panelRepeatContainer 配下の構造を補完してから自動生成物を展開する
  ensureRepeatRowPanel(rows);
  markRepeatContext(rows);
  injectRepeatHeaderLabels(rows, renderSpec);

  for (const key of ['applicationId', 'moduleId', 'usecaseId', 'featureId']) {
    if (!header[key]) errors.push(`${key} 不能为空`);
  }
  if (!header.screenName) errors.push('画面名称不能为空');
  const known = new Set(Object.keys(renderSpec.widgets || {}));
  rows.forEach((row, i) => {
    if (!row.name) errors.push(`第 ${i + 1} 行：name 不能为空`);
    if (!known.has(row.tag)) errors.push(`第 ${i + 1} 行：<${row.tag}> 不在 spec 标签中`);
  });
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.name)) warnings.push(`widget name 重复：${row.name}`);
    seen.add(row.name);
  }

  // grid の cell を row 配下へ移し、pager / store / model / structure / view / row を補完する
  ensureGridStructure(rows, renderSpec);
  markRepeatContext(rows);

  const layoutName = ['applicationId', 'moduleId', 'usecaseId', 'featureId']
    .map((k) => header[k]).join('_');
  // textBox.onEdit などの固定値に使う 4ID のドット連結
  const ctx = { layoutPath: ['applicationId', 'moduleId', 'usecaseId', 'featureId']
    .map((k) => header[k]).join('.') };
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
  const roots = buildTree(expandAutoWidgets(rows, renderSpec).filter((r) => r.valid), renderSpec, warnings);
  roots.forEach((node) => body.push(renderNode(node, renderSpec, usedNs, bodyIndent, warnings, 0, ctx)));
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
