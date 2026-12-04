import { useState } from 'react';
import { childrenOf, widgetAbs } from '../../../shared/maskat-editor.js';

/**
 * 结构大纲：layoutDef > layout(name) > ns:tag name（支持嵌套层级）。
 * 每行可选中、上移、下移、复制、删除；上移/下移按同级兄弟顺序交换。
 */
export default function OutlinePanel({ program, spec, selectedUid, onSelect, onDelete, onMove, onDuplicate }) {
  const [collapsed, setCollapsed] = useState(false);
  const [folded, setFolded] = useState(() => new Set());
  const prefix = program.naming?.prefix || '';

  const qualified = (w) => {
    const own = spec.widgets[w.tag]?.xmlTag;
    if (own && own.includes(':')) return own;
    return prefix ? `${prefix}:${w.tag}` : w.tag;
  };

  const toggleFold = (uid) => setFolded((prev) => {
    const next = new Set(prev);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    return next;
  });

  const renderWidget = (w, depth) => {
    const kids = childrenOf(program, w.uid);
    const abs = widgetAbs(program, w.uid);
    const isFolded = folded.has(w.uid);
    return (
      <div key={w.uid}>
        <div
          data-outline-uid={w.uid}
          className={`ms-outline-widget ${selectedUid === w.uid ? 'selected' : ''}`}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => onSelect(w.uid)}
          title={`${qualified(w)} name="${w.id}" · (${w.left}, ${w.top}) 相对 (${abs.left}, ${abs.top}) 绝对`}
        >
          <button
            type="button"
            className={`ms-outline-caret ${kids.length ? '' : 'hidden'}`}
            onClick={(e) => { e.stopPropagation(); toggleFold(w.uid); }}
            title={isFolded ? '展开子控件' : '折叠子控件'}
          >{kids.length ? (isFolded ? '▸' : '▾') : '·'}</button>
          <span className={`ms-kind ${kids.length ? 'ms-kind-container' : ''}`}>
            {kids.length ? '容' : '部'}
          </span>
          <span className="ms-outline-label">
            <code>{qualified(w)}</code>
            <span className="ms-outline-name">{w.id} · {w.label || '—'}</span>
          </span>
          <span className="ms-outline-actions">
            <button type="button" title="上移（同级）" onClick={(e) => { e.stopPropagation(); onMove(w.uid, -1); }}>↑</button>
            <button type="button" title="下移（同级）" onClick={(e) => { e.stopPropagation(); onMove(w.uid, 1); }}>↓</button>
            <button type="button" title="复制（含子控件）" onClick={(e) => { e.stopPropagation(); onDuplicate(w.uid); }}>⧉</button>
            <button type="button" className="danger" title="删除（含子控件）" onClick={(e) => { e.stopPropagation(); onDelete(w.uid); }}>✕</button>
          </span>
        </div>
        {!isFolded && kids.map((c) => renderWidget(c, depth + 1))}
      </div>
    );
  };

  const roots = childrenOf(program, '');
  return (
    <section className="ms-card ms-outline">
      <div className="ms-card-head">
        <div>
          <h2>结构大纲</h2>
          <p>layoutDef › layout › 嵌套 widget</p>
        </div>
        <span className="ms-badge">{program.widgets.length}</span>
      </div>
      <div className="ms-outline-scroll">
        <button type="button" className="ms-outline-node ms-outline-root" onClick={() => setCollapsed((v) => !v)}>
          <span className="ms-outline-caret">{collapsed ? '▸' : '▾'}</span>
          <code>layoutDef</code>
          {prefix && <span className="ms-outline-ns">xmlns:{prefix}</span>}
        </button>
        {!collapsed && (
          <>
            <div className="ms-outline-node ms-outline-layout">
              <span className="ms-outline-caret">▾</span>
              <code>layout</code>
              <span className="ms-outline-name" title={program.layoutName}>name="{program.layoutName}"</span>
            </div>
            <div className="ms-outline-children">
              {roots.map((w) => renderWidget(w, 0))}
              {!roots.length && <div className="ms-empty">布局下暂无 widget</div>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
