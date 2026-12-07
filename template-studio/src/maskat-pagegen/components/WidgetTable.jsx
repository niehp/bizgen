/** widget 行：日英名称 / 大纲树 / 容器折叠 / 固定表头滚动 / 类型模糊检索 / 上下移动与拖拽。 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  allowsNest, englishNameOf, widgetNamePrefix, withNamePrefix,
} from '../../../shared/pagegen.js';
import { translateJaName } from '../../../shared/name-dict.js';

const uid = () => `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const levelOf = (w) => {
  const n = Number(w?.level);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};
/** 同层粗边框按层级循环取色，层数不限 */
const SIBLING_COLORS = ['blue', 'amber', 'green', 'red', 'purple', 'teal'];

/** 复制名：剥掉旧的数字/コピー后缀，从 _2 开始找全局未占用的名字 */
function copiedName(name, used) {
  const raw = String(name || '').trim();
  const base = raw.replace(/_copy(?:_\d+)?$/i, '').replace(/_\d+$/i, '') || 'wdg';
  let n = 2;
  let candidate = `${base}_${n}`;
  while (used.has(candidate)) {
    n += 1;
    candidate = `${base}_${n}`;
  }
  used.add(candidate);
  return candidate;
}

/** 模糊匹配：子序列命中即可，连续命中得分更低；用于逐行 widget 类型过滤 */
function fuzzyScore(value, query) {
  const text = String(value || '').toLowerCase();
  const needle = query.trim().toLowerCase();
  if (!needle) return 0;
  let cursor = 0;
  let score = 0;
  for (const ch of needle) {
    if (ch === ' ') continue;
    const pos = text.indexOf(ch, cursor);
    if (pos < 0) return -1;
    score += pos - cursor;
    cursor = pos + 1;
  }
  return score;
}

/** 每行独立的 widget 类型选择器：点击后弹出搜索框，可模糊检索 spec widget */
function SearchableSelect({ value, options, onChange, title }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState({ left: 0, top: 0, width: 260 });
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const inputRef = useRef(null);
  const popRef = useRef(null);

  const matches = useMemo(() => options
    .map((o) => ({
      option: o,
      score: Math.min(
        ...[o.tag, o.nsPrefix, o.className].map((v) => {
          const s = fuzzyScore(v, query);
          return s < 0 ? 9999 : s;
        }),
      ),
    }))
    .filter((x) => x.score < 9999)
    .sort((a, b) => a.score - b.score || a.option.tag.localeCompare(b.option.tag))
    .slice(0, 200)
    .map((x) => x.option), [options, query]);
  const current = options.find((o) => o.tag === value);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    // only close on scrolls OUTSIDE the popup; scrolling the option list itself must keep it open
    const onScroll = (e) => {
      if (popRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const openPopup = () => {
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.max(r.width, 280);
    const top = r.bottom + 300 > window.innerHeight ? Math.max(4, r.top - 300) : r.bottom + 4;
    setPlace({ left: Math.min(r.left, window.innerWidth - width - 8), top, width });
    setQuery('');
    setActive(0);
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };
  const choose = (option) => {
    onChange(option.tag);
    setOpen(false);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, matches.length - 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); return; }
    if (e.key === 'Enter' && matches[active]) { e.preventDefault(); choose(matches[active]); }
  };

  return (
    <div className="pg-combo" ref={rootRef}>
      <button type="button" ref={buttonRef} className="pg-select pg-combo-btn" title={title}
        onClick={() => (open ? setOpen(false) : openPopup())}>
        <span className="mono">{value}</span>
        {current?.nsPrefix ? <em>({current.nsPrefix})</em> : null}
        <span className="pg-combo-caret">▾</span>
      </button>
      {open && (
        <div className="pg-combo-pop" ref={popRef} style={{ left: place.left, top: place.top, width: place.width }}>
          <input ref={inputRef} className="pg-input pg-combo-search" value={query}
            placeholder="模糊检索 widget 类型…" aria-label="模糊检索 widget 类型"
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown} />
          <div className="pg-combo-list">
            {matches.map((o, i) => (
              <button type="button" key={o.tag}
                className={`pg-combo-option${i === active ? ' is-active' : ''}${o.tag === value ? ' is-current' : ''}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => { e.preventDefault(); choose(o); }}>
                <span className="mono">{o.tag}</span>
                <span className="pg-combo-ns">{o.nsPrefix}</span>
              </button>
            ))}
            {!matches.length && <div className="pg-combo-empty">没有匹配的 widget 类型</div>}
          </div>
        </div>
      )}
    </div>
  );
}

/** 层级徽章：色块按层级循环取色，树形 └ 缩进表示深度（层数不限） */
const levelLabel = (lv) => (lv === 0 ? '·0' : `${'└'.repeat(lv)}${lv}`);

/** 层级徽章 + 浮层选择：替代原生 select，列宽紧凑且颜色与同层粗边框联动 */
function LevelBadge({ value, levels, isDisabled, onChange, title }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ left: 0, top: 0 });
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const popRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    const onScroll = (e) => { if (popRef.current?.contains(e.target)) return; setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openPopup = () => {
    const r = buttonRef.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.max(r.width, 96);
    const top = r.bottom + 240 > window.innerHeight ? Math.max(4, r.top - 240) : r.bottom + 4;
    setPlace({ left: Math.min(r.left, window.innerWidth - width - 8), top });
    setOpen(true);
  };
  const choose = (lv) => { onChange(lv); setOpen(false); };

  return (
    <div className="pg-level" ref={rootRef}>
      <button type="button" ref={buttonRef} className="pg-level-btn"
        title={title || '点击选择层级'}
        onClick={() => (open ? setOpen(false) : openPopup())}>
        <i className="pg-level-dot" />
        <span className="mono pg-level-text">{levelLabel(value)}</span>
        <span className="pg-level-caret">▾</span>
      </button>
      {open && (
        <div className="pg-level-pop" ref={popRef} style={{ left: place.left, top: place.top }}>
          {levels.map((lv) => (
            <button type="button" key={lv}
              className={`pg-level-opt${lv === value ? ' is-current' : ''}`}
              style={{ '--pg-sibling-color': `var(--pg-line-${lv % SIBLING_COLORS.length})` }}
              disabled={Boolean(isDisabled?.(lv))}
              onMouseDown={(e) => { e.preventDefault(); choose(lv); }}>
              <i className="pg-level-dot" />
              <span className="mono">{levelLabel(lv)}</span>
              {lv === 0 ? <span className="pg-level-hint">顶层</span> : null}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const clampBody = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));

export default function WidgetTable({ widgets, options, nestRules, dict, onChange, focus, bodyHeight, onBodyHeightChange }) {
  const [showHidden, setShowHidden] = useState(false);
  const [expandedUid, setExpandedUid] = useState('');
  const [selectedUid, setSelectedUid] = useState('');
  // 多选：checkedUids 与「单击聚焦行 selectedUid」互不干扰；Shift 点击按可见行范围勾选
  const [checkedUids, setCheckedUids] = useState(() => new Set());
  const [bulkLevel, setBulkLevel] = useState(1);
  const lastCheckRef = useRef(-1);
  const [collapsedUids, setCollapsedUids] = useState(() => new Set());
  const [dragUid, setDragUid] = useState('');
  const [dropHint, setDropHint] = useState(null);
  const [outlineMenu, setOutlineMenu] = useState(null);
  const collapseTouched = useRef(false);
  const tableRef = useRef(null);
  const bodyRef = useRef(null);
  const byTag = Object.fromEntries((options || []).map((o) => [o.tag, o]));
  const dictCount = Object.keys(dict || {}).length;
  const specLike = useMemo(() => ({
    widgets: Object.fromEntries(Object.entries(nestRules || {})
      .map(([tag, children]) => [tag, { children }])),
  }), [nestRules]);

  const isContainer = (index) => levelOf(widgets[index + 1]) > levelOf(widgets[index]);

  // 折叠状态：折叠任一祖先都要隐藏整棵子树，但仍完整参与 XML 生成
  // underRepeatRow：rowPanel（以及会被自动生成 rowPanel 的 panelRepeatContainer）配下の行は
  // dialog / From/To を表示しない。生成側でも同じスコープでフラグを無視する。
  const { hiddenByCollapse, ancestorsOf, underRepeatRow } = useMemo(() => {
    const hiddenSet = new Set();
    const repeatSet = new Set();
    const ancestors = new Map();
    const stack = [];
    widgets.forEach((w) => {
      const level = levelOf(w);
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      const ancestorRows = stack.map((s) => ({ uid: s.uid, tag: s.tag }));
      ancestors.set(w.uid, ancestorRows.map((a) => a.uid));
      if (ancestorRows.some((a) => collapsedUids.has(a.uid))) hiddenSet.add(w.uid);
      if (ancestorRows.some((a) => a.tag === 'rowPanel' || a.tag === 'panelRepeatContainer')) {
        repeatSet.add(w.uid);
      }
      stack.push({ uid: w.uid, level, tag: w.tag });
    });
    return { hiddenByCollapse: hiddenSet, ancestorsOf: ancestors, underRepeatRow: repeatSet };
  }, [widgets, collapsedUids]);

  // 初始状态默认折叠所有容器组；用户手动操作后不再自动改动其折叠选择
  useEffect(() => {
    if (collapseTouched.current) return;
    setCollapsedUids(new Set(widgets.filter((_, i) => isContainer(i)).map((w) => w.uid)));
  }, [widgets]); // eslint-disable-line react-hooks/exhaustive-deps

  // Outline 右键菜单：点击别处 / 滚动 / Esc 关闭
  useEffect(() => {
    if (!outlineMenu) return undefined;
    const close = () => setOutlineMenu(null);
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('mousedown', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [outlineMenu]);

  const outline = useMemo(() => {
    const roots = [];
    const stack = [];
    widgets.forEach((w, index) => {
      const node = { w, index, children: [] };
      while (stack.length && stack[stack.length - 1].level >= levelOf(w)) stack.pop();
      if (stack.length) stack[stack.length - 1].node.children.push(node);
      else roots.push(node);
      stack.push({ level: levelOf(w), node });
    });
    return roots;
  }, [widgets]);

  const visible = widgets.map((w, index) => ({ w, index }))
    .filter(({ w }) => (showHidden || !w.hidden) && !hiddenByCollapse.has(w.uid));

  const setRow = (rowUid, patch) => onChange(widgets.map((w) => (w.uid === rowUid ? { ...w, ...patch } : w)));

  // ---- 多选：Shift 范围按「可见行」计算，符合用户屏幕上看到的范围 ----
  const toggleCheck = (index, shiftKey) => {
    const target = widgets[index];
    if (!target) return;
    if (shiftKey && lastCheckRef.current >= 0) {
      const vis = visible.findIndex((v) => v.w.uid === target.uid);
      const anchorRow = widgets[lastCheckRef.current];
      const anchor = visible.findIndex((v) => v.w.uid === anchorRow?.uid);
      if (vis >= 0 && anchor >= 0) {
        const [a, b] = [Math.min(vis, anchor), Math.max(vis, anchor)];
        const ids = visible.slice(a, b + 1).map((v) => v.w.uid);
        setCheckedUids((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.add(id));
          return next;
        });
        lastCheckRef.current = index;
        return;
      }
    }
    setCheckedUids((prev) => {
      const next = new Set(prev);
      if (next.has(target.uid)) next.delete(target.uid);
      else next.add(target.uid);
      return next;
    });
    lastCheckRef.current = index;
  };
  const selectAll = () => setCheckedUids(new Set(widgets.map((w) => w.uid)));
  const invertSelect = () => setCheckedUids((prev) => new Set(
    widgets.map((w) => w.uid).filter((u) => !prev.has(u))));
  const clearCheck = () => { setCheckedUids(new Set()); lastCheckRef.current = -1; };

  /** 幅 / tabIndex 等列直接写 attrs；清空即删除该属性，交回生成侧的几何默认值 */
  const setAttr = (rowUid, key, value) => {
    const text = String(value ?? '').trim();
    onChange(widgets.map((w) => {
      if (w.uid !== rowUid) return w;
      const attrs = { ...(w.attrs || {}) };
      if (text === '') delete attrs[key];
      else attrs[key] = text;
      return { ...w, attrs };
    }));
  };

  // 日文名変更 → 词典最长匹配 → PascalCase；未命中时「英文名 = 日文名」（契约要求）
  // XML の name は「widget 種別のprefix + 英語名」なので、ここで prefix を付与する。
  const setJaName = (rowUid, value) => {
    const row = widgets.find((w) => w.uid === rowUid);
    const prefix = byTag[row?.tag]?.namePrefix || widgetNamePrefix(row?.tag);
    const translated = translateJaName(value, dict) || value;
    setRow(rowUid, { nameJa: value, name: withNamePrefix(prefix, translated) });
  };

  /** [start, end) 覆盖当前行及其所有后代 */
  const blockRange = (index) => {
    const base = levelOf(widgets[index]);
    let end = index + 1;
    while (end < widgets.length && levelOf(widgets[end]) > base) end += 1;
    return [index, end];
  };
  const prevSibling = (index) => {
    const base = levelOf(widgets[index]);
    for (let i = index - 1; i >= 0; i -= 1) {
      const level = levelOf(widgets[i]);
      if (level < base) return -1;
      if (level === base) return i;
    }
    return -1;
  };
  const nextSibling = (index) => {
    const [, end] = blockRange(index);
    if (end >= widgets.length) return -1;
    return levelOf(widgets[end]) === levelOf(widgets[index]) ? end : -1;
  };
  const moveUp = (index) => {
    const prev = prevSibling(index);
    if (prev < 0) return;
    const [start, end] = blockRange(index);
    const next = [...widgets];
    const block = next.splice(start, end - start);
    next.splice(prev, 0, ...block);
    onChange(next);
  };
  const moveDown = (index) => {
    const sibling = nextSibling(index);
    if (sibling < 0) return;
    const [start, end] = blockRange(index);
    const [, siblingEnd] = blockRange(sibling);
    const next = [...widgets];
    const block = next.splice(start, end - start);
    next.splice(siblingEnd - block.length, 0, ...block);
    onChange(next);
  };

  const subtree = (index) => widgets.slice(...blockRange(index));
  const insertAt = (index, rows) => {
    const next = [...widgets];
    next.splice(index, 0, ...rows);
    onChange(next);
  };
  const newRow = (level = 0, preferredTag = '') => {
    const first = preferredTag && byTag[preferredTag]
      ? preferredTag
      : ((options || []).some((o) => o.tag === 'textBox')
        ? 'textBox' : (options?.[0]?.tag || 'textBox'));
    const opt = byTag[first] || {};
    const prefix = opt.namePrefix || 'wdg';
    const used = new Set(widgets.map((w) => String(w.name || '')));
    let n = 1;
    while (used.has(`${prefix}${String(n).padStart(3, '0')}`)) n += 1;
    return {
      uid: uid(),
      tag: first,
      level,
      hidden: false,
      attrs: {},
      nameJa: '',
      name: `${prefix}${String(n).padStart(3, '0')}`,
      maxlength: '',
    };
  };
  // 层级只能设为 spec.children 允许的值；非法层级在生成侧也会再次兜底降级
  const levelAllowed = (index, level) => {
    if (level === 0) return true;
    for (let i = index - 1; i >= 0; i -= 1) {
      const parentLevel = levelOf(widgets[i]);
      if (parentLevel < level) {
        return parentLevel === level - 1 && allowsNest(specLike, widgets[i].tag, widgets[index].tag);
      }
    }
    return false;
  };

  /**
   * 批量改层级。两种语义：
   * - 层级 ±1（delta）：勾选块连同子树整体平移，保持内部相对层级。
   * - 设为指定层级（set）：块内「勾选行」直接落到目标层级（全选时所有行同层）；
   *   块内未勾选行按父块 delta 平移，仍跟随父节点。
   * 父子同时勾选时只从顶层块出发，避免子树被处理两次。
   * 层级不设上限（仅钳制为非负整数）；非法嵌套交由生成侧 buildTree 降级并告警。
   */
  const applyBulkLevel = (mode, value) => {
    if (!checkedUids.size) return 0;
    const next = [...widgets];
    const clampLevel = (n) => Math.max(0, Math.round(Number(n) || 0));
    const targetOf = (base) => clampLevel(mode === 'delta' ? base + value : value);
    const touched = new Set();
    const blockEnd = (i) => {
      const base = levelOf(widgets[i]);
      let end = i + 1;
      while (end < widgets.length && levelOf(widgets[end]) > base) end += 1;
      return end;
    };
    const ancestorChecked = (i) => {
      const base = levelOf(widgets[i]);
      for (let j = i - 1; j >= 0; j -= 1) {
        if (levelOf(widgets[j]) < base) return checkedUids.has(widgets[j].uid);
      }
      return false;
    };

    widgets.forEach((w, i) => {
      if (!checkedUids.has(w.uid) || ancestorChecked(i)) return;
      const base = levelOf(w);
      const delta = targetOf(base) - base;
      const end = blockEnd(i);
      for (let k = i; k < end; k += 1) {
        if (touched.has(widgets[k].uid)) continue;
        const picked = checkedUids.has(widgets[k].uid);
        const newLevel = mode === 'set' && picked
          ? targetOf(base)
          : clampLevel(levelOf(next[k]) + delta);
        if (newLevel === levelOf(next[k])) continue;
        next[k] = { ...next[k], level: newLevel };
        touched.add(widgets[k].uid);
      }
    });

    if (touched.size) onChange(next);
    return touched.size;
  };

  // 属性集合完全来自 spec：name / maxlength / width / tabIndex 已有独立列，属性面板展示其余属性
  const attrFields = (opt) => (opt?.attributes || [])
    .filter((a) => !['name', 'maxlength', 'width', 'tabIndex'].includes(a));
  const hasAttr = (opt, key) => (opt?.attributes || []).includes(key);

  const toggleCollapse = (rowUid) => {
    collapseTouched.current = true;
    setCollapsedUids((prev) => {
      const next = new Set(prev);
      if (next.has(rowUid)) next.delete(rowUid); else next.add(rowUid);
      return next;
    });
  };
  // 大纲点击：选中、展开全部祖先、必要时显示隐藏行，再滚动到对应表行
  const focusRow = (rowUid, index) => {
    setSelectedUid(rowUid);
    collapseTouched.current = true;
    setCollapsedUids((prev) => {
      const next = new Set(prev);
      for (const ancestor of ancestorsOf.get(rowUid) || []) next.delete(ancestor);
      return next;
    });
    if (widgets[index]?.hidden) setShowHidden(true);
    setTimeout(() => {
      tableRef.current?.querySelector(`[data-uid="${rowUid}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 80);
  };
  const expandAll = () => { collapseTouched.current = true; setCollapsedUids(new Set()); };
  const collapseAll = () => {
    collapseTouched.current = true;
    setCollapsedUids(new Set(widgets.filter((_, i) => isContainer(i)).map((w) => w.uid)));
  };

  // 拖拽：整棵子树跟随；层级对齐目标行，spec 不允许该父节点时回退顶层
  const dropOn = (targetIndex, position) => {
    if (!dragUid) return;
    const sourceIndex = widgets.findIndex((w) => w.uid === dragUid);
    if (sourceIndex < 0) return;
    const [start, end] = blockRange(sourceIndex);
    if (targetIndex >= start && targetIndex < end) { setDragUid(''); setDropHint(null); return; }

    const block = widgets.slice(start, end);
    const targetLevel = levelOf(widgets[targetIndex]);
    let shift = targetLevel - levelOf(block[0]);
    const minLevel = Math.min(...block.map(levelOf));
    if (minLevel + shift < 0) shift = -minLevel;

    if (shift > 0) {
      let parent = null;
      for (let i = targetIndex - 1; i >= 0; i -= 1) {
        const level = levelOf(widgets[i]);
        if (level < targetLevel) {
          if (level === targetLevel - 1) parent = widgets[i];
          break;
        }
      }
      if (!parent || !allowsNest(specLike, parent.tag, block[0].tag)) shift = -levelOf(block[0]);
    }

    let dest = position === 'before' ? targetIndex : blockRange(targetIndex)[1];
    const moved = block.map((w) => ({ ...w, level: Math.max(0, levelOf(w) + shift) }));
    if (dest > start) dest -= block.length;
    const next = [...widgets];
    next.splice(start, block.length);
    next.splice(dest, 0, ...moved);
    onChange(next);
    setSelectedUid(block[0].uid);
    setDragUid('');
    setDropHint(null);
  };

  /** container 追加时优先取 spec.children 里第一个可定位子 widget */
  const preferredChildTag = (parentTag) => {
    const children = nestRules?.[parentTag] || [];
    const found = children.find((tag) => tag !== '*' && byTag[tag]);
    return found || 'textBox';
  };

  const openOutlineMenu = (e, w, index) => {
    e.preventDefault();
    setSelectedUid(w.uid);
    setOutlineMenu({
      index,
      x: Math.min(e.clientX, window.innerWidth - 188),
      // 菜单最多 3 项（删除/追加/折叠展开），据此钳制避免超出视口下沿
      y: Math.min(e.clientY, window.innerHeight - 130),
    });
  };

  const renderOutline = (nodes, depth = 0) => nodes.map(({ w, index, children }) => {
    const container = isContainer(index);
    const collapsed = collapsedUids.has(w.uid);
    return (
      <Fragment key={w.uid}>
        <div className={`pg-outline-item${selectedUid === w.uid ? ' is-selected' : ''}`}
          style={{ paddingLeft: 6 + depth * 12 }} onClick={() => focusRow(w.uid, index)}
          onContextMenu={(e) => openOutlineMenu(e, w, index)}
          title={`${w.tag} · ${w.nameJa ? `${w.nameJa} / ` : ''}${w.name}（单击定位${container ? ' · ▸/▾ 折叠展开子树' : ''} · 右击删除/追加${container ? '/折叠展开' : ''}）`}>
          {container ? (
            <button type="button" className="pg-outline-toggle"
              title={collapsed ? '展开子 widget' : '折叠子 widget'}
              onClick={(e) => { e.stopPropagation(); toggleCollapse(w.uid); }}>
              {collapsed ? '▸' : '▾'}
            </button>
          ) : <span className="pg-outline-dot" />}
          <span className="pg-outline-tag mono">{w.tag}</span>
          <span className="pg-outline-name mono">{w.nameJa || w.name}</span>
          {w.hidden ? <span className="pg-hidden-tag">隐</span> : null}
        </div>
        {/* 大纲与表格共用 collapsedUids：折叠后子树节点在两处同时隐藏，XML 不受影响 */}
        {children.length > 0 && !collapsed ? renderOutline(children, depth + 1) : null}
      </Fragment>
    );
  });

  const hiddenCount = widgets.filter((w) => w.hidden).length;

  // body 高度拖拽（专注模式下 body 吃满，禁用拖拽）
  const startBodyResize = (e) => {
    if (focus) return;
    e.preventDefault();
    const startY = e.clientY;
    const startH = bodyHeight || bodyRef.current?.getBoundingClientRect().height || 440;
    const move = (ev) => onBodyHeightChange?.(clampBody(startH + ev.clientY - startY, 160, 1200));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.userSelect = '';
    };
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // 层级下拉随数据动态扩展，不再固定 0~4
  const maxLevel = widgets.reduce((m, w) => Math.max(m, levelOf(w)), 0);
  const levelOptions = Array.from({ length: maxLevel + 2 }, (_, i) => i);
  const bulkOptions = Array.from(new Set([...levelOptions, bulkLevel])).sort((a, b) => a - b);

  return (
    <section ref={bodyRef} className={`pg-card pg-body${focus ? ' is-focus' : ''}`}
      style={!focus && bodyHeight ? { height: bodyHeight, flex: 'none' } : undefined}>
      <div className="pg-card-head">
        <div>
          <h2>body · widget 列表</h2>
          <p>输入日文名称自动翻译为英文（字典 {dictCount} 词 · 多文件按文件名排序，先出现的优先）· 左侧大纲定位 · 容器折叠 · 行可拖拽/上下移动 · rowPanel 配下は dialog / From/To 非表示</p>
        </div>
        <span className="pg-badge">{visible.length} / {widgets.length} 行</span>
      </div>
      <div className="pg-body-main">
        <aside className="pg-outline">
          <div className="pg-outline-head">大纲 · {widgets.length}</div>
          <div className="pg-outline-list">{renderOutline(outline)}</div>
        </aside>
        <div className="pg-table-wrap" ref={tableRef}>
          <table className="pg-table">
            <thead>
              <tr>
                <th className="pg-col-no">#</th>
                <th className="pg-col-level">层级</th>
                <th className="pg-col-ja" title="widget日文名称">日</th>
                <th className="pg-col-en" title="widget英文名称">英</th>
                <th className="pg-col-type" title="widget类型">类型</th>
                <th className="pg-col-len" title="入力桁数">桁数</th>
                <th className="pg-col-width">幅</th>
                <th className="pg-col-tab" title="tabIndex">tab</th>
                <th className="pg-col-ops">操作</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ w, index: i }, vi) => {
                const opt = byTag[w.tag];
                const level = levelOf(w);
                // 同层相邻行（按当前可见行判断）加粗分隔线，颜色按层级循环
                const nextSameLevel = Boolean(visible[vi + 1] && levelOf(visible[vi + 1].w) === level);
                const levels = levelOptions;
                // rowPanel 配下では dialog / From/To は対象外（チェックボックスを出さない）
                const inRepeatRow = underRepeatRow.has(w.uid);
                const dialogOn = inRepeatRow ? false
                  : (w.dialog === undefined ? Boolean(w.openDialog) : Boolean(w.dialog));
                const fromToOn = inRepeatRow ? false : Boolean(w.fromTo);
                const expanded = expandedUid === w.uid;
                const fields = attrFields(opt);
                const dropClass = dropHint?.uid === w.uid ? ` is-drop-${dropHint.pos}` : '';
                return (
                  <Fragment key={w.uid}>
                    <tr data-uid={w.uid} data-level={level} draggable="false"
                      data-sibling={nextSameLevel ? 'true' : undefined}
                      style={{ '--pg-sibling-color': `var(--pg-line-${level % SIBLING_COLORS.length})` }}
                      className={`${selectedUid === w.uid ? 'is-selected' : ''}${checkedUids.has(w.uid) ? ' is-checked' : ''}${dropClass}`}
                      onClick={() => setSelectedUid(w.uid)}
                      onDragOver={(e) => {
                        if (!dragUid || dragUid === w.uid) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        if (dropHint?.uid !== w.uid || dropHint?.pos !== pos) setDropHint({ uid: w.uid, pos });
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget)) setDropHint(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                        dropOn(i, pos);
                      }}>
                      <td className="pg-col-no mono">
                        <input type="checkbox" className="pg-row-check"
                          checked={checkedUids.has(w.uid)}
                          title="勾选以批量改层级（Shift 点击可范围选择）"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => toggleCheck(i, e.nativeEvent?.shiftKey)} />
                        <span className="pg-drag" draggable
                          title="拖动调整顺序（含子 widget）"
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragUid(w.uid);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', w.uid);
                          }}
                          onDragEnd={() => { setDragUid(''); setDropHint(null); }}>⋮⋮</span>
                        {isContainer(i) ? (
                          <button type="button" className="pg-outline-toggle"
                            title={collapsedUids.has(w.uid) ? '展开子 widget' : '折叠子 widget'}
                            onClick={(e) => { e.stopPropagation(); toggleCollapse(w.uid); }}>
                            {collapsedUids.has(w.uid) ? '▸' : '▾'}
                          </button>
                        ) : null}
                        {(w.hidden || /display\s*:\s*none/i.test(String(w.attrs?.cssStyle || '')))
                          ? <span className="pg-hidden-tag"
                            title={w.hidden ? '隐藏行（仍参与 XML 生成）' : '这个 contentPane 自身也是隐藏的（cssStyle=display:none）'}>隐</span>
                          : null}
                        {level > 0 ? `└${i + 1}` : i + 1}
                      </td>
                      <td className="pg-col-level">
                        <LevelBadge value={level} levels={levels}
                          isDisabled={(lv) => lv > 0 && !levelAllowed(i, lv)}
                          onChange={(lv) => setRow(w.uid, { level: lv })}
                          title={`层级 ${level} · 点击选择（spec.children が許可する親 widget のみ選択可能）`} />
                      </td>
                      <td className="pg-col-ja">
                        <input className="pg-input" value={w.nameJa || ''}
                          placeholder="例：得意先コード"
                          onChange={(e) => setJaName(w.uid, e.target.value)} />
                      </td>
                      <td className="pg-col-en">
                        <input className="pg-input mono" value={englishNameOf(w.name, opt?.namePrefix)}
                          title={`XML name = ${opt?.namePrefix || 'wdg'} + この英語名`}
                          placeholder="CustomerCode"
                          onChange={(e) => setRow(w.uid, {
                            name: withNamePrefix(opt?.namePrefix, e.target.value),
                          })} />
                      </td>
                      <td className="pg-col-type">
                        <SearchableSelect value={w.tag} options={options || []}
                          title="クリックして widget 種別を模糊検索"
                          onChange={(tag) => {
                            const o = byTag[tag] || {};
                            const oldPrefix = byTag[w.tag]?.namePrefix || widgetNamePrefix(w.tag);
                            const newPrefix = o.namePrefix || widgetNamePrefix(tag);
                            const english = englishNameOf(w.name, oldPrefix);
                            const name = w.name
                              ? withNamePrefix(newPrefix, english)
                              : `${newPrefix}${String(i + 1).padStart(3, '0')}`;
                            setRow(w.uid, {
                              tag,
                              attrs: {},
                              name,
                              maxlength: o.hasMaxlength ? w.maxlength : '',
                              dialog: !inRepeatRow && tag === 'textBox' ? dialogOn : false,
                              fromTo: !inRepeatRow && (tag === 'textBox' || tag === 'dateTextBox') ? fromToOn : false,
                            });
                          }} />
                        <div className="pg-row-flags">
                          {w.tag === 'textBox' && !inRepeatRow && (
                            <label className="pg-opendialog"
                              title="dialog=ON：自动生成 24×24 iconButton(name=widget名) 与 nameF4Text 的 readTextBox">
                              <input type="checkbox" checked={dialogOn}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRow(w.uid, { dialog: e.target.checked })} />
                              dialog
                            </label>
                          )}
                          {(w.tag === 'textBox' || w.tag === 'dateTextBox') && !inRepeatRow && (
                            <label className="pg-opendialog"
                              title="From/To=ON：原 widget 不生成，改为同类型 name+From / name+To；label 只生成一个，name=原 widget 名">
                              <input type="checkbox" checked={fromToOn}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => setRow(w.uid, { fromTo: e.target.checked })} />
                              From/To
                            </label>
                          )}
                        </div>
                      </td>
                      <td className="pg-col-len">
                        <input className="pg-input mono" type="number" min="1" max="9999"
                          disabled={!opt?.hasMaxlength}
                          title={opt?.hasMaxlength ? 'maxlength 属性（入力桁数）' : 'この widget は spec 上 maxlength 非対応'}
                          placeholder={opt?.hasMaxlength ? '' : '—'}
                          value={w.maxlength || ''}
                          onChange={(e) => setRow(w.uid, { maxlength: e.target.value })} />
                      </td>
                      <td className="pg-col-width">
                        <input className="pg-input mono" type="number" min="1" max="9999"
                          disabled={!hasAttr(opt, 'width')}
                          title={hasAttr(opt, 'width') ? 'width 属性（空欄なら自動算出）' : 'この widget は spec 上 width 非対応'}
                          placeholder={hasAttr(opt, 'width') ? '自動' : '—'}
                          value={w.attrs?.width ?? ''}
                          onChange={(e) => setAttr(w.uid, 'width', e.target.value)} />
                      </td>
                      <td className="pg-col-tab">
                        <input className="pg-input mono" type="number" min="-1" max="9999"
                          disabled={!hasAttr(opt, 'tabIndex')}
                          title={hasAttr(opt, 'tabIndex') ? 'tabIndex 属性' : 'この widget は spec 上 tabIndex 非対応'}
                          placeholder={hasAttr(opt, 'tabIndex') ? '' : '—'}
                          value={w.attrs?.tabIndex ?? ''}
                          onChange={(e) => setAttr(w.uid, 'tabIndex', e.target.value)} />
                      </td>
                      <td className="pg-col-ops">
                        <button type="button" className={`pg-mini${expanded ? ' is-on' : ''}`}
                          title={`属性（spec: ${fields.length} 项）`}
                          onClick={() => setExpandedUid(expanded ? '' : w.uid)}>⚙</button>
                        <button type="button" className="pg-mini" title="当前位置新规（同じ层级で下に挿入）"
                          onClick={() => insertAt(i + 1, [newRow(level)])}>＋</button>
                        <button type="button" className="pg-mini" title="复制此行（含子 widget，name 自动数字计数保全局唯一）"
                          onClick={() => {
                            const used = new Set(widgets.map((r) => String(r.name || '')));
                            insertAt(blockRange(i)[1], subtree(i).map((r) => ({
                              ...r,
                              uid: uid(),
                              name: copiedName(r.name, used),
                              nameJa: r.nameJa ? `${r.nameJa}コピー` : '',
                            })));
                          }}>⧉</button>
                        <button type="button" className="pg-mini" title="上移（含子 widget）"
                          disabled={prevSibling(i) < 0} onClick={() => moveUp(i)}>↑</button>
                        <button type="button" className="pg-mini" title="下移（含子 widget）"
                          disabled={nextSibling(i) < 0} onClick={() => moveDown(i)}>↓</button>
                        <button type="button" className="pg-mini pg-mini-danger" title="删除此行（含子 widget）"
                          onClick={() => {
                            const removed = new Set(subtree(i).map((r) => r.uid));
                            onChange(widgets.filter((x) => !removed.has(x.uid)));
                          }}>✕</button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="pg-attr-row">
                        <td colSpan="9">
                          <div className="pg-attr-head">
                            <strong className="mono">{w.tag}</strong>
                            <span>spec 属性（{fields.length}）</span>
                          </div>
                          <div className="pg-attr-grid">
                            {fields.map((key) => (
                              <label key={key} className="pg-field">
                                <span>{key}</span>
                                <input className="pg-input mono" value={w.attrs?.[key] ?? ''}
                                  placeholder="—"
                                  onChange={(e) => setRow(w.uid, {
                                    attrs: { ...(w.attrs || {}), [key]: e.target.value },
                                  })} />
                              </label>
                            ))}
                            {!fields.length && <span className="pg-hint">この widget は追加属性を持ちません</span>}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!visible.length && (
                <tr><td colSpan="9" className="pg-empty">widget 行がありません。下の「行を追加」から追加してください。</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="pg-table-foot">
        <button type="button" className="pg-btn" onClick={() => onChange([...widgets, newRow()])}>＋ 行を追加</button>
        <button type="button" className="pg-mini" title="勾选全部行（含隐藏行）" onClick={selectAll}>全选</button>
        <button type="button" className="pg-mini" title="反选全部行" onClick={invertSelect}>反选</button>
        <button type="button" className="pg-mini" title="展开全部容器" onClick={expandAll}>全展</button>
        <button type="button" className="pg-mini" title="折叠全部容器" onClick={collapseAll}>全折</button>
        <label className="pg-inline">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          显示隐藏行（{hiddenCount}）
        </label>
        <span className="pg-hint">⋮⋮ 拖动 / ↑↓ 移动 / ⚙ 属性 / 日文名入力で英文名自動生成 / 幅は空欄なら自動算出</span>
        {!focus && <span className="pg-hint pg-body-hint">下端 ⟷ 拖动可调整 body 高度</span>}
        {!focus && bodyHeight > 0 && (
          <button type="button" className="pg-btn" title="恢复 body 高度自适应"
            onClick={() => onBodyHeightChange?.(0)}>自适应高度</button>
        )}
      </div>
      {checkedUids.size > 0 && (
        <div className="pg-bulk-bar">
          <span className="pg-bulk-count">已选 {checkedUids.size} 行</span>
          <button type="button" className="pg-mini" title="勾选行（含子树）层级 -1"
            onClick={() => applyBulkLevel('delta', -1)}>层级 −1</button>
          <button type="button" className="pg-mini" title="勾选行（含子树）层级 +1"
            onClick={() => applyBulkLevel('delta', 1)}>层级 +1</button>
          <select className="pg-select pg-bulk-level" value={bulkLevel}
            title="目标层级"
            onChange={(e) => setBulkLevel(Number(e.target.value))}>
            {bulkOptions.map((lv) => (
              <option key={lv} value={lv}>{lv === 0 ? '顶层' : `└ ${lv}`}</option>
            ))}
          </select>
          <button type="button" className="pg-btn" title="把勾选行（含子树）整体设为该层级"
            onClick={() => applyBulkLevel('set', bulkLevel)}>应用层级</button>
          <span className="pg-hint">子树跟随 · 非法嵌套由生成侧降级告警</span>
          <button type="button" className="pg-mini" title="清空勾选" onClick={clearCheck}>清空</button>
        </div>
      )}
      {outlineMenu && widgets[outlineMenu.index] && (() => {
        const target = widgets[outlineMenu.index];
        const container = Boolean(byTag[target.tag]?.container);
        const level = levelOf(target);
        return (
          <div className="pg-outline-menu" style={{ left: outlineMenu.x, top: outlineMenu.y }}
            onMouseDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
            <div className="pg-outline-menu-title mono">{target.tag} · {target.name}</div>
            <button type="button" onClick={() => {
              const removed = new Set(subtree(outlineMenu.index).map((r) => r.uid));
              onChange(widgets.filter((x) => !removed.has(x.uid)));
              setOutlineMenu(null);
            }}>删除该widget（含子树）</button>
            <button type="button" title={container ? 'container：在该 widget 的下一层追加' : '非 container：在该 widget 的下一个位置追加'}
              onClick={() => {
                const row = container
                  ? newRow(level + 1, preferredChildTag(target.tag))
                  : newRow(level);
                insertAt(container ? outlineMenu.index + 1 : blockRange(outlineMenu.index)[1], [row]);
                setOutlineMenu(null);
              }}>
              追加widget{container ? '（下一层）' : '（下一个位置）'}
            </button>
            {container && (
              <button type="button"
                title={collapsedUids.has(target.uid) ? '展开该 container 的子 widget' : '折叠该 container 的子 widget'}
                onClick={() => { toggleCollapse(target.uid); setOutlineMenu(null); }}>
                {collapsedUids.has(target.uid) ? '展开该widget' : '折叠该widget'}
              </button>
            )}
          </div>
        );
      })()}
      {!focus && (
        <div className="pg-resize-handle" title="拖动调整 body 高度"
          onPointerDown={startBodyResize}><span /></div>
      )}
    </section>
  );
}
