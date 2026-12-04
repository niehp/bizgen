import { useState } from 'react';

const FILES = ['layout.xml', 'widgets.json', 'event.xml', 'page.js'];

/** 实时编译结果：四件套预览 + 校验信息 + 复制 / 下载。 */
export default function FilesPanel({ files = {}, validation, compileError, onStatus }) {
  const [active, setActive] = useState('layout.xml');
  const [copied, setCopied] = useState(false);

  const content = files[active] || '';
  const errors = validation?.errors || [];
  const warnings = validation?.warnings || [];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      onStatus?.({ type: 'ok', text: `已复制 ${active}` });
      setTimeout(() => setCopied(false), 1400);
    } catch {
      onStatus?.({ type: 'error', text: '浏览器不允许访问剪贴板' });
    }
  };

  const download = () => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = active;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="ms-card ms-files">
      <div className="ms-files-head">
        <div className="ms-tabs">
          {FILES.map((f) => (
            <button
              type="button"
              key={f}
              className={active === f ? 'active' : ''}
              onClick={() => setActive(f)}
            >{f}</button>
          ))}
        </div>
        <div className="ms-files-actions">
          <span className={`ms-badge ${errors.length ? 'ms-badge-error' : 'ms-badge-ok'}`}>
            {errors.length ? `${errors.length} 错误` : '校验通过'}
          </span>
          {warnings.length > 0 && <span className="ms-badge ms-badge-warn">{warnings.length} 警告</span>}
          <button type="button" className="ms-btn" onClick={copy}>{copied ? '已复制' : '复制'}</button>
          <button type="button" className="ms-btn" onClick={download}>下载</button>
        </div>
      </div>
      {errors.length > 0 && (
        <div className="ms-validation">
          {errors.slice(0, 10).map((e, i) => <div key={i} className="ms-issue">✗ {e}</div>)}
          {warnings.slice(0, 10).map((w, i) => <div key={i} className="ms-warning">! {w}</div>)}
        </div>
      )}
      {!errors.length && warnings.length > 0 && (
        <details className="ms-validation-fold">
          <summary>{warnings.length} 条警告</summary>
          {warnings.slice(0, 20).map((w, i) => <div key={i} className="ms-warning">! {w}</div>)}
        </details>
      )}
      <pre className="ms-code">{compileError || content || '（编译中…）'}</pre>
    </section>
  );
}
