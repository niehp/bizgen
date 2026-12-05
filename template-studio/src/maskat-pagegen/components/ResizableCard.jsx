/**
 * 汎用パネル：ヘッダ / フッタ / body の「高さ調整」と「隠す」を提供する。
 * - 状态由外部 layout-state 控制（collapsed / height 为受控 props），无内部 localStorage 写入
 * - 下端ハンドルをドラッグして高さ変更、見出しのchevronで折りたたみ
 */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || lo));

export default function ResizableCard({
  id, title, subtitle, badge, actions, className = '', children,
  collapsed, onToggle, height, onHeightChange, minHeight = 64, maxHeight = 640,
}) {
  const startResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = height;
    const move = (ev) => onHeightChange?.(clamp(startH + ev.clientY - startY, minHeight, maxHeight));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.userSelect = '';
    };
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <section className={`pg-card ${className}${collapsed ? ' is-collapsed' : ''}`}
      style={collapsed ? undefined : { height, flex: 'none' }}>
      <div className="pg-card-head">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <div className="pg-card-head-right">
          {actions}
          {badge}
          <button type="button" className="pg-mini pg-collapse-btn"
            title={collapsed ? '展开面板' : '隐藏面板'}
            onClick={() => onToggle?.(!collapsed)}>{collapsed ? '▸' : '▾'}</button>
        </div>
      </div>
      {!collapsed && children}
      {!collapsed && (
        <div className="pg-resize-handle" title="拖动调整高度"
          onPointerDown={startResize}><span /></div>
      )}
    </section>
  );
}
