/* Astra 融合版 · 外壳、全局搜索、工作台与执行详情 */
(function () {
  'use strict';
  const A = window.A;
  const esc = A.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  A.ui = { focusBack: null, focusBackSel: '', modalTrigger: null };
  A.actions = A.actions || {};

  /* ---------------- 图标 ---------------- */
  const IC = {
    work: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    msgs: '<path d="M20.5 11.8a8.3 8.3 0 0 1-8.3 8.3H8.2L3.5 22.5l1.4-4.4A8.3 8.3 0 1 1 20.5 11.8z"/><path d="M8.5 10.5h7M8.5 14h4.5"/>',
    ai: '<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9L11 3.5z"/><path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z"/>',
    contacts: '<path d="M16 20.5v-1.8a4 4 0 0 0-4-4H6.5a4 4 0 0 0-4 4v1.8"/><circle cx="9.2" cy="7.5" r="3.8"/><path d="M21.5 20.5v-1.8a4 4 0 0 0-3-3.85"/><path d="M15.5 3.9a4 4 0 0 1 0 7.4"/>',
    review: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.2"/><path d="M3.5 3.5v4.7h4.7"/><path d="M12 7.5v4.8l3.2 1.9"/>',
    dash: '<path d="M3.5 3.5v17h17"/><path d="M8 16.5v-4.2M12.5 16.5V8.2M17 16.5v-6.3"/>',
    admin: '<path d="M4 21v-6.5M4 10.5V3M12 21v-9M12 8V3M20 21v-4.5M20 12.5V3"/><path d="M1.5 14.5h5M9.5 8h5M17.5 16.5h5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
    bell: '<path d="M18 8.5a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 14.5 18 8.5z"/><path d="M10 19.5a2.2 2.2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    send: '<path d="M21.5 2.5L10.8 13.2M21.5 2.5l-6.8 19-3.9-8.3-8.3-3.9 19-6.8z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    arrowl: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    arrowr: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    refresh: '<path d="M20.5 11a8.5 8.5 0 1 0-2.2 6.4"/><path d="M20.5 4.5V11h-6.2"/>',
    download: '<path d="M12 3.5v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4.5 19.5h15"/>',
    doc: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5l-5-5z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h5"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M5.5 15.5h-1a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    check: '<path d="M4.5 12.5l5 5 10-10.5"/>',
    checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16.2 9.5"/>',
    alert: '<path d="M12 3.5L2.5 20h19L12 3.5z"/><path d="M12 9.5v4.5M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="8.8"/><path d="M12 7.2v5l3.2 1.9"/>',
    users: '<path d="M16 20.5v-1.8a4 4 0 0 0-4-4H6.5a4 4 0 0 0-4 4v1.8"/><circle cx="9.2" cy="7.5" r="3.8"/><path d="M21.5 20.5v-1.8a4 4 0 0 0-3-3.85"/><path d="M15.5 3.9a4 4 0 0 1 0 7.4"/>',
    building: '<path d="M4 21V5.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1V21"/><path d="M15 9.5h4a1 1 0 0 1 1 1V21M2.5 21h19"/><path d="M7.5 8.5h4M7.5 12h4M7.5 15.5h4"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8-7.5 9.5-4.3-1.5-7.5-4.9-7.5-9.5V6L12 3z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>',
    db: '<ellipse cx="12" cy="5.5" rx="7.5" ry="3"/><path d="M4.5 5.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/><path d="M4.5 11.5v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/>',
    edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l3 3"/>',
    trash: '<path d="M4 6.5h16M9.5 6.5V4.5h5v2M6.5 6.5l.8 13a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-13"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6h.01"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5V4.5z"/>',
    link: '<path d="M10 13.5a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10.5a4 4 0 0 0-5.7 0l-3.3 3.3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    brain: '<path d="M9.5 4.5a3 3 0 0 0-3 3 3 3 0 0 0-1.8 5.4A3 3 0 0 0 6.5 18a3 3 0 0 0 3 2.5H11V4.5H9.5z"/><path d="M14.5 4.5a3 3 0 0 1 3 3 3 3 0 0 1 1.8 5.4A3 3 0 0 1 17.5 18a3 3 0 0 1-3 2.5H13V4.5h1.5z"/>',
    puzzle: '<path d="M10 3.5h4v2.2a1.8 1.8 0 1 0 3.6 0V3.5h2.9v5.6h-2.2a1.8 1.8 0 1 0 0 3.6h2.2v7.8h-5.6v-2.2a1.8 1.8 0 1 0-3.6 0v2.2H3.5v-5.6h2.2a1.8 1.8 0 1 0 0-3.6H3.5V3.5H10z"/>',
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7z"/>',
    flag: '<path d="M5 21V4M5 4.5h11l-2 4 2 4H5"/>',
    layer: '<path d="M12 3.5l9 4.8-9 4.8-9-4.8 9-4.8z"/><path d="M3 12.2l9 4.8 9-4.8M3 16.2l9 4.8 9-4.8"/>',
    scale: '<path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7z"/>'
  };
  A.ic = function (name, size, cls) {
    const p = IC[name] || IC.info;
    const s = size || 18;
    return '<svg class="ic ' + (cls || '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  };

  /* ---------------- 头像 ---------------- */
  const AVPAL = ['blue', 'teal', 'violet', 'amber', 'green', 'rose', 'slate', 'cyan'];
  A.avHTML = function (seed, label, kind, cls) {
    const s = String(seed || label || '?');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
    const pal = AVPAL[h % AVPAL.length];
    const txt = String(label || '?').trim().slice(0, 1) || '?';
    return '<span class="av av-' + pal + (kind === 'group' ? ' av-group' : '') + ' ' + (cls || '') + '" aria-hidden="true">' + esc(txt) + '</span>';
  };

  /* ---------------- 提示 ---------------- */
  let toastTimer = null;
  A.toast = function (msg) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  };

  /* ---------------- 导航 ---------------- */
  const NAV = {
    work: { key: 'work', label: '工作台', icon: 'work' },
    msgs: { key: 'msgs', label: '消息', icon: 'msgs' },
    ai: { key: 'ai', label: 'AI 助手', icon: 'ai' },
    directory: { key: 'directory', label: '通讯录', icon: 'contacts' },
    review: { key: 'review', label: '工作回顾', icon: 'review' },
    dash: { key: 'dash', label: '数据看板', icon: 'dash' },
    admin: { key: 'admin', label: '系统管理', icon: 'admin' }
  };
  A.navItems = function () {
    const rk = A.roleKey(A.state.uid);
    if (rk === 'admin') return [NAV.admin];
    const list = [NAV.work, NAV.msgs, NAV.ai, NAV.directory, NAV.review];
    if (rk === 'manager') list.push(NAV.dash);
    return list;
  };
  A.homeRoute = function (uid) {
    const rk = A.roleKey(uid);
    if (rk === 'admin') return 'admin';
    if (rk === 'manager') return 'dash';
    return 'work';
  };
  A.go = function (route) {
    A.state.route = route;
    A.save();
    A.render();
    window.scrollTo(0, 0);
  };
  A.navBadge = function (key) {
    const uid = A.state.uid;
    if (key === 'work') {
      return A.workEntries('mine').filter(item => item.pending).length;
    }
    if (key === 'msgs') {
      let n = 0;
      const sc = A.cids(uid).read;
      sc.forEach(function (cid) {
        const list = A.visibleMsgs(uid, cid);
        if (list.slice(-30).some(function (m) { return m.uid !== uid && m.at === uid; })) n++;
      });
      return n;
    }
    if (key === 'admin') return A.state.skillList.filter(function (s) { return s.review !== '已通过'; }).length;
    return 0;
  };

  /* ---------------- 外壳 ---------------- */
  A.renderShell = function () {
    const u = A.user(A.state.uid);
    const rk = A.roleKey(u.uid);
    const items = A.navItems();
    const route = A.state.route;
    const navHTML = items.map(function (i) {
      const on = i.key === route;
      const b = A.navBadge(i.key);
      return '<button class="railbtn' + (on ? ' on' : '') + '" data-act="go" data-route="' + i.key + '" title="' + esc(i.label) + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="ric">' + A.ic(i.icon, 22) + '</span><span class="rlab">' + esc(i.label) + '</span>' +
        (b ? '<span class="rbadge" aria-label="' + b + ' 条待处理">' + (b > 99 ? '99+' : b) + '</span>' : '') + '</button>';
    }).join('');
    $('#sidenav').innerHTML =
      '<button class="rail-user" data-act="switch-id" title="切换身份：' + esc(u.name) + '（' + esc(A.ROLE_LABEL[rk]) + '）" aria-label="切换演示身份">' +
      A.avHTML(u.uid, u.name, 'person', 'av-lg') +
      '<span class="ru-text"><span class="ru-name">' + esc(u.name) + '</span><span class="ru-role">' + esc(A.ROLE_LABEL[rk].replace('业务', '')) + '</span></span>' +
      '</button>' +
      '<div class="rail-nav">' + navHTML + '</div>' +
      '<div class="rail-model" data-model-info title="模型状态"></div>';
    document.body.setAttribute('data-role', rk);
  };

  A.render = function () {
    A.workbench.beforeRender();
    if (A.recheckAll) A.recheckAll();
    const rk = A.roleKey(A.state.uid);
    let r = A.state.route;
    if (r === 'skills') { r = (rk === 'admin') ? 'admin' : 'ai'; if (rk === 'admin') A.state.admin.tab = 'skill'; A.state.route = r; }
    const allowed = A.navItems().map(function (i) { return i.key; });
    if (allowed.indexOf(r) < 0) { r = A.homeRoute(A.state.uid); A.state.route = r; }
    A.renderShell();
    const main = $('#main');
    let html = '';
    if (r === 'work') html = A.viewWork();
    else if (r === 'msgs') html = A.viewMsgs();
    else if (r === 'ai') html = A.viewAI ? A.viewAI() : A.noAccess('云网办公尚未加载');
    else if (r === 'directory') html = A.viewDirectory ? A.viewDirectory() : A.noAccess('通讯录尚未加载');
    else if (r === 'review') html = A.viewReview();
    else if (r === 'dash') html = (rk === 'manager') ? A.viewDash() : A.noAccess('数据看板仅对业务管理人员开放');
    else if (r === 'admin') html = (rk === 'admin') ? A.viewAdmin() : A.noAccess('系统管理仅对系统管理员开放');
    else html = A.viewWork();
    main.innerHTML = html;
    A.afterRender();
    A.workbench.afterRender();
  };
  A.noAccess = function (msg) {
    return '<div class="page">' + A.pageHead({ title: '无权限访问' }) +
      '<div class="card empty"><span class="empty-ic">' + A.ic('lock', 28) + '</span><h3>当前身份无法访问该页面</h3><p>' + esc(msg) + '</p>' +
      '<p class="muted">当前身份：' + esc(A.user(A.state.uid).name) + '（' + esc(A.ROLE_LABEL[A.roleKey(A.state.uid)]) + '）</p></div></div>';
  };

  /* ---------------- 页头与全局搜索 ---------------- */
  A.pageHead = function (o) {
    return '<header class="pagehead">' +
      '<div class="ph-title"><h1>' + esc(o.title) + '</h1>' + (o.sub ? '<p class="ph-sub">' + (o.subHtml || esc(o.sub)) + '</p>' : '') + '</div>' +
      (o.right ? '<div class="ph-right">' + o.right + '</div>' : '') +
      A.gsearchHTML() +
      '</header>';
  };
  A.gsearchHTML = function () {
    return '<div class="gsearch" id="gsearchWrap" role="search">' +
      '<div class="gs-box">' + A.ic('search', 17) +
      '<input id="gsearch" type="search" placeholder="搜索事件、问题、同事、群聊，或直接提问…" autocomplete="off" aria-label="全局搜索" aria-controls="gsPop">' +
      '<kbd class="gs-kbd">Ctrl K</kbd></div>' +
      '<div class="gs-pop" id="gsPop" hidden></div></div>';
  };
  A.gsSearch = function (q) {
    const raw = String(q || '').trim();
    const s = raw.toLowerCase();
    const uid = A.state.uid, rk = A.roleKey(uid);
    const out = { events: [], threads: [], contacts: [], convs: [], views: [], ask: [] };
    const hit = function (txt) { return String(txt || '').toLowerCase().indexOf(s) >= 0; };
    A.navItems().forEach(function (v) {
      if (hit(v.label) || (v.key === 'ai' && hit('ai 助手 云网办公')) || (v.key === 'review' && hit('报告 导出 回顾'))) out.views.push(v);
    });
    if (rk !== 'admin') {
      A.workEntries('all', '').forEach(function (item) {
        if (hit(item.search)) out.events.push({ id: item.id, title: item.view.title, state: item.view.progress.summary, dept: '', visible: true });
      });
      const sc = A.cids(uid).read;
      sc.forEach(function (cid) {
        const list = A.visibleMsgs(uid, cid);
        if (!list.length) return;
        if (hit(A.convTitle(cid)) || hit(cid)) out.convs.push({ cid: cid, title: A.convTitle(cid), group: A.isGroup(cid), last: list[list.length - 1].time });
      });
    }
    Object.keys(A.users).forEach(function (u) {
      const usr = A.users[u];
      if (hit(usr.name) || hit(usr.dept) || hit(usr.position) || hit(usr.role) || hit(u)) {
        out.contacts.push({ uid: u, name: usr.name, dept: usr.dept, position: usr.position, role: usr.role });
      }
    });
    out.events = out.events.slice(0, 4); out.threads = out.threads.slice(0, 5);
    out.contacts = out.contacts.slice(0, 5); out.convs = out.convs.slice(0, 4); out.views = out.views.slice(0, 3);
    if (raw) out.ask = [{ q: raw }];
    return out;
  };
  A.gsHTML = function (q) {
    const raw = String(q || '').trim();
    if (!raw) return '';
    const res = A.gsSearch(raw);
    let idx = 0, html = '';
    const group = function (title, items, render) {
      if (!items.length) return;
      html += '<div class="gs-group-title">' + title + '</div>';
      items.forEach(function (it) { html += render(it, idx); idx++; });
    };
    group('事件', res.events, function (it, i) {
      return '<button class="gs-item' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="event" data-id="' + esc(it.id) + '">' +
        '<span class="gs-ico gs-ev">' + A.ic('flag', 16) + '</span><span class="gs-main"><b>' + esc(it.title) + '</b>' +
        '<small>' + esc(it.id) + ' · ' + esc(it.dept) + ' · ' + esc(it.state) + (it.visible ? '' : ' · 当前身份无可读进展') + '</small></span></button>';
    });
    group('问题', res.threads, function (it, i) {
      return '<button class="gs-item' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="thread" data-id="' + esc(it.id) + '">' +
        '<span class="gs-ico gs-th">' + A.ic('msgs', 16) + '</span><span class="gs-main"><b>' + esc(it.title) + '</b>' +
        '<small>' + esc(it.id) + ' · ' + esc(A.STATUS_LABEL[it.status] || it.status) + '</small></span></button>';
    });
    group('同事', res.contacts, function (it, i) {
      return '<button class="gs-item' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="contact" data-id="' + esc(it.uid) + '">' +
        A.avHTML(it.uid, it.name, 'person', 'av-sm') + '<span class="gs-main"><b>' + esc(it.name) + '</b>' +
        '<small>' + esc(it.dept) + ' · ' + esc(it.position) + ' · ' + esc(it.role) + '</small></span></button>';
    });
    group('会话', res.convs, function (it, i) {
      return '<button class="gs-item' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="conv" data-id="' + esc(it.cid) + '">' +
        A.avHTML(it.cid, it.title, it.group ? 'group' : 'person', 'av-sm') + '<span class="gs-main"><b>' + esc(it.title) + '</b>' +
        '<small>' + esc(it.cid) + ' · ' + (it.group ? '群聊' : '单聊') + ' · 最近 ' + esc(A.shortTime(it.last)) + '</small></span></button>';
    });
    group('功能', res.views, function (it, i) {
      return '<button class="gs-item' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="view" data-id="' + esc(it.key) + '">' +
        '<span class="gs-ico">' + A.ic(it.icon, 16) + '</span><span class="gs-main"><b>' + esc(it.label) + '</b><small>前往' + esc(it.label) + '</small></span></button>';
    });
    group('智能提问', res.ask, function (it, i) {
      return '<button class="gs-item gs-ask' + (i === 0 ? ' on' : '') + '" data-act="gs-pick" data-kind="ask" data-id="' + esc(it.q) + '">' +
        '<span class="gs-ico gs-ai">' + A.ic('ai', 16) + '</span><span class="gs-main"><b>用云网办公提问：' + esc(it.q) + '</b><small>带入云网办公输入框，仅检索你有权查看的消息</small></span></button>';
    });
    return html || '<div class="gs-empty">没有匹配结果，试试直接向云网办公提问。</div>';
  };
  A.gsRender = function (q) {
    const pop = $('#gsPop');
    if (!pop) return;
    const raw = String(q || '').trim();
    pop.innerHTML = raw ? A.gsHTML(raw) : '';
    pop.hidden = !raw;
    A.gsIdx = 0;
  };
  A.gsPickEl = function (el) {
    const kind = el.getAttribute('data-kind'), id = el.getAttribute('data-id') || '';
    const pop = $('#gsPop'); if (pop) pop.hidden = true;
    const input = $('#gsearch'); if (input) input.value = '';
    const go = function (route) { A.state.route = route; A.save(); A.render(); window.scrollTo(0, 0); };
    if (kind === 'event') {
      A.state.work.tab = 'all'; A.state.work.filter = 'all'; A.state.work.q = ''; A.state.work.detail = id; go('work');
    } else if (kind === 'thread') {
      const t = A.thread(id);
      A.state.work.tab = 'all'; A.state.work.filter = 'all'; A.state.work.q = '';
      if (t && t.eventId && A.event(t.eventId)) { A.state.work.detail = t.eventId; go('work'); }
      else { A.state.work.detail = ''; go('work'); if (t) setTimeout(function () { A.openChat({ threadId: t.id, mode: 'read' }); }, 90); }
    } else if (kind === 'contact') {
      A.state.dir.dept = ''; A.state.dir.q = ''; A.state.dir.tab = 'people'; go('directory');
      setTimeout(function () { A.openProfile(id); }, 90);
    } else if (kind === 'conv') {
      A.state.msgs.cid = id; A.state.msgs.mobileOpen = true; A.state.msgs.selMid = ''; go('msgs');
    } else if (kind === 'view') {
      go(id);
    } else if (kind === 'ask') {
      A.state.ai = A.state.ai || {};
      A.state.ai.draft = id; go('ai');
    }
  };
  A.actions['gs-pick'] = function (el) { A.gsPickEl(el); };
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'gsearch') A.gsRender(e.target.value);
    if (e.target && e.target.id === 'workQ') { A.state.work.page = 1; }
  });
  document.addEventListener('focusin', function (e) {
    if (e.target && e.target.id === 'gsearch') A.gsRender(e.target.value);
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      const gs = $('#gsearch');
      if (gs) { e.preventDefault(); gs.focus(); gs.select(); }
    }
    if (e.target && e.target.id === 'workQ' && e.key === 'Enter') {
      e.preventDefault();
      A.actions['wb-ai-ask']();
      return;
    }
    if (e.target && e.target.id === 'gsearch') {
      const pop = $('#gsPop'); if (!pop) return;
      if (e.key === 'Escape') { pop.hidden = true; e.target.blur(); return; }
      if (e.key === 'Enter') {
        const on = pop.querySelector('.gs-item.on') || pop.querySelector('.gs-item');
        if (on) { e.preventDefault(); A.gsPickEl(on); }
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = $$('.gs-item', pop);
        if (!items.length) return;
        e.preventDefault();
        A.gsIdx = (A.gsIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach(function (n, i) { n.classList.toggle('on', i === A.gsIdx); });
        items[A.gsIdx].scrollIntoView({ block: 'nearest' });
      }
    }
  });
  document.addEventListener('click', function (e) {
    const pop = $('#gsPop');
    if (pop && !pop.hidden && !(e.target.closest && e.target.closest('#gsearchWrap'))) pop.hidden = true;
  });

  /* ---------------- 工作台 ---------------- */
  A.greet = function () {
    const h = new Date().getHours();
    return h < 6 ? '凌晨好' : h < 12 ? '上午好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
  };
  /* 工作台列表：分类（与我相关 / 其他可见 / 全部）+ 搜索 + 分页 */
  A.WB_PAGE_SIZE = 6;
  A.workSideHTML = function () {
    const uid = A.state.uid, rk = A.roleKey(uid), u = A.user(uid);
    const items = A.workSideItems();
    const sub = A.greet() + '，' + u.name + '<br>' + A.ROLE_LABEL[rk] + ' · ' + u.dept + (A.state.asOf ? ' · 时点 ' + A.shortTime(A.state.asOf) : '');
    return '<aside class="wbside" id="wbSide"><h1>工作台</h1><p class="wbside-sub">' + sub + '</p>' +
      items.map(function (it) {
        return '<button class="wbsec-item' + (it.active ? ' on' : '') + '" data-act="focus" data-f="' + it.key + '"' + (it.active ? ' aria-current="page"' : '') + '>' +
          '<span class="wic">' + A.ic(it.icon, 17) + '</span><span class="wlab">' + esc(it.label) + '</span><span class="wnum">' + it.num + '</span></button>';
      }).join('') +
      '<div class="wbsec-note">' + A.ic('shield', 13) + '<span>按授权范围统计，每个事件只计一次。独立问题单列，预设问句与模拟操作不计入业务统计。</span></div></aside>';
  };
  /* 顶栏：AI 搜索与常规搜索合一（输入即筛选列表，Enter 或点「AI 提问」交给云网办公） */
  A.wbTopbarHTML = function () {
    const w = A.wbNorm();
    return '<div class="wb-topbar">' +
      '<span class="sfield wb-search">' + A.ic('search', 16) + '<input id="workQ" class="sel search" type="search" placeholder="搜索事件、问题，或直接向 AI 提问…" value="' + esc(w.q || '') + '" aria-label="搜索事件、问题或向 AI 提问">' +
      '<kbd class="gs-kbd">Enter 问 AI</kbd></span>' +
      '<button class="btn primary wb-aibtn" data-act="wb-ai-ask">' + A.ic('ai', 16) + ' AI 提问</button>' +
      '</div>';
  };

  A.eventListHTML = function () {
    const uid = A.state.uid, w = A.wbNorm();
    const all = A.workEntries(w.filter);
    const size = A.WB_PAGE_SIZE;
    const pages = Math.max(1, Math.ceil(all.length / size));
    if (w.page > pages) w.page = pages;
    if (!all.length) return '<div class="empty wb-empty"><span class="empty-ic">' + A.ic('search', 26) + '</span><h3>当前范围无可显示结果</h3><p class="muted">可切换左侧分类、调整时间 / 群聊选择或清空搜索关键词。</p></div>';
    const start = (w.page - 1) * size;
    const slice = all.slice(start, start + size);
    let html = slice.map(A.wbRowHTML).join('');
    let nums = '';
    for (let i = 1; i <= pages; i++) nums += '<button class="btn sm pgnum' + (i === w.page ? ' on' : '') + '" data-act="wb-page" data-v="' + i + '"' + (i === w.page ? ' aria-current="page"' : '') + '>' + i + '</button>';
    html += '<div class="wb-pager"><span class="muted small">共 ' + all.length + ' 条 · 每页 ' + size + ' 条 · 第 ' + w.page + ' / ' + pages + ' 页</span>' +
      '<div class="pager-acts"><button class="btn sm" data-act="wb-page" data-v="' + Math.max(1, w.page - 1) + '"' + (w.page <= 1 ? ' disabled' : '') + '>上一页</button>' +
      nums + '<button class="btn sm" data-act="wb-page" data-v="' + Math.min(pages, w.page + 1) + '"' + (w.page >= pages ? ' disabled' : '') + '>下一页</button></div></div>';
    return html;
  };

  // 来源显示为短序号，完整编号和时间供悬停、读屏与自动化定位。
  A.cite = function (mid, i, origin) {
    const m = A.msg(mid);
    if (!m) return '';
    const tip = '查看原文 ' + (i + 1) + ' · ' + A.shortTime(m.time) + ' · ' + mid;
    return '<button class="src cite" data-act="open-chat" data-origin="' + origin + '" data-mid="' + esc(mid) + '" data-cid="' + esc(m.cid) + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + (i + 1) + '</button>';
  };
  A.nameHTML = function (uid, name) {
    const key = uid && A.users[uid] ? A.roleKey(uid) : '';
    return '<b class="person person-' + key + '" title="' + esc(key ? A.ROLE_LABEL[key] : '') + '">' + esc(name) + '</b>';
  };

  /* ===== 列表行 v7（参考钉钉 AI 听记列表）：左侧图标 + 问题描述 + 总结小字（无「AI 摘要」前缀）+ 右侧小字信息 ===== */
  A.v7Clip = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

  /* ---------------- 答案与 AI 分析呈现 ---------------- */
  A.traceById = function (id) {
    return (A.state.traces || []).filter(function (t) { return t.id === id; })[0] || null;
  };
  A.answerHTML = function (tr) {
    const refs = tr.refs || [];
    const citeOf = function (mid) { const i = refs.indexOf(mid); return i < 0 ? '' : A.cite(mid, i, 'ans'); };
    const lines = String(tr.answer || '').split('\n').map(function (s) { return s.trim(); }).filter(function (s) { return s && !/^查询条件：/.test(s); });
    let html = '';
    lines.forEach(function (line) {
      const qm = /^【问题 (\d+)】\s*(.*)$/.exec(line);
      if (qm) { html += '<div class="ans-h">问题 ' + qm[1] + ' · ' + esc(qm[2]) + '</div>'; return; }
      const bullet = /^[·•\-]\s*/.test(line);
      const clean = line.replace(/^[·•\-]\s*/, '');
      /* 先把 MA 编号换成占位符，转义后再替换为引用按钮，避免按钮属性里的编号被二次替换 */
      const tokens = [];
      const marked = clean.replace(/（\s*(MA\d{6})\s*）|\(\s*(MA\d{6})\s*\)|\b(MA\d{6})\b/g, function (m, a, b, c) {
        const mid = a || b || c;
        if (refs.indexOf(mid) < 0) return m;
        tokens.push(mid);
        return '\u0001' + (tokens.length - 1) + '\u0001';
      });
      const safe = esc(marked).replace(/\u0001(\d+)\u0001/g, function (m, idx) {
        const c = citeOf(tokens[+idx]);
        return c ? ' ' + c + ' ' : '';
      });
      if (bullet) html += '<div class="ans-li">' + safe + '</div>';
      else if (/^结论：/.test(clean)) html += '<div class="ans-concl">' + safe + '</div>';
      else html += '<div class="ans-p">' + safe + '</div>';
    });
    return '<div class="ans">' + (html || '<div class="ans-p muted">（无内容）</div>') + '</div>';
  };
  /* 云网办公：默认显示紧凑处理过程，可手动展开更细的步骤与工具 */
  A.aiTraceHTML = function (tr) {
    if (!tr) return '';
    const steps = tr.steps || [];
    const brief = steps.map(function (s) { return s.name; }).join(' → ');
    return '<details class="aitrace"' + (tr.failed ? ' open' : '') + '>' +
      '<summary><span class="at-ic">' + A.ic('ai', 15) + '</span><b>AI 处理过程</b>' +
      '<span class="at-brief">' + esc(brief) + '</span><span class="at-meta">' + steps.length + ' 步 · ' + tr.ms + ' ms</span>' +
      '<span class="at-chev">' + A.ic('chev', 15) + '</span></summary>' +
      '<div class="at-body">' +
      '<dl class="at-grid">' +
      '<div><dt>意图</dt><dd>' + esc((tr.event ? tr.event + ' · ' : '') + tr.intent) + '</dd></div>' +
      '<div><dt>权限范围</dt><dd>' + esc(tr.scopeText) + (tr.denied && tr.denied.length ? ' <span class="tag danger">已拒绝 ' + tr.denied.length + ' 个越权会话</span>' : '') + '</dd></div>' +
      '<div><dt>时点</dt><dd>' + esc(tr.asOf || '最新') + '</dd></div>' +
      '<div><dt>模式</dt><dd>' + esc(tr.mode) + '</dd></div>' +
      '<div class="wide"><dt>工具</dt><dd class="code">' + esc((tr.tools || []).join(' · ') || '无') + '</dd></div>' +
      '</dl>' +
      '<ol class="at-steps">' + steps.map(function (s, i) {
        return '<li class="' + (s.status === 'fail' ? 'fail' : '') + '"><span class="at-no">' + (s.status === 'fail' ? '!' : (i + 1)) + '</span>' +
          '<div class="at-step-main"><b>' + esc(s.name) + '</b><span class="at-res">' + esc(s.result) + '</span>' +
          '<span class="at-det">' + esc(s.detail) + ' · ' + s.ms + ' ms</span></div></li>';
      }).join('') + '</ol>' +
      (tr.failed ? '<div class="tracefail"><span>失败步骤：' + esc((steps.filter(function (s) { return s.status === 'fail'; })[0] || {}).name || '') + '</span>' +
        '<button class="btn sm" data-act="ai-retry" data-req="' + tr.id + '">重试</button></div>' : '') +
      '</div></details>';
  };

  /* 当前用户对一条问题的行动标签 */
  A.threadAction = function (t, uid) {
    const rk = A.roleKey(uid);
    if (t.status === 'confirmed') return { label: t.askedBy === uid ? '已确认收到' : '对方已收到', tone: 'muted' };
    if (t.status === 'resolved') return { label: '已解决', tone: 'ok' };
    if (t.status === 'unclaimed') return { label: rk === 'ops' ? '待我认领' : '待认领', tone: 'warn' };
    if (t.assignee === uid) {
      if (t.status === 'open') return { label: '待我回复', tone: 'primary' };
      if (t.status === 'reopened') return { label: '待我处理', tone: 'danger' };
      return { label: '等对方确认', tone: 'info' };
    }
    if (t.askedBy === uid && (t.status === 'replied')) return { label: '待我确认', tone: 'primary' };
    if (t.askedBy === uid && t.status === 'partial') return { label: '部分恢复 · 待验证', tone: 'warn' };
    if (rk === 'manager') return { label: '仅关注', tone: 'muted' };
    return { label: '等他人', tone: 'muted' };
  };

  /* ---------------- 执行详情 ---------------- */
  A.traceHTML = function (tr, inline) {
    if (!tr) return '';
    return '<div class="trace' + (inline ? ' inline' : '') + '" data-req="' + tr.id + '">' +
      '<div class="tracehead"><b>执行详情</b><span class="code">' + tr.id + '</span>' +
      '<span class="tag ' + (tr.failed ? 'danger' : 'ok') + '">' + (tr.failed ? '有失败步骤' : '完成') + '</span>' +
      '<span class="muted small">模式：' + esc(tr.mode) + '</span></div>' +
      '<dl class="tracemeta">' +
      '<dt>提问人</dt><dd>' + esc(A.name(tr.uid)) + '（' + esc(A.ROLE_LABEL[A.roleKey(tr.uid)]) + '）</dd>' +
      '<dt>意图</dt><dd>' + esc((tr.event ? tr.event + ' · ' : '') + tr.intent) + '</dd>' +
      '<dt>权限范围</dt><dd>' + esc(tr.scopeText) + (tr.denied && tr.denied.length ? ' <span class="tag danger">已拒绝 ' + tr.denied.length + ' 个越权会话</span>' : '') + '</dd>' +
      '<dt>时点</dt><dd>' + esc(tr.asOf || '最新') + '</dd>' +
      '<dt>工具</dt><dd class="code">' + esc((tr.tools || []).join(' · ') || '无') + '</dd>' +
      '<dt>耗时</dt><dd>' + tr.ms + ' ms</dd>' +
      '<dt>来源</dt><dd>' + (tr.refs.length ? tr.refs.map(function (m) { return '<button class="src" data-act="open-chat" data-mid="' + m + '" data-cid="' + ((A.msg(m) || {}).cid || 'C004') + '">' + m + '</button>'; }).join('') : '无') + '</dd>' +
      '</dl>' +
      '<ol class="steps">' + tr.steps.map(function (s) {
        return '<li class="' + (s.status === 'fail' ? 'fail' : '') + '"><span class="stepname">' + esc(s.name) + '</span>' +
          '<span class="stepres">' + esc(s.result) + '</span>' +
          '<span class="stepdetail muted small">' + esc(s.detail) + ' · ' + s.ms + ' ms</span></li>';
      }).join('') + '</ol>' +
      (tr.failed ? '<div class="tracefail"><span>失败步骤：' + esc((tr.steps.filter(function (s) { return s.status === 'fail'; })[0] || {}).name || '') + '</span><button class="btn sm" data-act="retry-ask" data-req="' + tr.id + '">重试</button></div>' : '') +
      '</div>';
  };

  /* ---------------- 渲染后处理 ---------------- */
  A.afterRender = function () {
    if (A.state.route === 'ai' && A.state.ai && A.state.ai.draft) {
      const ta = $('#aiInput');
      if (ta) { ta.value = A.state.ai.draft; ta.focus(); }
      A.state.ai.draft = '';
    }
    if (A.state.route === 'msgs') {
      const box = $('#msgBubbles');
      if (box) box.scrollTop = box.scrollHeight;
    }
    if (A.state.route === 'ai') {
      const th = $('#aiThread');
      if (th) th.scrollTop = th.scrollHeight;
    }
  };

  /* ---------------- 身份切换 ---------------- */
  A.switchIdentity = function (uid) {
    const usr = A.user(uid);
    if (!usr) return false;
    if (A.accountActive && !A.accountActive(uid)) {
      A.audit('切换身份被拒绝', '账号已停用：' + usr.name);
      A.save();
      A.toast(usr.name + ' 账号已停用，不能切换为该身份');
      return false;
    }
    A.workbench.clearIdentity();
    A.state.uid = uid;
    A.state.route = A.homeRoute(uid);
    A.state.chat = null;
    /* 切号清残留：上一位身份的检索范围、时点、区间、草稿焦点都不带过来 */
    A.state.work.scope = '';
    A.state.work.scopeList = [];
    A.state.work.from = '';
    A.state.work.to = '';
    A.state.work.q = '';
    A.state.work.detail = '';
    A.state.work.filter = 'all';
    A.state.work.page = 1;
    A.state.asOf = '';
    if (A.state.ai) A.state.ai.scope = { cid: '', asOf: '', from: '', to: '' };
    if (A.state.msgs) { A.state.msgs.mobileOpen = false; A.state.msgs.selMid = ''; A.state.msgs.ai = null; A.state.msgs.q = ''; A.state.msgs.filter = 'all'; }
    if (A.state.dir) { A.state.dir.dept = ''; A.state.dir.q = ''; A.state.dir.tab = 'people'; }
    A.audit('切换身份', '切换为 ' + A.name(uid) + '（' + A.ROLE_LABEL[A.roleKey(uid)] + '）');
    A.save();
    A.render();
    window.scrollTo(0, 0);
    A.toast('已切换为 ' + A.name(uid) + ' · ' + A.ROLE_LABEL[A.roleKey(uid)]);
    return true;
  };

  A.openIdentity = function () {
    const groups = { frontline: [], ops: [], manager: [], admin: [] };
    A.IDENTITIES.forEach(function (u) { groups[A.roleKey(u)].push(u); });
    const html = '<p class="muted small idintro">演示环境可切换不同身份体验角色差异；切换后草稿、检索条件、云网办公对话与工作台待办均按登录人隔离，不会串号。</p>' +
      '<div class="idgrid">' + ['frontline', 'ops', 'manager', 'admin'].map(function (k) {
        return '<div class="idcol role-' + k + '"><h4><span class="iddot"></span>' + A.ROLE_LABEL[k] + '</h4><p class="muted small">' + A.ROLE_DESC[k] + '</p>' +
          groups[k].map(function (u) {
            const usr = A.user(u);
            const off = !(A.accountActive ? A.accountActive(u) : true);
            return '<button class="idbtn' + (u === A.state.uid ? ' on' : '') + (off ? ' off' : '') + '" data-act="pick-id" data-uid="' + u + '"' + (off ? ' data-off="1" title="账号已停用：点击会被拒绝"' : '') + '>' +
              A.avHTML(u, usr.name, 'person', 'av-sm') +
              '<span class="idbtn-main"><b>' + esc(usr.name) + (off ? ' <span class="tag danger">已停用</span>' : '') + (u === A.state.uid ? ' <span class="tag primary">当前</span>' : '') + '</b>' +
              '<small>' + esc(usr.position) + ' · ' + esc(usr.dept) + '</small></span></button>';
          }).join('') + '</div>';
      }).join('') + '</div>';
    A.modal({ title: '切换演示身份', body: html, wide: true, foot: '<span class="muted small">当前身份：' + esc(A.name(A.state.uid)) + '（' + esc(A.ROLE_LABEL[A.roleKey(A.state.uid)]) + '）</span>' });
  };

  /* ---------------- 通用弹窗 ---------------- */
  A.modal = function (o) {
    if (!$('#modalRoot').classList.contains('open')) A.ui.modalTrigger = document.activeElement;
    const root = $('#modalRoot');
    root.innerHTML = '<div class="mask" data-act="modal-mask"><div class="modal' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
      '<header class="mhead"><h3>' + esc(o.title) + '</h3><button class="iconbtn" data-act="modal-close" aria-label="关闭">' + A.ic('close', 18) + '</button></header>' +
      '<div class="mbody">' + o.body + '</div>' +
      (o.foot ? '<footer class="mfoot">' + o.foot + '</footer>' : '') +
      '</div></div>';
    root.classList.add('open');
    document.body.classList.add('modal-open');
    root.querySelector('[data-act="modal-close"]').focus({ preventScroll: true });
  };
  A.closeModal = function () {
    A.workbench.cancelDialog();
    const root = $('#modalRoot');
    root.classList.remove('open');
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (A.ui.modalTrigger && A.ui.modalTrigger.isConnected) A.ui.modalTrigger.focus({ preventScroll: true });
    A.ui.modalTrigger = null;
  };

  /* 工作台详情返回 / 分类筛选 / 分页 */
  A.actions['ev-back'] = function () {
    A.state.work.detail = '';
    A.save();
    A.render();
    window.scrollTo(0, 0);
    const main = $('#main'); if (main) main.scrollTop = 0;
  };
  A.actions['wb-page'] = function (el) {
    const v = parseInt(el.getAttribute('data-v'), 10) || 1;
    A.state.work.page = Math.max(1, v);
    A.save();
    const list = $('#eventList');
    if (list) {
      list.innerHTML = A.eventListHTML();
      const main = $('#main'); if (main) main.scrollTop = 0;
      const wb = document.querySelector('.wbmain');
      if (wb) wb.scrollIntoView({ block: 'start' });
    }
  };
  A.actions['focus'] = function (el) {
    const f = el.getAttribute('data-f') || 'all';
    const w = A.wbNorm();
    w.detail = '';
    w.filter = f;
    w.tab = f === 'all' ? 'all' : 'following';
    w.page = 1;
    A.save();
    A.render();
    window.scrollTo(0, 0);
  };

  /* ---------------- 全局事件委托 ---------------- */
  document.addEventListener('click', function (e) {
    const t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    const act = t.getAttribute('data-act');
    if (act === 'modal-mask') { if (e.target === t) A.closeModal(); return; }
    const fn = A.actions[act];
    if (fn) { e.preventDefault(); fn(t, e); }
  });
  document.addEventListener('change', function (e) {
    const t = e.target;
    if (!t.getAttribute || t.getAttribute('data-act') !== 'order-draft-cid') return;
    /* 工单草稿：勾选/取消提取范围（只改草稿的 scope，点「重新提取」才生效；不重新渲染，避免打断输入） */
    const oid = t.getAttribute('data-oid');
    const cid = t.getAttribute('data-cid');
    const d = A.orderDraftGet(oid, A.state.uid);
    if (!d) return;
    const cur = (Array.isArray(d.scope) ? d.scope : []).slice();
    const i = cur.indexOf(cid);
    if (t.checked && i < 0) cur.push(cid);
    if (!t.checked && i >= 0) cur.splice(i, 1);
    d.scope = cur.sort();
    A.save();
    const tip = document.getElementById('orderDraftTip_' + oid);
    if (tip) tip.textContent = '范围已选 ' + (d.scope.join(' / ') || '未选任何会话') + '，点「重新提取」生效';
    A.toast('提取范围已改：' + (d.scope.join(' / ') || '未选任何会话'));
  });
  document.addEventListener('input', function (e) {
    if (e.target.id === 'workQ') {
      A.state.work.q = e.target.value;
      A.state.work.page = 1;
      A.workbench.refreshCounts();
      const el = $('#eventList');
      if (el) el.innerHTML = A.eventListHTML();
    }
    /* 工单草稿的人工备注：边写边存 A.state.drafts，重新提取 / 重新生成都不会覆盖 */
    if (e.target.id === 'orderDraftNote') {
      const d = A.orderDraftGet(e.target.getAttribute('data-oid'), A.state.uid);
      if (d) { d.note = e.target.value; A.save(); }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      const dialog = $('#modalRoot [role="dialog"]');
      if (dialog) {
        const nodes = Array.from(dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')).filter(function (x) { return x.getClientRects().length; });
        const pos = nodes.indexOf(document.activeElement);
        if (nodes.length && (pos < 0 || (e.shiftKey ? pos === 0 : pos === nodes.length - 1))) {
          e.preventDefault();
          nodes[e.shiftKey ? nodes.length - 1 : 0].focus();
        }
      }
    }
    if (e.key === 'Escape') {
      if (A.state.chat && A.state.chat.open) { A.closeChat(); return; }
      if ($('#modalRoot').classList.contains('open')) A.closeModal();
    }
  });

  /* ---------------- 动作 ---------------- */
  A.actions['go'] = function (el) { A.go(el.getAttribute('data-route')); };
  A.actions['switch-id'] = function () { A.openIdentity(); };
  A.actions['pick-id'] = function (el) { A.closeModal(); A.switchIdentity(el.getAttribute('data-uid')); };
  A.actions['modal-close'] = function () { A.closeModal(); };
  A.actions['retry-ask'] = function (el) {
    const req = el.getAttribute('data-req');
    const old = A.state.traces.filter(function (x) { return x.id === req; })[0];
    if (!old) return;
    const o = { asOf: old.asOf || '', retryOf: req };
    if (old.cids && old.cids.length) o.cids = old.cids.slice();
    if (old.from) o.from = old.from;
    if (old.to) o.to = old.to;
    if (old.eventId) o.eventId = old.eventId;
    const tr = A.ask(old.question, o);
    tr.question = old.question;
    A.toast('已按原条件重试，生成新的请求记录 ' + tr.id);
  };
  /* ---------------- 我的待处理工单（模拟工单 · 个人清单） ----------------
   * 与助手「工单清单」同一个函数 A.myOrders(uid)：条目、状态、欠办项一致。
   * 只是个人清单：不新建工单、不走审批、不关闭工单；也不并入 A.state.todos 里个人勾选的待办。
   */
  A.myOrdersHTML = function () {
    const uid = A.state.uid;
    const u = A.user(uid);
    const list = A.myOrders(uid);
    const scope = esc(A.ordersScope(uid));
    let body = '';
    if (!list.length) {
      body = '<div class="ordempty" id="myOrdersEmpty">' + esc(A.ordersEmptyText(uid)) + '</div>';
    } else {
      body = '<div class="ordlist">' + list.map(function (o) {
        const cands = A.orderAssignCands(o, uid);
        return '<div class="orditem" data-oid="' + esc(o.id) + '">' +
          '<div class="ordtop">' +
          '<span class="ordid">' + esc(o.id) + '</span>' +
          '<span class="tag warn">待处理</span>' +
          '<span class="ordev">' + esc(o.eventId) + ' · ' + esc(o.eventTitle) + '</span>' +
          '</div>' +
          '<div class="ordtitle">' + esc(o.title) + '</div>' +
          '<dl class="orddl">' +
          '<dt>已做什么</dt><dd class="orddone">' + esc(o.doneWhat) + '</dd>' +
          '<dt>本人还欠</dt><dd class="ordowed">' + esc(o.owed) + '</dd>' +
          '<dt>何时更新</dt><dd class="ordup">' + esc(o.updatedAt || '—') + '（来源 ' + esc(o.srcs.join(' / ')) + '）</dd>' +
          '</dl>' +
          '<div class="acts ordacts">' +
          '<button class="btn sm" data-act="order-open" data-oid="' + esc(o.id) + '" data-cid="' + esc(o.cid) + '" data-mid="' + esc(o.mid) + '">定位原文</button>' +
          '<button class="btn ghost sm" data-act="order-complete" data-oid="' + esc(o.id) + '">我已完成（模拟）</button>' +
          '<button class="btn ghost sm" data-act="order-draft" data-oid="' + esc(o.id) + '">按群反馈补单（模拟）</button>' +
          cands.map(function (k) {
            return '<button class="btn ghost sm" data-act="order-assign" data-oid="' + esc(o.id) + '" data-to="' + esc(k) + '">转给 ' + esc(A.name(k)) + '（模拟）</button>';
          }).join('') +
          '</div>' +
          A.orderDraftMergedHTML(o, uid) +
          A.orderDraftHTML(o, uid) +
          '</div>';
      }).join('') + '</div>';
    }
    return '<div class="card ordcard">' +
      '<div class="ordhead"><h3 class="cardh">我的待处理工单</h3>' +
      '<span class="tag muted">模拟工单</span>' +
      '<span class="muted ordscope">当前身份：' + scope + ' · 待处理 ' + list.length + ' 条</span></div>' +
      '<div class="muted ordnote">只统计：责任人＝本人 · 状态＝待处理 · 来源消息在当前身份可读范围内。个人勾选的日常待办（加入我的待办）不计入工单，仍在下面问题卡片里；已办结、别人负责、当前身份读不到的工单不列。这是个人清单，不做新建工单 / 审批 / 关闭。</div>' +
      body +
      '<div class="muted ordnote">模拟动作（种子数据）：完成本人动作只把这条工单置为已办结，不改事件状态与结论。</div>' +
      '<div class="muted ordnote">「按群反馈补单（模拟）」只在工单上生成草稿、把新增字段补进工单：不新建工单、不走审批流、不关闭工单、不发任何群消息；没依据的字段留空 / 待核实。</div>' +
      '</div>';
  };
  A.actions['order-open'] = function (el) {
    const oid = el.getAttribute('data-oid');
    const cid = el.getAttribute('data-cid');
    const mid = el.getAttribute('data-mid');
    const o = A.order(oid);
    const m = mid ? A.msg(mid) : null;
    const uid = A.state.uid;
    if (m && !A.canReadCid(m.cid, uid)) { A.toast('当前身份读不到这条来源消息所在会话，不能定位原文'); return; }
    if (!cid && !mid) { A.toast('这条工单没有可定位的来源消息'); return; }
    A.audit('工单定位原文（模拟）', (oid || '') + ' · ' + (cid || '') + ' / ' + (mid || ''));
    A.save();
    A.openChat({ cid: m ? m.cid : cid, mid: mid || '', mode: 'read' });
    A.toast('已定位到来源消息 ' + (mid || cid) + (o ? '（' + o.id + '）' : ''));
  };
  A.actions['order-complete'] = function (el) {
    const r = A.orderComplete(el.getAttribute('data-oid'), A.state.uid);
    A.toast(r.msg);
  };
  A.actions['order-assign'] = function (el) {
    const r = A.orderAssign(el.getAttribute('data-oid'), el.getAttribute('data-to'));
    A.toast(r.msg);
  };

  /* ---------------- 工单草稿（按群反馈补单 · 模拟） ----------------
   * 只是「在已有工单上补一份草稿」：不新建工单、不走审批流、不关闭工单、不发任何消息。
   * 抽取全部走 store 里的通用规则 A.orderDraftExtract（只读当前身份可读 + 范围内 + 时点前）。
   */
  A.orderDraftMergedHTML = function (o, uid) {
    const d = A.orderDraftGet(o.id, uid);
    if (!d || !d.merged) return '';
    const rows = A.ORDER_DRAFT_FIELDS.filter(function (f) { return d.merged[f.key]; }).map(function (f) {
      const m = d.merged[f.key];
      const from = (m.mids || []).length ? '来源 ' + (m.mids || []).join(' / ') : '人工填写';
      return '<dt>' + esc(f.label) + '</dt><dd>' + esc(m.value) + ' <span class="muted small">（' + esc(from) + '）</span></dd>';
    }).join('');
    if (!rows) return '';
    return '<div class="ordmerged">' +
      '<div class="ordmhead"><span class="tag primary">已确认补入（模拟）</span>' +
      '<span class="muted small">' + esc(d.at || '') + ' 由 ' + esc(A.name(uid)) + ' 确认 · 工单状态仍是待处理</span></div>' +
      '<dl class="orddl">' + rows + '</dl></div>';
  };

  /* 前后差异：当前提取 vs 已确认字段（只补不改），并标出「已确认字段出现新说法但不覆盖」 */
  A.orderDraftDiff = function (d) {
    return A.ORDER_DRAFT_FIELDS.map(function (f) {
      const cur = (d.fields || {})[f.key] || {};
      const mg = (d.merged || {})[f.key];
      const pv = (d.prev && d.prev.values) ? (d.prev.values[f.key] || '') : '';
      const v = cur.value || '';
      let st = 'empty';
      if (mg) st = (v && v !== mg.value) ? 'confirmed-changed' : 'confirmed';
      else if (v) st = 'new';
      return { key: f.key, label: f.label, cur: v, merged: mg ? mg.value : '', prev: pv, st: st, mids: (cur.mids || []).slice() };
    });
  };

  A.orderDraftHTML = function (o, uid) {
    const d = A.orderDraftGet(o.id, uid);
    if (!d || !d.open) return '';
    const all = A.orderDraftScopeAll(uid);
    const sc = Array.isArray(d.scope) ? d.scope : [];
    const chips = function (mids) {
      return (mids || []).map(function (mid) {
        const m = A.msg(mid);
        if (!m) return '<span class="src">' + esc(mid) + '</span>';
        return '<button class="src" data-act="order-open" data-oid="' + esc(o.id) + '" data-cid="' + esc(m.cid) + '" data-mid="' + esc(mid) + '">' + esc(mid) + '</button>';
      }).join(' ');
    };
    const scopeHTML = all.map(function (cid) {
      return '<label class="dchk"><input type="checkbox" data-act="order-draft-cid" data-oid="' + esc(o.id) + '" data-cid="' + esc(cid) + '"' +
        (sc.indexOf(cid) >= 0 ? ' checked' : '') + '> ' + esc(cid) + ' · ' + esc(A.convTitle(cid)) + '</label>';
    }).join('');
    const fieldRows = A.ORDER_DRAFT_FIELDS.map(function (f) {
      const cur = (d.fields || {})[f.key] || {};
      let val;
      if (!cur.value) {
        const why = f.key === 'retest' ? '范围内没有复测结论原文，不能写成通过' : (f.key === 'owner' ? '范围内没有写明谁负责，待本人填写' : '范围内没有依据，待本人填写');
        val = '<span class="dempty">留空 / 待核实（' + esc(why) + '）</span>';
      } else {
        val = '<span class="' + (cur.state === 'conflict' ? 'dconf' : cur.state === 'manual' ? 'dman' : 'dval') + '">' + esc(cur.value) + '</span>';
      }
      return '<dt>' + esc(f.label) + '</dt><dd>' + val + ' ' + chips(cur.mids) +
        (cur.note ? '<span class="muted small"> ' + esc(cur.note) + '</span>' : '') +
        (cur.text ? '<div class="muted small dtext">原文：' + esc(cur.text) + '</div>' : '') + '</dd>';
    }).join('');
    const confHTML = (d.conflicts || []).length ? '<div class="dconflict"><b>矛盾（待核实，不选边）：</b>' +
      (d.conflicts || []).map(function (c) {
        return '<div class="dconfrow">' + esc(c.label) + '：' + c.sides.map(function (s) {
          return chips([s.mid]) + ' <span class="tag ' + (s.pol === 'neg' ? 'danger' : s.pol === 'mix' ? 'warn' : 'ok') + '">' + esc(s.val) + '</span>' +
            ' <span class="muted small">' + esc(s.name) + ' ' + esc(s.time.slice(5, 16)) + '：' + esc(s.text) + '</span>';
        }).join(' <span class="muted">vs</span> ') + '</div>';
      }).join('') + '</div>' : '';
    const visitHTML = (d.visit || []).length ? '<div class="dvisit"><b>回访线索（只记录原文，不当成回访结论）：</b>' +
      (d.visit || []).map(function (v) {
        return '<div class="dconfrow">' + chips([v.mid]) + ' <span class="muted small">' + esc(v.name) + ' ' + esc(v.time.slice(5, 16)) + '：' + esc(v.text) + '</span></div>';
      }).join('') + '</div>' : '';
    const srcHTML = (d.sources || []).length ? '<div class="dsrcs"><b>来源列表（' + (d.sources || []).length + ' 条相关原文）：</b><ul>' +
      (d.sources || []).map(function (s) {
        return '<li>' + chips([s.mid]) + ' <span class="muted">' + esc(s.cid) + ' · ' + esc(s.name) + ' · ' + esc(s.time) + '</span> ' + esc(s.text) + '</li>';
      }).join('') + '</ul></div>' : '<div class="dsrcs muted">来源列表：范围内没有相关原文（草稿各字段留空 / 待核实）。</div>';
    const diffHTML = A.orderDraftDiff(d).map(function (r) {
      if (r.st === 'new') return '<div class="ddiffrow"><span class="tag warn">新增字段</span> ' + esc(r.label) + ' = ' + esc(r.cur) + ' ' + chips(r.mids) + '</div>';
      if (r.st === 'confirmed') return '<div class="ddiffrow"><span class="tag ok">已确认·保持</span> ' + esc(r.label) + ' = ' + esc(r.merged) + '</div>';
      if (r.st === 'confirmed-changed') return '<div class="ddiffrow"><span class="tag muted">已确认·不覆盖</span> ' + esc(r.label) + '：群里有新说法 ' + esc(r.cur) + '，已确认的仍是 ' + esc(r.merged) + '</div>';
      return '<div class="ddiffrow"><span class="tag muted">空字段</span> ' + esc(r.label) + '：留空 / 待核实</div>';
    }).join('');
    const prevHTML = d.prev
      ? ('上次提取（' + esc(d.prev.asOf || '最新') + ' · ' + esc((d.prev.scope || []).join(' / ') || '未选会话') + '）→ 本次：' +
        (A.ORDER_DRAFT_FIELDS.map(function (f) {
          const a = (d.prev.values || {})[f.key] || '';
          const b = ((d.fields || {})[f.key] || {}).value || '';
          if (a === b) return '';
          return esc(f.label) + '：' + (a ? esc(a) : '留空') + ' → ' + (b ? esc(b) : '留空');
        }).filter(Boolean).join('；') || '与上次一致（没有新增或变化）'))
      : '首次生成草稿，没有上一次可对比';
    return '<div class="orddraft" data-oid="' + esc(o.id) + '">' +
      '<div class="dhead"><b>工单草稿 · 按群反馈补单</b>' +
      '<span class="tag muted">模拟草稿</span>' +
      '<span class="muted small">生成于 ' + esc(d.at || '') + ' · 时点 ' + esc(d.asOf || '最新') + ' · 相关原文 ' + esc(String(d.pool || 0)) + ' 条</span></div>' +
      '<div class="muted small">' + esc(A.ORDER_DRAFT_NOTE) + '</div>' +
      '<div class="dscope"><span class="dlabel">提取范围（只列当前身份可读的会话）</span>' + scopeHTML +
      '<span class="muted small" id="orderDraftTip_' + esc(o.id) + '">范围已选 ' + esc(sc.join(' / ') || '未选任何会话') + '，改范围后点「重新提取」生效</span></div>' +
      '<div class="muted small">时点：' + esc(d.asOf || '最新') + '（沿用界面顶部时点设置；时点之后的消息不看）</div>' +
      '<dl class="orddl dflds">' + fieldRows + '</dl>' +
      confHTML + visitHTML + srcHTML +
      '<div class="ddiff"><b>前后差异（当前提取 vs 已确认字段）：</b><div class="muted small">' + prevHTML + '</div>' + diffHTML + '</div>' +
      '<div class="dnote"><label class="dlabel" for="orderDraftNote">人工备注（重新提取 / 重新生成 / 确认都不会覆盖）</label>' +
      '<textarea id="orderDraftNote" class="chattext" data-oid="' + esc(o.id) + '" rows="2" placeholder="例如：第三条已电话确认，等监控侧截图">' + esc(d.note || '') + '</textarea></div>' +
      '<div class="dacts">' +
      '<button class="btn sm" data-act="order-draft-extract" data-oid="' + esc(o.id) + '">重新提取</button>' +
      '<button class="btn primary sm" data-act="order-draft-confirm" data-oid="' + esc(o.id) + '">只确认新增字段</button>' +
      '<button class="btn ghost sm" data-act="order-draft-cancel" data-oid="' + esc(o.id) + '">取消草稿</button>' +
      '</div>' +
      '<div class="dhint"><b>' + esc(A.ORDER_CLOSE_HINT) + '</b>：' + esc(A.ORDER_CLOSE_HINT2) + '</div>' +
      '</div>';
  };

  A.actions['order-draft'] = function (el) {
    const oid = el.getAttribute('data-oid');
    const uid = A.state.uid;
    const old = A.orderDraftGet(oid, uid);
    const scope = (old && Array.isArray(old.scope)) ? old.scope.slice() : A.orderDraftScopeAll(uid);
    const d = A.orderDraftBuild(oid, uid, scope, A.state.asOf || '');
    if (!d) { A.toast('没有这条工单：' + oid); return; }
    A.audit('生成工单草稿（模拟）', oid + ' · 范围 ' + (d.scope.join(' / ') || '—') + ' · 时点 ' + (d.asOf || '最新') + ' · 相关原文 ' + d.pool + ' 条');
    A.save();
    A.render();
    A.toast('已按群反馈生成草稿（模拟）：相关原文 ' + d.pool + ' 条；人工备注与已确认字段不会被覆盖');
  };
  A.actions['order-draft-extract'] = function (el) {
    const oid = el.getAttribute('data-oid');
    const uid = A.state.uid;
    const old = A.orderDraftGet(oid, uid);
    const scope = (old && Array.isArray(old.scope)) ? old.scope.slice() : A.orderDraftScopeAll(uid);
    const d = A.orderDraftBuild(oid, uid, scope, A.state.asOf || '');
    if (!d) { A.toast('没有这条工单：' + oid); return; }
    A.audit('重新提取工单草稿（模拟）', oid + ' · 范围 ' + (d.scope.join(' / ') || '—') + ' · 时点 ' + (d.asOf || '最新') + ' · 相关原文 ' + d.pool + ' 条');
    A.save();
    A.render();
    A.toast('已按当前范围与时点重新提取（模拟）：相关原文 ' + d.pool + ' 条');
  };
  A.actions['order-draft-confirm'] = function (el) {
    const r = A.orderDraftConfirm(el.getAttribute('data-oid'), A.state.uid);
    A.toast(r.msg);
  };
  A.actions['order-draft-cancel'] = function (el) {
    const r = A.orderDraftCancel(el.getAttribute('data-oid'), A.state.uid);
    A.toast(r.msg);
  };

})();
