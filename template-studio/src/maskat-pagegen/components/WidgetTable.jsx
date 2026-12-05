/** widget 行：日英名称 / 大纲树 / 容器折叠 / 固定表头滚动 / 类型模糊检索 / 上下移动与拖拽。 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { allowsNest } from '../../../shared/pagegen.js';
import { translateJaName } from '../../../shared/name-dict.js';

const uid = () => `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const levelOf = (w) => Number(w?.level || 0);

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
    const onScroll = () => setOpen(false);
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
        <div className="pg-combo-pop" style={{ left: place.left, top: place.top, width: place.width }}>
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

export default function WidgetTable({ widgets, options, nestRules, dict, onChange }) {
  const [showHidden, setShowHidden] = useState(false);
  const [expandedUid, setExpandedUid] = useState('');
  const [selectedUid, setSelectedUid] = useState('');
  const [collapsedUids, setCollapsedUids] = useState(() => new Set());
  const [dragUid, setDragUid] = useState('');
  const [dropHint, setDropHint] = useState(null);
  const collapseTouched = useRef(false);
  const tableRef = useRef(null);
  const byTag = Object.fromEntries((options || []).map((o) => [o.tag, o]));
  const dictCount = Object.keys(dict || {}).length;
  const specLike = useMemo(() => ({
    widgets: Object.fromEntries(Object.entries(nestRules || {})
      .map(([tag, children]) => [tag, { children }])),
  }), [nestRules]);

  const isContainer = (index) => levelOf(widgets[index + 1]) > levelOf(widgets[index]);

  // 折叠状态：折叠任一祖先都要隐藏整棵子树，但仍完整参与 XML 生成
  const { hiddenByCollapse, ancestorsOf } = useMemo(() => {
    const hiddenSet = new Set();
    const ancestors = new Map();
    const stack = [];
    widgets.forEach((w) => {
      const level = levelOf(w);
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      const ancestorUids = stack.map((s) => s.uid);
      ancestors.set(w.uid, ancestorUids);
      if (ancestorUids.some((a) => collapsedUids.has(a))) hiddenSet.add(w.uid);
      stack.push({ uid: w.uid, level });
    });
    return { hiddenByCollapse: hiddenSet, ancestorsOf: ancestors };
  }, [widgets, collapsedUids]);

  // 初始状态默认折叠所有容器组；用户手动操作后不再自动改动其折叠选择
  useEffect(() => {
    if (collapseTouched.current) return;
    setCollapsedUids(new Set(widgets.filter((_, i) => isContainer(i)).map((w) => w.uid)));
  }, [widgets]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // 日文名変更 → 词典最长匹配 → PascalCase；未命中时保留原英文名
  const setJaName = (rowUid, value) => {
    const translated = translateJaName(value, dict);
    setRow(rowUid, translated ? { nameJa: value, name: translated } : { nameJa: value });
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
  const newRow = (level = 0) => {
    const first = (options || []).some((o) => o.tag === 'textBox')
      ? 'textBox' : (options?.[0]?.tag || 'textBox');
    const opt = byTag[first] || {};
    return {
      uid: uid(),
      tag: first,
      level,
      hidden: false,
      attrs: {},
      nameJa: '',
      name: `${opt.namePrefix || 'wdg'}${String(widgets.length + 1).padStart(3, '0')}`,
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

  const renderOutline = (nodes, depth = 0) => nodes.map(({ w, index, children }) => {
    const container = isContainer(index);
    const collapsed = collapsedUids.has(w.uid);
    return (
      <Fragment key={w.uid}>
        <div className={`pg-outline-item${selectedUid === w.uid ? ' is-selected' : ''}`}
          style={{ paddingLeft: 6 + depth * 12 }} onClick={() => focusRow(w.uid, index)}
          title={`${w.tag} · ${w.nameJa ? `${w.nameJa} / ` : ''}${w.name}`}>
          {container ? (
            <button type="button" className="pg-outline-toggle"
              onClick={(e) => { e.stopPropagation(); toggleCollapse(w.uid); }}>
              {collapsed ? '▸' : '▾'}
            </button>
          ) : <span className="pg-outline-dot" />}
          <span className="pg-outline-tag mono">{w.tag}</span>
          <span className="pg-outline-name mono">{w.nameJa || w.name}</span>
          {w.hidden ? <span className="pg-hidden-tag">隐</span> : null}
        </div>
        {children.length > 0 ? renderOutline(children, depth + 1) : null}
      </Fragment>
    );
  });

  const hiddenCount = widgets.filter((w) => w.hidden).length;

  return (
    <section className="pg-card pg-body">
      <div className="pg-card-head">
        <div>
          <h2>body · widget 列表</h2>
          <p>输入日文名称自动翻译为英文（字典 {dictCount} 词 · 多文件按文件名排序，先出现的优先）· 左侧大纲定位 · 容器折叠 · 行可拖拽/上下移动</p>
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
                <th className="pg-col-ja">widget日文名称</th>
                <th className="pg-col-en">widget英文名称</th>
                <th className="pg-col-type">widget类型</th>
                <th className="pg-col-len">入力桁数</th>
                <th className="pg-col-width">幅</th>
                <th className="pg-col-tab">tabIndex</th>
                <th className="pg-col-ops">操作</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ w, index: i }) => {
                const opt = byTag[w.tag];
                const level = levelOf(w);
                const levels = [0, 1, 2, 3];
                if (!levels.includes(level)) levels.push(level);
                const expanded = expandedUid === w.uid;
                const fields = attrFields(opt);
                const dropClass = dropHint?.uid === w.uid ? ` is-drop-${dropHint.pos}` : '';
                return (
                  <Fragment key={w.uid}>
                    <tr data-uid={w.uid} draggable="false"
                      className={`${selectedUid === w.uid ? 'is-selected' : ''}${dropClass}`}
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
                        <select className="pg-select" value={level}
                          title="spec.children が許可する親 widget のみ選択可能"
                          onChange={(e) => setRow(w.uid, { level: Number(e.target.value) })}>
                          {levels.map((lv) => (
                            <option key={lv} value={lv} disabled={lv > 0 && !levelAllowed(i, lv)}>
                              {lv === 0 ? '顶层' : `└ ${lv}`}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="pg-col-ja">
                        <input className="pg-input" value={w.nameJa || ''}
                          placeholder="例：得意先コード"
                          onChange={(e) => setJaName(w.uid, e.target.value)} />
                      </td>
                      <td className="pg-col-en">
                        <input className="pg-input mono" value={w.name || ''}
                          placeholder="CustomerCode"
                          onChange={(e) => setRow(w.uid, { name: e.target.value })} />
                      </td>
                      <td className="pg-col-type">
                        <SearchableSelect value={w.tag} options={options || []}
                          title="クリックして widget 種別を模糊検索"
                          onChange={(tag) => {
                            const o = byTag[tag] || {};
                            setRow(w.uid, {
                              tag,
                              attrs: {},
                              name: w.name || `${o.namePrefix || 'wdg'}${String(i + 1).padStart(3, '0')}`,
                              maxlength: o.hasMaxlength ? w.maxlength : '',
                            });
                          }} />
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
                        <button type="button" className="pg-mini" title="复制此行（含子 widget）"
                          onClick={() => insertAt(blockRange(i)[1],
                            subtree(i).map((r) => ({
                              ...r,
                              uid: uid(),
                              name: `${r.name}_copy`,
                              nameJa: r.nameJa ? `${r.nameJa}コピー` : '',
                            })))}>⧉</button>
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
        <button type="button" className="pg-mini" title="展开全部容器" onClick={expandAll}>全展</button>
        <button type="button" className="pg-mini" title="折叠全部容器" onClick={collapseAll}>全折</button>
        <label className="pg-inline">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          显示隐藏行（{hiddenCount}）
        </label>
        <span className="pg-hint">⋮⋮ 拖动 / ↑↓ 移动 / ⚙ 属性 / 日文名入力で英文名自動生成 / 幅は空欄なら自動算出</span>
      </div>
    </section>
  );
}
