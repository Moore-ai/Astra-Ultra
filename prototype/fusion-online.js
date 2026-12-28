/* 仅显示模型状态，不向页面提供密钥；离线时使用本地规则。 */
(function () {
  'use strict';
  const A = window.A, esc = A.esc;
  const local = ['127.0.0.1', 'localhost'].includes(location.hostname) && location.protocol === 'http:';
  let ready = false, note = local ? '检查模型配置中' : '离线版仅使用本地规则';
  const render = () => { document.querySelectorAll('[data-model-info]').forEach(el => { el.innerHTML = A.modelInfo(); }); };
  A.modelInfo = () => '<span class="modechip">' + (ready ? 'DeepSeek V4 Pro' : '本地规则') +
    '</span> <small>' + esc(note) + '</small>';
  if (local) fetch('/api/ai/status', { cache: 'no-store' }).then(r => r.json()).then(s => {
    ready = !!(s.enabled && s.fusion && s.model === 'deepseek-v4-pro');
    note = ready ? '已配置 · 按需核对' : (s.disabled ? '在线核对已关闭' : '服务未读取到模型密钥');
  }).catch(() => { note = '本地模型服务不可用'; }).finally(render);
})();
