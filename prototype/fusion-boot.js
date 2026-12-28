/* Astra 融合版 · 启动 */
(function () {
  'use strict';
  const A = window.A;
  function start() {
    if (!window.CHATDATA) {
      document.getElementById('main').innerHTML = '<div class="card empty"><h3>缺少教学数据</h3><p>请确认 数据/chat-data.js 与页面在同一目录。</p></div>';
      return;
    }
    try {
      if (location.hash === '#ai') {
        A.state.route = 'ai';
        A.aiState().active = '__new__';
      }
      A.render();
    } catch (e) {
      document.getElementById('main').innerHTML = '<div class="card empty"><h3>页面初始化失败</h3><p class="muted">' + String(e && e.message || e) + '</p></div>';
      if (window.console) console.error(e);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
