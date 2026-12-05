/** footer · spec から生成した layout.xml のプレビューと出力操作（高さ調整可・隠す可） */
import ResizableCard from './ResizableCard.jsx';

export default function XmlFooter({ xml, errors, warnings, onCopy, onDownload, busy, collapsed, onToggle, height, onHeightChange }) {
  return (
    <ResizableCard
      id="footer"
      className="pg-footer"
      title="footer · 生成された layout.xml"
      subtitle="spec 驱动 · 固定骨架 · 命名空间标签 · 相对坐标（无 px）· 高さ調整可・隠す可"
      actions={
        <div className="pg-actions">
          <button type="button" className="pg-btn" disabled={!xml || busy} onClick={onCopy}>コピー</button>
          <button type="button" className="pg-btn pg-btn-primary" disabled={!xml || busy || errors?.length} onClick={onDownload}>
            .xml をダウンロード
          </button>
        </div>
      }
      collapsed={collapsed} onToggle={onToggle}
      height={height} onHeightChange={onHeightChange}
      minHeight={96} maxHeight={900}
    >
      {(errors?.length > 0 || warnings?.length > 0) && (
        <div className="pg-messages">
          {(errors || []).map((e, i) => <div key={`e${i}`} className="pg-msg pg-msg-error">✕ {e}</div>)}
          {(warnings || []).map((w, i) => <div key={`w${i}`} className="pg-msg pg-msg-warn">! {w}</div>)}
        </div>
      )}
      <pre className="pg-code">{xml || '<!-- 入力を待っています -->'}</pre>
    </ResizableCard>
  );
}
