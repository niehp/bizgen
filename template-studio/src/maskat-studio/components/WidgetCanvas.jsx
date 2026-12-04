import { useRef, useState } from 'react';
import { canNest, descendantUids, effectiveAttrs, widgetAbs } from '../../../shared/maskat-editor.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** 按控件类别渲染近似真实外观的预览内容（编辑态禁止内部控件抢焦点）。 */
function PreviewContent({ w }) {
  const text = w.attrs?.text || w.attrs?.value || w.attrs?.label || w.label || w.id;
  const options = (w.options || []).filter(Boolean);
  switch (w.widget) {
    case 'label':
    case 'header':
    case 'title':
    case 'static':
    case 'readTextBox':
      return <span className="ms-pv-text">{text}</span>;
    case 'textarea':
      return <textarea className="ms-pv-input" placeholder={text} rows="2" readOnly />;
    case 'select':
    case 'list':
      return (
        <select className="ms-pv-input" defaultValue="">
          <option value="">{text}</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
    case 'checkbox':
    case 'radio':
      return <label className="ms-pv-check"><input type={w.widget === 'radio' ? 'radio' : 'checkbox'} readOnly /> {text}</label>;
    case 'button':
      return <button type="button" className="ms-pv-button">{w.attrs?.label || text}</button>;
    case 'grid':
      return (
        <div className="ms-pv-grid">
          <div className="ms-pv-grid-head"><span>No</span><span>項目</span><span>値</span></div>
          <div className="ms-pv-grid-row"><span>1</span><span>サンプル</span><span>…</span></div>
          <div className="ms-pv-grid-row"><span>2</span><span>…</span><span>…</span></div>
        </div>
      );
    case 'number':
      return <input className="ms-pv-input" type="number" placeholder={text} readOnly />;
    case 'date':
      return <input className="ms-pv-input" type="text" placeholder="yyyy/MM/dd" readOnly />;
    case 'password':
      return <input className="ms-pv-input" type="password" placeholder={text} readOnly />;
    default:
      return <span className="ms-pv-container-label">{w.id}</span>;
  }
}

/** 画布：相对坐标按父链累加显示；拖拽可移入/移出 spec 允许的容器。 */
export default function WidgetCanvas({
  program, spec, selectedUid, onSelect, onAdd, onWidgetChange,
  onReparent, onDragStart, onDragEnd, onCanvasResize,
  zoom = 1, preview = false,
}) {
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const resizeRef = useRef(null);
  const [hoverUid, setHoverUid] = useState('');
  const grid = program.canvas.grid || 10;

  const snap = (v) => (program.canvas.snap ? Math.round(v / grid) * grid : Math.round(v));
  const absOf = (w) => widgetAbs(program, w.uid);

  /** 找出指针下可作为放置目标的容器（排除被拖控件及其后代） */
  const findContainer = (clientX, clientY, draggedUid, draggedTag) => {
    const excluded = new Set(draggedUid ? descendantUids(program, draggedUid) : []);
    let found = '';
    let bestDepth = -1;
    for (const w of program.widgets) {
      if (!w.enabled || excluded.has(w.uid)) continue;
      if (draggedTag && !canNest(spec, w.tag, draggedTag)) continue;
      const el = document.querySelector(`[data-uid="${w.uid}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
      const depth = absOf(w).depth;
      if (depth >= bestDepth) { bestDepth = depth; found = w.uid; }
    }
    return found;
  };

  const startDrag = (e, w, mode) => {
    if (preview || e.button !== 0) return;
    e.stopPropagation();
    onSelect(w.uid);
    onDragStart?.();
    dragRef.current = {
      uid: w.uid, tag: w.tag, mode,
      x: e.clientX, y: e.clientY,
      left: w.left, top: w.top, width: w.width, height: w.height,
      parentUid: w.parentUid, moved: false,
    };
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 合成指针事件无活跃指针 */ }
  };

  const moveDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / zoom;
    const dy = (e.clientY - d.y) / zoom;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    d.moved = true;
    if (d.mode === 'resize') {
      onWidgetChange(d.uid, {
        width: clamp(snap(d.width + dx), 8, program.canvas.width),
        height: clamp(snap(d.height + dy), 8, program.canvas.height),
        sizeSet: { width: true, height: true },
      }, { history: false });
      return;
    }
    const parent = d.parentUid ? program.widgets.find((w) => w.uid === d.parentUid) : null;
    const maxLeft = parent ? Math.max(0, parent.width - 8) : program.canvas.width - 8;
    const maxTop = parent ? Math.max(0, parent.height - 8) : program.canvas.height - 8;
    onWidgetChange(d.uid, {
      left: clamp(snap(d.left + dx), 0, maxLeft),
      top: clamp(snap(d.top + dy), 0, maxTop),
    }, { history: false });
    setHoverUid(d.mode === 'move' ? findContainer(e.clientX, e.clientY, d.uid, d.tag) : '');
  };

  const endDrag = (e) => {
    const d = dragRef.current;
    if (d?.moved && d.mode === 'move') {
      const target = findContainer(e.clientX, e.clientY, d.uid, d.tag) || '';
      if (target !== d.parentUid) onReparent?.(d.uid, target);
      onDragEnd?.();
    } else if (d?.moved) onDragEnd?.();
    dragRef.current = null;
    setHoverUid('');
  };

  /** 画布右下角手柄：拖拽调整画布宽高（坐标仍为相对值，不带 px） */
  const startCanvasResize = (e) => {
    if (preview || e.button !== 0) return;
    e.stopPropagation();
    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* 合成指针事件无活跃指针 */ }
    resizeRef.current = {
      x: e.clientX, y: e.clientY,
      width: program.canvas.width, height: program.canvas.height,
      last: null, moved: false,
    };
    onDragStart?.();
  };

  const moveCanvasResize = (e) => {
    const d = resizeRef.current;
    if (!d) return;
    const width = clamp(snap(d.width + (e.clientX - d.x) / zoom), 320, 4000);
    const height = clamp(snap(d.height + (e.clientY - d.y) / zoom), 240, 4000);
    if (width === d.last?.width && height === d.last?.height) return;
    d.moved = true;
    d.last = { width, height };
    onCanvasResize?.(width, height);
  };

  const endCanvasResize = () => {
    const d = resizeRef.current;
    if (!d) return;
    resizeRef.current = null;
    if (d.moved) onDragEnd?.();
  };

  const onDrop = (e) => {
    e.preventDefault();
    if (preview) return;
    const tag = e.dataTransfer.getData('application/x-maskat-tag');
    if (!tag) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const parentUid = findContainer(e.clientX, e.clientY, '', tag);
    const parent = parentUid ? program.widgets.find((w) => w.uid === parentUid) : null;
    const base = parent ? absOf(parent) : { left: 0, top: 0 };
    onAdd(tag, {
      left: clamp(snap((e.clientX - rect.left) / zoom - base.left), 0, parent ? parent.width - 20 : program.canvas.width - 20),
      top: clamp(snap((e.clientY - rect.top) / zoom - base.top), 0, parent ? parent.height - 20 : program.canvas.height - 20),
    }, parentUid);
    setHoverUid('');
  };

  const ordered = [...program.widgets]
    .map((w, i) => ({ w, i, abs: absOf(w) }))
    .sort((a, b) => a.abs.depth - b.abs.depth || a.i - b.i);

  return (
    <section className="ms-card ms-canvas-card">
      <div className="ms-card-head">
        <div>
          <h2>画面画布 <span className="ms-dim">({program.canvas.width} × {program.canvas.height}px)</span></h2>
          <p>{preview ? '预览模式：可点击控件，退出后可拖拽' : '拖拽移动 · 可拖入容器 · 控件右下角缩放 · 画布右下角调整宽高 · 方向键微调 · Delete 删除'}</p>
        </div>
        <span className="ms-badge">{program.widgets.length} widgets</span>
      </div>
      <div className="ms-canvas-viewport" onClick={() => !preview && onSelect(null)}>
        <div className="ms-canvas-stage" style={{ width: program.canvas.width * zoom, height: program.canvas.height * zoom }}>
          {!preview && (
            <span
              className="ms-canvas-resizer"
              title="拖拽调整画布宽高"
              onPointerDown={startCanvasResize}
              onPointerMove={moveCanvasResize}
              onPointerUp={endCanvasResize}
              onLostPointerCapture={endCanvasResize}
            />
          )}
          <div
            ref={canvasRef}
            className={`ms-canvas ${preview ? 'ms-canvas-preview' : ''}`}
            style={{
              width: program.canvas.width,
              height: program.canvas.height,
              transform: `scale(${zoom})`,
              backgroundSize: `${grid * zoom}px ${grid * zoom}px`,
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              const tag = e.dataTransfer.types.includes('application/x-maskat-tag');
              setHoverUid(tag ? findContainer(e.clientX, e.clientY, '', 'contentPane') : '');
            }}
            onDragLeave={() => setHoverUid('')}
            onDrop={onDrop}
            onClick={(e) => e.stopPropagation()}
          >
            {ordered.map(({ w, abs }) => {
              const container = (spec.widgets[w.tag]?.children || []).length > 0;
              const pv = { ...w, attrs: effectiveAttrs(w, spec) };
              return (
                <div
                  key={w.uid}
                  data-uid={w.uid}
                  data-tag={w.tag}
                  className={`ms-widget ${container ? 'ms-widget-container' : ''} ${selectedUid === w.uid && !preview ? 'selected' : ''} ${hoverUid === w.uid ? 'drop-target' : ''}`}
                  style={{ left: abs.left, top: abs.top, width: w.width, height: w.height, zIndex: 10 + abs.depth }}
                  onPointerDown={(e) => startDrag(e, w, 'move')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onLostPointerCapture={() => { dragRef.current = null; setHoverUid(''); }}
                  title={`${w.id} · <${(w.nsPrefix || program.naming?.prefix || '') ? `${w.nsPrefix || program.naming.prefix}:` : ''}${w.tag}>${w.parentUid ? ' · 子控件' : ''}`}
                >
                  <div className="ms-widget-body" style={{ pointerEvents: preview ? 'auto' : 'none' }}>
                    <PreviewContent w={pv} />
                  </div>
                  <span className="ms-widget-name">{w.id}</span>
                  {!preview && selectedUid === w.uid && (
                    <>
                      <span className="ms-handle ms-handle-nw" />
                      <span className="ms-handle ms-handle-ne" />
                      <span className="ms-handle ms-handle-sw" />
                      <span
                        className="ms-handle ms-handle-se"
                        title="拖拽缩放"
                        onPointerDown={(e) => startDrag(e, w, 'resize')}
                      />
                    </>
                  )}
                </div>
              );
            })}
            {!program.widgets.length && (
              <div className="ms-canvas-empty">从左侧点击或拖入控件开始设计画面</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
