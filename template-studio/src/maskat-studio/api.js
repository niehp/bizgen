const request = async (path, options = {}) => {
  const res = await fetch(`/api/maskat${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  let json;
  try { json = await res.json(); } catch {
    throw new Error(`服务端返回异常（HTTP ${res.status}）`);
  }
  if (!res.ok || json.ok === false) throw new Error(json.error || `请求失败（HTTP ${res.status}）`);
  return json;
};

export const getSpec = () => request('/spec');
export const getSample = () => request('/sample');
export const getSampleLayout = () => request('/sample-layout');
export const listPrograms = () => request('/programs');
export const getProgram = (id) => request(`/programs/${encodeURIComponent(id)}`);
export const saveProgram = (payload) => request('/programs', { method: 'POST', body: JSON.stringify(payload) });
export const deleteProgram = (id) => request(`/programs/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const parseXml = (xml, naming) => request('/parse-xml', {
  method: 'POST',
  body: JSON.stringify({ xml, naming }),
});
export const compileProgram = (program) => request('/compile', { method: 'POST', body: JSON.stringify({ program }) });
