/** widget 行：大纲树 / 容器折叠 / 固定表头滚动 / 类型模糊检索 / spec 驱动的嵌套与属性。 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { allowsNest } from '../../../shared/pagegen.js';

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

export default function WidgetTable({ widgets, options, nestRules, onChange }) {
  const [showHidden, setShowHidden] = useState(false);
  const [expandedUid, setExpandedUid] = useState('');
  const [selectedUid, setSelectedUid] = useState('');
  const [collapsedUids, setCollapsedUids] = useState(() => new Set());
  const collapseTouched = useRef(false);
  const tableRef = useRef(null);
  const byTag = Object.fromEntries((options || []).map((o) => [o.tag, o]));
  const specLike = useMemo(() => ({
    widgets: Object.fromEntries(Object.entries(nestRules || {})
      .map(([tag, children]) => [tag, { children }])),
  }), [nestRules]);

  const isContainer = (index) => levelOf(widgets[index + 1]) > levelOf(widgets[index]);

  // 折叠状态：被折叠容器的所有后代都不进表格，但仍完整参与 XML 生成
  const { hiddenByCollapse, ancestorsOf } = useMemo(() => {
    const hiddenSet = new Set();
    const ancestors = new Map();
    const stack = [];
    widgets.forEach((w, i) => {
      const level = levelOf(w);
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      const ancestorUids = stack.map((s) => s.uid);
      ancestors.set(w.uid, ancestorUids);
      // 折叠任一祖先都要隐藏整棵子树，而不只是直接子节点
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
  const subtree = (index) => {
    const base = levelOf(widgets[index]);
    const rows = [widgets[index]];
    for (let j = index + 1; j < widgets.length; j += 1) {
      if (levelOf(widgets[j]) <= base) break;
      rows.push(widgets[j]);
    }
    return rows;
  };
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
  // 属性集合完全来自 spec：name / maxlength 已有独立列，这里展示其余属性
  const attrFields = (opt) => (opt?.attributes || []).filter((a) => a !== 'name' && a !== 'maxlength');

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

  const renderOutline = (nodes, depth = 0) => nodes.map(({ w, index, children }) => {
    const container = isContainer(index);
    const collapsed = collapsedUids.has(w.uid);
    return (
      <Fragment key={w.uid}>
        <div className={`pg-outline-item${selectedUid === w.uid ? ' is-selected' : ''}`}
          style={{ paddingLeft: 6 + depth * 12 }} onClick={() => focusRow(w.uid, index)}
          title={`${w.tag} · ${w.name}`}>
          {container ? (
            <button type="button" className="pg-outline-toggle"
              onClick={(e) => { e.stopPropagation(); toggleCollapse(w.uid); }}>
              {collapsed ? '▸' : '▾'}
            </button>
          ) : <span className="pg-outline-dot" />}
          <span className="pg-outline-tag mono">{w.tag}</span>
          <span className="pg-outline-name mono">{w.name}</span>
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
          <p>左侧大纲定位 · 容器可折叠 · 種別クリックで模糊検索 · 属性は Maskat spec で決まります</p>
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
                <th>widget 类型</th>
                <th>名称（name）</th>
                <th className="pg-col-len">字数</th>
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
                return (
                  <Fragment key={w.uid}>
                    <tr data-uid={w.uid} className={selectedUid === w.uid ? 'is-selected' : ''}
                      onClick={() => setSelectedUid(w.uid)}>
                      <td className="pg-col-no mono">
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
                      <td>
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
                      <td>
                        <input className="pg-input mono" value={w.name || ''}
                          onChange={(e) => setRow(w.uid, { name: e.target.value })} />
                      </td>
                      <td className="pg-col-len">
                        <input className="pg-input mono" type="number" min="1" max="9999"
                          disabled={!opt?.hasMaxlength}
                          title={opt?.hasMaxlength ? 'maxlength 属性' : 'この widget は spec 上 maxlength 非対応'}
                          placeholder={opt?.hasMaxlength ? '' : '—'}
                          value={w.maxlength || ''}
                          onChange={(e) => setRow(w.uid, { maxlength: e.target.value })} />
                      </td>
                      <td className="pg-col-ops">
                        <button type="button" className={`pg-mini${expanded ? ' is-on' : ''}`}
                          title={`属性（spec: ${fields.length} 项）`}
                          onClick={() => setExpandedUid(expanded ? '' : w.uid)}>⚙</button>
                        <button type="button" className="pg-mini" title="当前位置新规（同じ层级で下に挿入）"
                          onClick={() => insertAt(i + 1, [newRow(level)])}>＋</button>
                        <button type="button" className="pg-mini" title="复制此行（含子 widget）"
                          onClick={() => insertAt(i + subtree(i).length,
                            subtree(i).map((r) => ({ ...r, uid: uid(), name: `${r.name}_copy` })))}>⧉</button>
                        <button type="button" className="pg-mini pg-mini-danger" title="删除此行（含子 widget）"
                          onClick={() => {
                            const removed = new Set(subtree(i).map((r) => r.uid));
                            onChange(widgets.filter((x) => !removed.has(x.uid)));
                          }}>✕</button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="pg-attr-row">
                        <td colSpan="6">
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
                <tr><td colSpan="6" className="pg-empty">widget 行がありません。下の「行を追加」から追加してください。</td></tr>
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
        <span className="pg-hint">大纲点击定位 / 容器折叠 / ⚙ 属性 / 種別クリックで模糊検索 / 层级は spec.children で制限</span>
      </div>
    </section>
  );
}
