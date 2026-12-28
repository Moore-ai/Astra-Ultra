/* Astra 融合版 · 消息、云网办公、通讯录、工作回顾、数据看板与系统管理 */
(function () {
  'use strict';
  const A = window.A;
  const esc = A.esc;
  const $ = (s, r) => (r || document).querySelector(s);
  const ic = A.ic;

  function RAW() { return window.CHATDATA || { users: [], conversations: [], members: [], messages: [] }; }
  function clip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; }
  function uniq(arr) { const out = []; arr.forEach(function (x) { if (x && out.indexOf(x) < 0) out.push(x); }); return out; }

  A.actions = A.actions || {};

  /* ================= 跨部门查阅申请（T24） ================= */
  A.accessPanelHTML = function (uid) {
    const list = A.accessReqs();
    if (A.roleKey(uid) !== 'manager' && !list.length) return '';
    const cands = Object.keys(A.convs).filter(function (cid) { return A.accessEligible(cid, uid); });
    const mine = list.filter(function (r) { return r.by === uid; });
    const inbox = list.filter(function (r) { return r.approver === uid && A.accessState(r) === 'pending'; });
    const toneOf = function (st) { return st === 'approved' ? 'ok' : st === 'pending' ? 'warn' : st === 'rejected' ? 'danger' : 'muted'; };
    const rowOf = function (r) {
      const st = A.accessState(r);
      const acts = [];
      if (st === 'pending' && r.approver === uid) acts.push('<button class="btn sm primary" data-act="acc-decide" data-id="' + r.id + '" data-v="1">批准</button><button class="btn sm ghost" data-act="acc-decide" data-id="' + r.id + '" data-v="0">拒绝</button>');
      if (st === 'pending' && r.by === uid) acts.push('<button class="btn sm ghost" data-act="acc-revoke" data-id="' + r.id + '">撤销申请</button>');
      if (st === 'approved') {
        acts.push('<button class="btn sm ghost" data-act="acc-revoke" data-id="' + r.id + '">撤销授权</button>');
        acts.push('<button class="btn sm ghost" data-act="acc-expire" data-id="' + r.id + '">模拟到期</button>');
      }
      return '<div class="thread accrow" data-req="' + r.id + '"><div class="thead"><b>' + esc(r.id) + '</b> <span class="tag ' + toneOf(st) + '">' + esc(A.accessStatusLabel(st)) + '</span>' +
        '<span class="muted small">' + esc(A.convTitle(r.cid)) + ' · ' + r.cid + '</span></div>' +
        '<div class="tq">用途：' + esc(r.purpose) + '</div>' +
        '<div class="tmeta muted small">窗口 ' + esc(r.from) + ' ~ ' + esc(r.to) + ' · 申请人 ' + esc(A.name(r.by)) + ' · 审批人 ' + esc(A.name(r.approver)) +
        ' · 提交 ' + esc(A.shortTime(r.createdAt)) + (r.decidedAt ? ' · 处理 ' + esc(A.shortTime(r.decidedAt)) : '') +
        (r.revokedAt ? ' · 撤销 ' + esc(A.shortTime(r.revokedAt)) : '') + (r.expiredAt ? ' · 到期 ' + esc(A.shortTime(r.expiredAt)) : '') +
        (r.note ? ' · 意见：' + esc(r.note) : '') + '</div>' +
        (acts.length ? '<div class="tacts">' + acts.join('') + '</div>' : '') + '</div>';
    };
    let body = '<p class="muted small">同部门下属参与的私聊可直接只读查看。跨部门私聊要先在这里申请：审批人批准后，只能在批准的时间窗内只读查看，不能代发；待审、被拒、撤销或到期时都看不到任何正文。</p>';
    if (cands.length) {
      body += '<div class="accform">' +
        '<label class="fld">申请对象（只列会话与参与者，不含正文）<select id="accCid" class="sel">' +
        cands.map(function (cid) {
          const ap = A.accessApprover(cid, uid);
          return '<option value="' + cid + '">' + esc(A.convTitle(cid)) + '（' + cid + '）· 审批人 ' + esc(ap ? A.name(ap) : '无') + '</option>';
        }).join('') + '</select></label>' +
        '<label class="fld">用途<input id="accPurpose" class="inp" type="text" placeholder="例如：核对产业园恢复承诺的时间点"></label>' +
        '<div class="accform-row"><label class="fld">时间窗开始<input id="accFrom" class="inp" type="text" placeholder="2026-11-03 11:05"></label>' +
        '<label class="fld">时间窗结束<input id="accTo" class="inp" type="text" placeholder="2026-11-03 11:06"></label></div>' +
        '<button class="btn primary" data-act="acc-submit">提交申请</button></div>';
    } else if (A.roleKey(uid) === 'manager') {
      body += '<p class="muted small">当前没有可申请的跨部门私聊：只对「有本部门下属参与、且参与者含其他部门」的私聊开放申请。</p>';
    }
    if (inbox.length) body += '<h4 class="cardh">待我审批（' + inbox.length + '）</h4>' + inbox.map(rowOf).join('');
    if (mine.length) body += '<h4 class="cardh">我的申请（' + mine.length + '）</h4>' + mine.map(rowOf).join('');
    return '<section class="card accesscard" id="accessPanel"><h3 class="cardh">' + ic('shield', 17) + ' 跨部门查阅申请 <span class="tag info">只读 · 按时间窗</span></h3>' + body + '</section>';
  };
  A.actions['acc-submit'] = function () {
    const r = A.accessSubmit({
      cid: (($('#accCid') || {}).value || ''), purpose: (($('#accPurpose') || {}).value || ''),
      from: (($('#accFrom') || {}).value || ''), to: (($('#accTo') || {}).value || '')
    });
    if (!r.ok) { A.toast(r.msg); return; }
    A.save(); A.render();
    A.toast('已提交 ' + r.req.id + ' 给 ' + A.name(r.req.approver) + '：待审期间看不到任何正文');
  };
  A.actions['acc-decide'] = function (el) {
    const ok = el.getAttribute('data-v') === '1';
    const r = A.accessDecide(el.getAttribute('data-id'), ok, '');
    if (!r.ok) { A.toast(r.msg); return; }
    A.save(); A.render();
    A.toast(ok ? '已批准：只在批准的时间窗内只读可见，不能代发' : '已拒绝：申请人仍看不到任何正文');
  };
  A.actions['acc-revoke'] = function (el) {
    const r = A.accessRevoke(el.getAttribute('data-id'));
    if (!r.ok) { A.toast(r.msg); return; }
    A.recheckAll();
    A.save(); A.render();
    A.toast('已撤销：旧答案、报告、看板、技能会逐条重新核权');
  };
  A.actions['acc-expire'] = function (el) {
    const r = A.accessExpire(el.getAttribute('data-id'));
    if (!r.ok) { A.toast(r.msg); return; }
    A.recheckAll();
    A.save(); A.render();
    A.toast('已模拟到期：授权失效，受限内容不再出现');
  };

  /* ================= 消息（钉钉式三栏） ================= */
  function msgsState() {
    const m = A.state.msgs = A.state.msgs || {};
    if (m.q == null) m.q = '';
    if (!m.filter) m.filter = 'all';
    if (m.ai === undefined) m.ai = null;
    if (m.selMid == null) m.selMid = '';
    return m;
  }
  function isAtMe(m, uid) {
    if (!m || m.uid === uid) return false;
    const at = String(m.at || '');
    return at === uid || at.split(/[,，;；\s]+/).indexOf(uid) >= 0;
  }
  A.msgData = function (uid) {
    const sc = A.cids(uid);
    const visible = new Map();
    sc.read.forEach(function (cid) { visible.set(cid, A.visibleMsgs(uid, cid)); });
    /* 本地新建的单聊/会商即使还没有消息也保留在会话列表里，便于直接发第一条消息 */
    const cids = Array.from(sc.read).filter(function (c) { return visible.get(c).length || !!A.state.localConvs[c]; });
    const lastTime = function (c) {
      const arr = visible.get(c);
      if (arr.length) return arr[arr.length - 1].time || '';
      return (A.state.localConvs[c] || {}).createdAt || '';
    };
    cids.sort(function (a, b) { return lastTime(b).localeCompare(lastTime(a)); });
    return { visible: visible, cids: cids };
  };
  A.msgConvListHTML = function () {
    const uid = A.state.uid, m = msgsState();
    const data = A.msgData(uid);
    const q = (m.q || '').trim().toLowerCase();
    let list = data.cids.filter(function (cid) {
      if (!q) return true;
      const last = data.visible.get(cid).slice(-1)[0] || {};
      return (A.convTitle(cid) + ' ' + cid + ' ' + (last.text || '')).toLowerCase().indexOf(q) >= 0;
    });
    if (m.filter === 'group') list = list.filter(function (cid) { return A.isGroup(cid); });
    if (m.filter === 'dm') list = list.filter(function (cid) { return !A.isGroup(cid); });
    if (m.filter === 'at') list = list.filter(function (cid) { return data.visible.get(cid).some(function (x) { return isAtMe(x, uid); }); });
    if (!list.length) return '<div class="conv-empty muted small">没有匹配的会话</div>';
    return list.map(function (cid) {
      const arr = data.visible.get(cid);
      const lm = arr.slice(-1)[0] || { time: (A.state.localConvs[cid] || {}).createdAt || '', text: '' };
      const title = A.convTitle(cid);
      const atN = arr.filter(function (x) { return isAtMe(x, uid); }).length;
      return '<button class="convitem' + (cid === m.cid ? ' on' : '') + '" data-act="pick-conv" data-cid="' + cid + '">' +
        A.avHTML(cid, title, A.isGroup(cid) ? 'group' : 'person', 'av-md') +
        '<span class="conv-main"><span class="conv-top"><b>' + esc(title) + '</b><small>' + esc(A.shortTime(lm.time)) + '</small></span>' +
        '<span class="conv-bot"><span class="csnip">' + (arr.length ? (lm.uid === uid ? '我：' : '') + esc(clip(lm.text, 30)) : '还没有消息，发一条开始会话') + '</span>' +
        (atN ? '<span class="atbadge">@我</span>' : '') + '</span></span></button>';
    }).join('');
  };
  function fmtDay(d) { return d ? (d.slice(5, 7).replace(/^0/, '') + '月' + d.slice(8, 10).replace(/^0/, '') + '日') : ''; }
  A.msgRowHTML = function (m, uid, list, sel) {
    const me = m.uid === uid;
    const u = A.user(m.uid);
    const rm = m.reply ? list.filter(function (x) { return x.mid === m.reply; })[0] : null;
    let foot = '';
    if (sel === m.mid) foot += '<span class="muted small">已选中 · 点击右上角「AI 解读」</span>';
    if (me && m.local) foot += '<span class="tag ' + (m.readAt ? 'ok' : 'muted') + '">' + (m.readAt ? '对方已读' : '已送达（模拟）') + '</span>';
    if (m.kind === 'reply') foot += '<span class="tag info">人工答复</span>';
    return '<div class="mrow' + (me ? ' me' : '') + (sel === m.mid ? ' sel' : '') + '" data-mid="' + m.mid + '">' +
      A.avHTML(m.uid, u.name, 'person', 'av-sm') +
      '<div class="mbody">' +
      '<div class="mmeta"><b>' + esc(u.name) + '</b><span class="mrole">' + esc(u.position || '') + '</span><span class="mtime">' + esc(A.shortTime(m.time)) + '</span>' +
      (isAtMe(m, uid) ? '<span class="tag primary">@我</span>' : '') + '</div>' +
      '<button class="mbubble" data-act="msg-select" data-mid="' + m.mid + '" title="点击选中后用 AI 解读">' +
      (rm ? '<span class="mquote">' + ic('link', 12) + ' ' + esc(A.name(rm.uid)) + '：' + esc(clip(rm.text, 44)) + '</span>' : '') +
      '<span class="mtext">' + esc(m.text) + '</span></button>' +
      (foot ? '<div class="mfoot">' + foot + '</div>' : '') +
      '</div></div>';
  };

  /* ---------- 消息 AI 总结 / 解读（本地规则，带引用与处理过程） ---------- */
  const TOPIC_DICT = ['专线', '复测', '回访', '割接', '故障', '告警', '卡顿', '备件', '台账', '光模块', '接续', '扇区', '负载', '工单', '验收', '方案', '进度', '日报', '周报', '客户', '高校', '产业园', '滨江', '光猫', '监控', '会议', '交接', '资源', '路由', '指标', '抢修', '总结'];
  A.msgSummary = function (cid, uid) {
    const all = A.visibleMsgs(uid, cid);
    if (!all.length) return null;
    const list = all.slice(-60);
    const names = {};
    list.forEach(function (m) { names[m.uid] = (names[m.uid] || 0) + 1; });
    const parts = Object.keys(names).sort(function (a, b) { return names[b] - names[a]; }).map(function (u) { return A.name(u); });
    const textAll = list.map(function (m) { return m.text; }).join('\n');
    const topics = TOPIC_DICT.map(function (k) { return { k: k, n: (textAll.match(new RegExp(k, 'g')) || []).length }; })
      .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 4).map(function (x) { return x.k; });
    const isQ = function (t) { return /[？?]|吗|呢|是否|怎么|谁|哪|多少|能不能|要不要/.test(t); };
    const isDone = function (t) { return !isQ(t) && /已|完成|通过|确认|恢复|解决|上传|定在|调整|接手|同步一下|均通过|处理完/.test(t); };
    const isTodo = function (t) { return !isQ(t) && /请|安排|负责|跟进|需要|待|回复|回访|核对|复测|通知|补充|发一下|麻烦|尽快|记得|盯/.test(t); };
    const pick = function (fn, n) {
      const out = [];
      for (let i = list.length - 1; i >= 0 && out.length < n; i--) if (fn(String(list[i].text || ''))) out.push(list[i]);
      return out.reverse();
    };
    const done = pick(isDone, 3), todo = pick(isTodo, 3), open = pick(isQ, 3);
    const refs = uniq(done.concat(todo).concat(open).map(function (m) { return m.mid; })).slice(0, 9);
    const steps = [
      { name: '读取会话权限', detail: 'local.perm@1.0 · 仅取当前身份可见消息', result: '可见 ' + all.length + ' 条，取最近 ' + list.length + ' 条', status: 'ok', ms: 3 },
      { name: '识别参与人', detail: 'local.segment@1.0 · 按发言人统计', result: parts.slice(0, 4).join('、') + (parts.length > 4 ? ' 等 ' : ' ') + parts.length + ' 人', status: 'ok', ms: 4 },
      { name: '提取讨论主题', detail: 'local.topic@1.0 · 关键词频次', result: topics.length ? topics.join('、') : '日常协作与信息同步', status: 'ok', ms: 5 },
      { name: '识别进展与待办', detail: 'local.extract@1.0 · 规则抽取', result: '进展 ' + done.length + ' · 待跟进 ' + todo.length + ' · 待确认 ' + open.length, status: 'ok', ms: 6 },
      { name: '生成摘要', detail: 'local.summarize@1.0 · 带引用', result: '引用 ' + refs.length + ' 条，未自动发送', status: 'ok', ms: 7 }
    ];
    const trace = { id: '', steps: steps, tools: ['local.perm@1.0', 'local.segment@1.0', 'local.topic@1.0', 'local.extract@1.0', 'local.summarize@1.0'], ms: 25, mode: '本地规则 · 摘要', intent: '群聊总结', scopeText: '范围：指定会话 ' + cid + ' ' + A.convTitle(cid) + '；仅当前身份可见消息', asOf: '', failed: false, denied: [] };
    return { n: list.length, allCount: all.length, parts: parts, topics: topics, done: done, todo: todo, open: open, refs: refs, steps: steps, trace: trace };
  };
  A.msgExplain = function (mid, cid, uid) {
    const list = A.visibleMsgs(uid, cid);
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].mid === mid) { idx = i; break; }
    if (idx < 0) return null;
    const m = list[idx];
    const prev = idx > 0 ? list[idx - 1] : null;
    const rm = m.reply ? list.filter(function (x) { return x.mid === m.reply; })[0] : null;
    const ctxMsg = rm || prev;
    const text = String(m.text || '');
    const isQ = /[？?]|吗|呢|是否|怎么|谁|哪|多少/.test(text);
    const isDone = /已|完成|通过|确认|恢复|解决|上传|定在|调整/.test(text) && !isQ;
    const topic = TOPIC_DICT.filter(function (k) { return text.indexOf(k) >= 0; }).slice(0, 3);
    const point = isQ ? ('提出待确认事项：' + clip(text, 42)) : isDone ? ('同步进展：' + clip(text, 42)) : ('同步信息：' + clip(text, 42));
    let rel, advice;
    if (m.uid === uid) { rel = '这是你发出的消息'; advice = '关注对方回复；如需跟进可在工作台同步进展。'; }
    else if (isAtMe(m, uid)) { rel = '这条消息 @ 了你，需要你关注'; advice = '建议尽快回复或确认，可在下方直接回复或到云网办公拟稿。'; }
    else {
      const t = A.state.threads.filter(function (x) { return x.anchorMid === m.mid; })[0];
      if (t && t.assignee === uid) { rel = '你负责处理该问题（' + t.id + '）'; advice = '建议结合上文核对后回复。'; }
      else { rel = '未直接提及你'; advice = isQ ? '可结合上文判断是否需要回应。' : '了解即可，必要时在云网办公继续追问。'; }
    }
    const refs = uniq([m.mid, ctxMsg ? ctxMsg.mid : '']).slice(0, 2);
    const steps = [
      { name: '读取会话权限', detail: 'local.perm@1.0 · 仅取当前身份可见消息', result: '定位到消息 ' + m.mid, status: 'ok', ms: 2 },
      { name: '读取上下文', detail: 'local.context@1.0 · 前文与引用', result: ctxMsg ? ('上文 ' + ctxMsg.mid + ' · ' + A.name(ctxMsg.uid)) : '无更早上下文', status: 'ok', ms: 3 },
      { name: '识别意图与关系', detail: 'local.intent@1.0 · 规则判定', result: (isQ ? '待确认事项' : isDone ? '进展同步' : '信息同步') + ' · ' + rel, status: 'ok', ms: 4 },
      { name: '生成解读', detail: 'local.explain@1.0 · 带引用', result: '引用 ' + refs.length + ' 条，未自动发送', status: 'ok', ms: 3 }
    ];
    const trace = { id: '', steps: steps, tools: ['local.perm@1.0', 'local.context@1.0', 'local.intent@1.0', 'local.explain@1.0'], ms: 12, mode: '本地规则 · 解读', intent: '消息解读', scopeText: '范围：指定会话 ' + cid + ' ' + A.convTitle(cid) + '；仅当前身份可见消息', asOf: '', failed: false, denied: [] };
    return { m: m, prev: prev, ctxMsg: ctxMsg, rm: rm, topic: topic, point: point, rel: rel, advice: advice, isQ: isQ, isDone: isDone, refs: refs, steps: steps, trace: trace };
  };
  function sumItems(items, res) {
    if (!items.length) return '<p class="muted small">暂未识别到此类内容。</p>';
    return '<div class="sum-list">' + items.map(function (m) {
      const ci = res.refs.indexOf(m.mid);
      return '<div class="sum-item"><span class="sum-time">' + esc(A.shortTime(m.time)) + '</span><b>' + esc(A.name(m.uid)) + '</b><span class="sum-text">' + esc(clip(m.text, 60)) + '</span>' +
        (ci >= 0 ? A.cite(m.mid, ci, 'msgai') : '') + '</div>';
    }).join('') + '</div>';
  }
  A.msgAiHTML = function (ai, cid, list, uid) {
    if (!ai) return '';
    if (ai.mode === 'summary') {
      const res = A.msgSummary(cid, uid);
      if (!res) return '';
      return '<div class="side-card msgai"><div class="side-head"><b>' + ic('ai', 15) + ' AI 总结</b><span class="tag info">本地规则</span><span class="spacer"></span><button class="iconbtn" data-act="msg-ai-close" aria-label="关闭 AI 总结">' + ic('close', 15) + '</button></div>' +
        '<div class="msgai-meta">「' + esc(A.convTitle(cid)) + '」最近 ' + res.n + ' 条可见消息 · ' + res.parts.slice(0, 4).map(esc).join('、') + (res.parts.length > 4 ? ' 等' : '') + '</div>' +
        '<p class="sum-lead">' + esc('本会话近期主要围绕「' + (res.topics.slice(0, 3).join('、') || '日常协作') + '」展开，已识别 ' + res.done.length + ' 条进展、' + res.todo.length + ' 条待跟进事项、' + res.open.length + ' 条待确认问题。') + '</p>' +
        (res.topics.length ? '<div class="sum-topics">主题：' + res.topics.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
        '<div class="sum-sec"><h5>关键进展</h5>' + sumItems(res.done, res) + '</div>' +
        '<div class="sum-sec"><h5>待跟进事项</h5>' + sumItems(res.todo, res) + '</div>' +
        '<div class="sum-sec"><h5>待确认问题</h5>' + sumItems(res.open, res) + '</div>' +
        A.aiTraceHTML(res.trace) +
        '<p class="muted small ai-disclaim">' + ic('info', 13) + ' 内容由 AI 生成，仅供参考。</p></div>';
    }
    const res = A.msgExplain(ai.mid, cid, uid);
    if (!res) return '';
    const ci = function (mid) { const i = res.refs.indexOf(mid); return i >= 0 ? A.cite(mid, i, 'msgai') : ''; };
    return '<div class="side-card msgai"><div class="side-head"><b>' + ic('ai', 15) + ' AI 解读</b><span class="tag info">本地规则</span><span class="spacer"></span><button class="iconbtn" data-act="msg-ai-close" aria-label="关闭 AI 解读">' + ic('close', 15) + '</button></div>' +
      '<div class="msgai-meta">' + esc(A.name(res.m.uid)) + ' · ' + esc(A.shortTime(res.m.time)) + ' · ' + res.m.mid + '</div>' +
      '<blockquote class="explain-q">' + esc(clip(res.m.text, 110)) + ' ' + ci(res.m.mid) + '</blockquote>' +
      '<dl class="explain-dl">' +
      '<div><dt>要点</dt><dd>' + esc(res.point) + '</dd></div>' +
      '<div><dt>上下文</dt><dd>' + (res.ctxMsg ? (res.rm ? '回复 ' + esc(A.name(res.ctxMsg.uid)) + '：' : '上一条 · ' + esc(A.name(res.ctxMsg.uid)) + '：') + esc(clip(res.ctxMsg.text, 56)) + ' ' + ci(res.ctxMsg.mid) : '没有更早的可见上下文') + '</dd></div>' +
      '<div><dt>与我的关系</dt><dd>' + esc(res.rel) + '</dd></div>' +
      '<div><dt>建议动作</dt><dd>' + esc(res.advice) + '</dd></div>' +
      '</dl>' +
      (res.topic.length ? '<div class="sum-topics">涉及主题：' + res.topic.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      A.aiTraceHTML(res.trace) +
      '<p class="muted small ai-disclaim">' + ic('info', 13) + ' 内容由 AI 生成，仅供参考。</p></div>';
  };

  A.viewMsgs = function () {
    const uid = A.state.uid;
    const m = msgsState();
    const data = A.msgData(uid);
    const cids = data.cids;
    const accPanel = A.accessPanelHTML(uid);
    if (!cids.length) {
      return '<div class="page msgpage"><div class="card empty"><span class="empty-ic">' + ic('msgs', 28) + '</span><h3>没有可查看的会话</h3><p class="muted">当前身份没有参与任何会话，或账号已停用。</p></div></div>';
    }
    if (cids.indexOf(m.cid) < 0) m.cid = cids[0];
    const cur = m.cid;
    const list = data.visible.get(cur);
    const last = list.slice(-60);
    const canWrite = A.canWriteCid(cur, uid);
    const sel = m.selMid && list.some(function (x) { return x.mid === m.selMid; }) ? m.selMid : '';
    const ai = (m.ai && m.ai.cid === cur) ? m.ai : null;
    const groupN = cids.filter(function (c) { return A.isGroup(c); }).length;
    const dmN = cids.length - groupN;
    const atN = cids.filter(function (c) { return data.visible.get(c).some(function (x) { return isAtMe(x, uid); }); }).length;
    const filters = [['all', '全部', cids.length], ['group', '群聊', groupN], ['dm', '单聊', dmN], ['at', '@我', atN]];
    let rows = '', lastDate = '';
    last.forEach(function (msg) {
      const d = A.dateOf(msg.time);
      if (d !== lastDate) { lastDate = d; rows += '<div class="date-sep"><span>' + esc(fmtDay(d)) + '</span></div>'; }
      rows += A.msgRowHTML(msg, uid, list, sel);
    });
    const title = A.convTitle(cur);
    const members = A.membersOf(cur).filter(function (x) { return !x.left || x.left > A.nowStr(); });
    const relatedThreads = A.state.threads.filter(function (t) { return t.cid === cur && A.canReadCid(t.cid, uid); }).slice(0, 5);
    const selMid = sel || (last[last.length - 1] || {}).mid || '';
    const noteT = (m.askNote && m.askNote.cid === cur) ? A.thread(m.askNote.tid) : null;
    const noteHTML = noteT ? '<div class="msgasknote" id="msgAskNote" role="status">' + ic('checkc', 17) +
      '<div class="msgasknote-main"><b>系统已自动登记问题 ' + esc(noteT.id) + '「' + esc(noteT.title) + '」</b>' +
      '<span>已分派给 ' + (noteT.assignee ? esc(A.name(noteT.assignee)) + '（' + esc(A.ROLE_LABEL[A.roleKey(noteT.assignee)] || '') + '）' : '待认领') + ' · 状态：' + esc(A.STATUS_LABEL[noteT.status] || noteT.status) + ' · 问题已生成到工作台，可在「待回复 / 待办理」中跟踪进度</span></div>' +
      '<button type="button" class="btn sm primary" data-act="asknote-go" data-t="' + esc(noteT.id) + '">去工作台查看</button>' +
      '<button type="button" class="btn sm ghost" data-act="asknote-close">知道了</button></div>' : '';
    const popHTML = '<div class="pop-head"><b>' + ic('info', 15) + ' 会话信息</b><button class="iconbtn" data-act="msg-more" aria-label="关闭会话信息" title="关闭">' + ic('close', 15) + '</button></div>' +
      '<dl class="kvdl small"><div><dt>成员</dt><dd>' + members.length + ' 人</dd></div><div><dt>可见消息</dt><dd>' + list.length + ' 条</dd></div></dl>' +
      '<div class="memberlist">' + members.slice(0, 12).map(function (mm) { return '<span class="memberchip" title="' + esc(A.name(mm.uid) + ' · ' + A.user(mm.uid).position) + '">' + A.avHTML(mm.uid, A.name(mm.uid), 'person', 'av-xs') + '<span>' + esc(A.name(mm.uid)) + '</span></span>'; }).join('') + (members.length > 12 ? '<span class="muted small">等 ' + members.length + ' 人</span>' : '') + '</div>' +
      '<div class="pop-sec"><div class="pop-title">' + ic('link', 14) + ' 相关事项与智能协作</div>' +
      (relatedThreads.length ? '<div class="side-threads">' + relatedThreads.map(function (t) {
        return '<div class="side-thread"><span class="ttitle">' + esc(t.title) + '</span><span class="tag ' + A.STATUS_TONE[t.status] + '">' + esc(A.STATUS_LABEL[t.status]) + '</span></div>';
      }).join('') + '</div>' : '<p class="muted small">该会话暂无登记的问题记录。</p>') +
      '<button class="btn sm ai block" data-act="msg-to-ai" data-cid="' + esc(cur) + '">' + ic('ai', 15) + ' 在云网办公中继续追问</button>' +
      '<p class="muted small">AI 总结与解读只基于当前身份可见消息，不改变消息已读状态，也不会自动发送任何内容。</p></div>' +
      (accPanel && A.roleKey(uid) === 'manager' ? '<div class="pop-sec pop-access">' + accPanel + '</div>' : '');
    return '<div class="page msgpage">' +
      '<div class="msgapp' + (m.mobileOpen ? ' open-chat' : '') + (ai ? ' has-ai' : '') + '" id="msgApp">' +
      '<aside class="convlist card">' +
      '<div class="convlist-head"><div class="convlist-title"><b>消息</b><span class="muted small">' + cids.length + ' 个会话</span></div>' +
      '<span class="sfield sm">' + ic('search', 14) + '<input id="msgQ" type="search" placeholder="搜索会话或消息" value="' + esc(m.q || '') + '" aria-label="搜索会话"></span>' +
      '<div class="convfilters">' + filters.map(function (f) {
        return '<button class="cfchip' + (m.filter === f[0] ? ' on' : '') + '" data-act="msg-filter" data-v="' + f[0] + '">' + f[1] + ' <em>' + f[2] + '</em></button>';
      }).join('') + '</div></div>' +
      '<div class="conv-items" id="convItems">' + A.msgConvListHTML() + '</div>' +
      '</aside>' +
      '<section class="convpane card">' +
      '<header class="convhead">' +
      '<div class="convhead-l"><button class="iconbtn convback" data-act="conv-back" aria-label="返回会话列表">' + ic('arrowl', 18) + '</button>' +
      A.avHTML(cur, title, A.isGroup(cur) ? 'group' : 'person', 'av-md') +
      '<div class="convhead-t"><h3>' + esc(title) + '</h3><div class="convmeta">' +
      '<span class="cm-ico" title="' + (A.isGroup(cur) ? '群聊' : '单聊') + ' · ' + members.length + ' 人" aria-label="' + (A.isGroup(cur) ? '群聊' : '单聊') + ' · ' + members.length + ' 人">' + ic(A.isGroup(cur) ? 'users' : 'contacts', 15) + '<em>' + members.length + '</em></span>' +
      '<span class="cm-ico" title="仅显示当前身份可读的消息" aria-label="仅显示当前身份可读的消息">' + ic('shield', 15) + '</span>' +
      '<span class="cm-ico" title="可见消息 ' + list.length + ' 条" aria-label="可见消息 ' + list.length + ' 条">' + ic('eye', 15) + '<em>' + list.length + '</em></span>' +
      '</div></div></div>' +
      '<div class="convhead-r">' +
      '<button class="hdr-ico ai" data-act="msg-ai-summary" title="AI 总结" aria-label="AI 总结">' + ic('ai', 18) + '</button>' +
      '<button class="hdr-ico" data-act="msg-ai-explain" data-mid="' + esc(selMid) + '" title="AI 解读（选中消息，默认最新一条）" aria-label="AI 解读">' + ic('doc', 18) + '</button>' +
      '<button class="hdr-ico" data-act="msg-more" title="会话信息与相关事项" aria-label="会话信息与相关事项" aria-expanded="false" aria-controls="convPop">' + ic('more', 20) + '</button>' +
      '</div></header>' + noteHTML +
      '<div class="bubbles" id="msgBubbles" aria-label="聊天记录">' + (rows || '<div class="conv-empty-msg">' + ic('msgs', 26) + '<p>还没有消息，发第一条消息开始会话吧。</p></div>') + '</div>' +
      (canWrite
        ? '<div class="bcomposer"><textarea id="msgText" rows="2" placeholder="输入消息，Ctrl + Enter 发送…" aria-label="消息输入框"></textarea>' +
        '<div class="bcomposer-side"><button class="btn primary" data-act="msg-send" data-cid="' + cur + '">' + ic('send', 15) + ' 发送</button><small class="muted">Ctrl + Enter 发送</small></div></div>'
        : '<div class="bcomposer off">' + ic('lock', 15) + ' 当前身份在「' + esc(title) + '」只读，不能发送。</div>') +
      '<div class="conv-pop" id="convPop" hidden>' + popHTML + '</div>' +
      '</section>' +
      (ai ? '<aside class="msg-ai-drawer" aria-label="AI 总结与解读">' + A.msgAiHTML(ai, cur, list, uid) + '</aside>' : '') +
      '</div></div>';
  };

  A.actions['pick-conv'] = function (el) {
    const m = msgsState();
    m.cid = el.getAttribute('data-cid');
    m.mobileOpen = true;
    m.selMid = '';
    if (m.ai && m.ai.cid !== m.cid) m.ai = null;
    A.save(); A.render();
  };
  A.actions['conv-back'] = function () { msgsState().mobileOpen = false; A.save(); A.render(); };
  A.actions['msg-filter'] = function (el) { msgsState().filter = el.getAttribute('data-v') || 'all'; A.save(); A.render(); };
  A.actions['msg-select'] = function (el) {
    const m = msgsState();
    const mid = el.getAttribute('data-mid');
    m.selMid = (m.selMid === mid) ? '' : mid;
    A.save(); A.render();
  };
  A.actions['msg-ai-summary'] = function () {
    const m = msgsState();
    m.ai = { cid: m.cid, mode: 'summary', at: A.nowStr() };
    A.audit('消息 AI 总结', A.convTitle(m.cid));
    A.save(); A.render();
  };
  A.actions['msg-ai-explain'] = function (el) {
    const m = msgsState();
    const list = A.visibleMsgs(A.state.uid, m.cid);
    const mid = el.getAttribute('data-mid') || m.selMid || (list[list.length - 1] || {}).mid;
    if (!mid) { A.toast('当前没有可解读的消息'); return; }
    m.selMid = mid;
    m.ai = { cid: m.cid, mode: 'explain', mid: mid, at: A.nowStr() };
    A.audit('消息 AI 解读', A.convTitle(m.cid) + ' · ' + mid);
    A.save(); A.render();
  };
  A.actions['msg-ai-close'] = function () {
    msgsState().ai = null;
    A.save(); A.render();
  };
  A.actions['msg-more'] = function () {
    const pop = $('#convPop');
    if (!pop) return;
    const show = pop.hidden;
    pop.hidden = !show;
    const btn = document.querySelector('.convhead [data-act="msg-more"]');
    if (btn) btn.setAttribute('aria-expanded', String(show));
  };
  /* 点击会话信息弹层以外区域时自动收起 */
  document.addEventListener('click', function (e) {
    const pop = $('#convPop');
    if (!pop || pop.hidden) return;
    if (e.target.closest && (e.target.closest('#convPop') || e.target.closest('.convhead [data-act="msg-more"]'))) return;
    pop.hidden = true;
    const btn = document.querySelector('.convhead [data-act="msg-more"]');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  });
  A.actions['msg-to-ai'] = function (el) {
    const cid = el.getAttribute('data-cid') || msgsState().cid;
    const s = A.aiState();
    s.scope = { cid: cid, asOf: '', from: '', to: '' };
    A.go('ai');
    const ta = $('#aiInput');
    if (ta) setTimeout(function () { ta.focus(); }, 60);
  };
  /* v13：一线员工在群里 @运维 或提出问题时，系统自动登记问题并分派，工作台（含待回复/待办理）立即可见 */
  A.groupMentionOps = function (cid, text, uid) {
    const list = A.membersOf(cid).filter(function (m) { return m.uid !== uid && A.accountActive(m.uid) && A.isMemberAt(cid, m.uid) && A.roleKey(m.uid) === 'ops'; });
    for (let i = 0; i < list.length; i++) { if (String(text || '').indexOf('@' + A.name(list[i].uid)) >= 0) return list[i].uid; }
    return '';
  };
  A.autoRegisterQuestion = function (cid, m, text, uid) {
    const opsUid = A.groupMentionOps(cid, text, uid);
    const isQ = /[?？]|吗|呢|是否|能否|能不能|有没有|怎么|如何|多少|哪|谁/.test(text);
    if (!opsUid && !isQ) return null;
    const clean = String(text || '').replace(/@[^\s@]+/g, ' ').replace(/\s+/g, ' ').trim();
    const firstClause = (clean.split(/[?？。!！;；\n]/)[0] || clean).trim() || clean;
    const title = A.v7Clip(firstClause, 24);
    const kind = /故障|中断|掉线|卡顿|专线|复测|丢包|告警|退服|接续|断/.test(text) ? '故障' : (/备件|台账|资源|光模块|盘点|路由/.test(text) ? '资源' : '咨询');
    const topic = /复测|验证/.test(text) ? '复测结果确认' : (/回访|客户/.test(text) ? '客户回访安排' : (/进度|开通/.test(text) ? '开通进度查询' : '群内新问题'));
    const t = A.addThread({
      eventId: '', title: title, question: text, askedBy: uid, askedAt: m.time,
      cid: cid, anchorMid: m.mid, status: opsUid ? 'open' : 'unclaimed', assignee: opsUid || '', kind: kind,
      dept: (A.user(uid).dept || ''), topic: topic,
      sources: [{ cid: cid, anchorMid: m.mid, label: A.convName(cid) || A.convTitle(cid) }]
    });
    t.auto = true; t.autoAt = m.time; t.srcMsg = m.mid;
    m.threadId = t.id; m.kind = 'question';
    const ms = A.state.msgs || (A.state.msgs = {});
    ms.askNote = { cid: cid, tid: t.id, mid: m.mid, by: uid, at: A.nowStr() };
    A.audit('群内提问自动登记', t.id + ' · ' + cid + ' · ' + m.mid + (opsUid ? ' · 分派 ' + A.name(opsUid) : ' · 待认领') + ' · ' + title);
    return t;
  };
  A.actions['msg-send'] = function (el) {
    const cid = el.getAttribute('data-cid');
    const ta = $('#msgText');
    const text = (ta ? ta.value : '').trim();
    if (!text) { A.toast('先输入消息内容'); return; }
    const uid = A.state.uid;
    if (!A.canWriteCid(cid, uid)) { A.toast('当前身份不能在该会话发送'); return; }
    const m = A.addMsg({ cid: cid, uid: uid, text: text, kind: 'chat' });
    let auto = null;
    if (A.isGroup(cid) && A.roleKey(uid) === 'frontline') auto = A.autoRegisterQuestion(cid, m, text, uid);
    A.audit('消息页发送', A.convTitle(cid) + ' · ' + text.slice(0, 24) + (auto ? ' · 自动登记 ' + auto.id : ''));
    A.save(); A.render();
    A.toast(auto ? ('已发送，并自动登记为问题 ' + auto.id + (auto.assignee ? '，已分派给 ' + A.name(auto.assignee) : '，待认领')) : ('已发送到「' + A.convTitle(cid) + '」'));
  };
  A.actions['asknote-go'] = function (el) {
    const t = A.thread(el.getAttribute('data-t'));
    if (!t) return;
    const uid = A.state.uid;
    A.state.work.filter = t.askedBy === uid ? 'reply' : (t.assignee === uid ? 'handle' : 'all');
    A.state.work.q = ''; A.state.work.detail = ''; A.state.work.scope = ''; A.state.work.scopeList = [];
    const all = A.workEntries(A.state.work.filter);
    const idx = all.findIndex(function (x) { return x.id === t.id; });
    A.state.work.page = Math.max(1, Math.floor((idx < 0 ? 0 : idx) / A.WB_PAGE_SIZE) + 1);
    A.go('work');
    A.toast('已定位到工作台问题 ' + t.id);
  };
  A.actions['asknote-close'] = function () {
    const ms = A.state.msgs || (A.state.msgs = {});
    ms.askNote = null;
    A.save(); A.render();
  };
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'msgQ') {
      msgsState().q = e.target.value;
      const box = $('#convItems');
      if (box) box.innerHTML = A.msgConvListHTML();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.id === 'msgText' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const btn = document.querySelector('[data-act="msg-send"]');
      if (btn) A.actions['msg-send'](btn);
    }
    if (e.target && e.target.id === 'aiInput' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      A.actions['ai-send']();
    }
  });

  /* ================= 云网办公（AI 工作台） ================= */
  A.aiState = function () {
    const s = A.state.ai = A.state.ai || {};
    if (!s.scope) s.scope = { cid: '', asOf: '', from: '', to: '' };
    if (!Array.isArray(s.chats)) s.chats = [];
    if (!s.prefs) s.prefs = {};
    if (s.active == null) s.active = '';
    return s;
  };
  A.aiPref = function (uid) {
    const s = A.aiState();
    if (!s.prefs[uid]) {
      const u = A.user(uid);
      const seeds = {
        frontline: ['我是' + u.dept + '的' + u.position + '，优先关注客户反馈与回访进度', '对外说明不要承诺未经确认的恢复时间'],
        ops: ['我负责运维处理，回复前先核对证据与复测结果', '正式答复需要我人工确认后才发送'],
        manager: ['我关注团队未决、重开与跨群后续风险', '看板与简报只统计我有权读取的线程'],
        admin: ['我只查看脱敏运行信息，不读取业务原文']
      }[A.roleKey(uid)] || [];
      const own = A.state.skillList.filter(function (k) { return k.owner === uid && k.status === 'on'; }).map(function (k) { return k.id; });
      s.prefs[uid] = {
        style: 'concise', memoryOn: true,
        memory: seeds.map(function (t, i) { return { id: 'M' + (i + 1), text: t, at: A.nowStr() }; }),
        pinned: [], skills: own
      };
    }
    const p = s.prefs[uid];
    if (!Array.isArray(p.memory)) p.memory = [];
    if (!Array.isArray(p.pinned)) p.pinned = [];
    if (!Array.isArray(p.skills)) p.skills = [];
    if (!p.style) p.style = 'concise';
    if (p.memoryOn == null) p.memoryOn = true;
    return p;
  };
  A.aiChatsOf = function (uid) {
    return A.aiState().chats.filter(function (c) { return c.uid === uid; }).sort(function (a, b) { return String(b.at || '').localeCompare(String(a.at || '')); });
  };
  A.aiActiveChat = function (uid) {
    const s = A.aiState();
    if (s.active === '__new__') return null;
    if (s.active) {
      const c = s.chats.filter(function (x) { return x.id === s.active && x.uid === uid; })[0];
      if (c) return c;
    }
    const list = A.aiChatsOf(uid);
    if (list.length) { s.active = list[0].id; return list[0]; }
    s.active = '';
    return null;
  };
  A.aiEnsureChat = function (uid) {
    const cur = A.aiActiveChat(uid);
    if (cur) return cur;
    const s = A.aiState();
    s.seq = (s.seq || 0) + 1;
    let id = 'AC-' + s.seq;
    while (s.chats.some(function (c) { return c.id === id; })) { s.seq++; id = 'AC-' + s.seq; }
    const chat = { id: id, uid: uid, title: '', at: A.nowStr(), msgs: [] };
    s.chats.push(chat);
    s.active = id;
    return chat;
  };
  A.aiOpts = function () {
    const uid = A.state.uid, s = A.aiState();
    const rd = Array.from(A.cids(uid).read);
    const cid = (s.scope.cid && rd.indexOf(s.scope.cid) >= 0) ? s.scope.cid : '';
    return { cids: cid ? [cid] : rd, asOf: s.scope.asOf || '', from: s.scope.from || '', to: s.scope.to || '' };
  };
  A.aiScopeInfo = function () {
    const uid = A.state.uid, s = A.aiState();
    const rd = Array.from(A.cids(uid).read);
    const cid = (s.scope.cid && rd.indexOf(s.scope.cid) >= 0) ? s.scope.cid : '';
    const asOf = A.normAsOf(s.scope.asOf || '') || '';
    const rangeShort = (s.scope.from || s.scope.to) ? ((s.scope.from || '最早') + ' ~ ' + (s.scope.to || '最新')) : '';
    return {
      cid: cid,
      scopeShort: cid ? (A.convTitle(cid) + '（' + cid + '）') : ('全部可见会话（' + rd.length + ' 个）'),
      asOfShort: asOf ? A.shortTime(asOf) : '最新',
      rangeShort: rangeShort
    };
  };
  A.aiApplyPref = function (tr) {
    const pref = A.aiPref(tr.uid);
    if (pref.memoryOn && pref.memory.length && !tr.failed) {
      tr.steps.push({ name: '应用个人偏好', detail: 'pref@' + tr.uid + ' · 记忆 ' + pref.memory.length + ' 条 · 风格 ' + (pref.style === 'detail' ? '详细' : '简洁'), result: clip(pref.memory[0].text, 36), status: 'ok', ms: 1 });
      tr.ms = (tr.ms || 0) + 1;
      if (String(tr.mode).indexOf('个人偏好') < 0) tr.mode = String(tr.mode) + ' · 已应用个人偏好';
    }
  };
  A.aiPushUser = function (chat, text) {
    chat.msgs.push({ role: 'user', text: text, at: A.nowStr() });
    chat.at = A.nowStr();
    const userCount = chat.msgs.filter(function (m) { return m.role === 'user'; }).length;
    if (userCount === 1) chat.title = clip(text, 22);
  };
  A.aiPushAi = function (chat, tr, at) {
    chat.msgs.push({ role: 'ai', traceId: tr.id, at: at || A.nowStr() });
    chat.at = A.nowStr();
  };
  A.aiAsk = function (question, extraOpts) {
    const uid = A.state.uid;
    const chat = A.aiEnsureChat(uid);
    A.aiPushUser(chat, question);
    const opts = Object.assign(A.aiOpts(), extraOpts || {});
    const tr = A.ask(question, opts);
    tr.question = question;
    tr.aiChat = chat.id;
    A.aiApplyPref(tr);
    A.aiPushAi(chat, tr);
    A.audit('云网办公提问', tr.id + ' · ' + clip(question, 24));
    A.save();
    return { chat: chat, tr: tr };
  };
  /* 构造一条本地规则处理轨迹（与 A.ask 的结构一致，进入对话后可展开处理过程） */
  A.aiLocalTrace = function (o) {
    const uid = A.state.uid;
    const baseOpts = A.aiOpts();
    // 个人任务与简报按身份汇总，引用范围与正文保持一致。
    const opts = Object.assign({}, baseOpts, { cids: o.cids || Array.from(A.cids(uid).read) });
    const ctx = A.queryCtx(opts);
    const asOf = opts.asOf || '';
    const steps = (o.steps || []).map(function (s) { return Object.assign({ status: 'ok' }, s); });
    const refs = uniq((o.refs || []).map(function (mid) {
      const m = A.msg(mid);
      if (!m) return '';
      if (!A.canReadCid(m.cid, uid)) return '';
      if (ctx.cids.indexOf(m.cid) < 0) return '';
      if (asOf && m.time > asOf) return '';
      if (opts.from && m.time < opts.from) return '';
      if (opts.to && m.time > opts.to + ' 23:59:59') return '';
      return mid;
    })).slice(0, 12);
    const tr = {
      id: A.nextReq(), at: A.nowStr(), startedAt: A.nowStr(), uid: uid, question: o.question || '',
      mode: o.mode || '本地规则 · 未调用在线模型', event: o.eventId || '', intent: o.intent || '查询',
      scopeText: o.scopeText || ctx.scopeText, asOf: o.asOf != null ? o.asOf : (ctx.asOf || ''),
      steps: steps, refs: refs, answer: o.answer || '', missing: o.missing || [], failed: false, retryOf: '',
      skill: '', subs: [], stats: null, restricted: ctx.restricted, denied: ctx.denied.slice(), from: ctx.from, to: ctx.to,
      tools: o.tools || ['local.perm@1.0', 'local.extract@1.0', 'local.answer@1.0'],
      ms: steps.reduce(function (a, s) { return a + (s.ms || 0); }, 0),
      cids: ctx.requested.slice(), brief: A.traceBrief(o.question || '', { cids: ctx.requested || [] })
    };
    A.state.traces.unshift(tr);
    if (A.state.traces.length > 60) A.state.traces.length = 60;
    return tr;
  };
  A.aiPickSummaryCid = function () {
    const uid = A.state.uid, s = A.aiState();
    const rd = A.cids(uid).read;
    if (s.scope.cid && rd.has(s.scope.cid) && A.isGroup(s.scope.cid) ) return s.scope.cid;
    let best = '', bestN = 0;
    rd.forEach(function (cid) {
      if (!A.isGroup(cid)) return;
      const n = A.visibleMsgs(uid, cid).length;
      if (n > bestN) { bestN = n; best = cid; }
    });
    return best;
  };
;
  /* v13：指定群聊 + 最近 N 天（按该群最新可见消息日回溯；默认 7 天）的消息总结 */
  A.msgSummaryRange = function (cid, uid, from, to) {
    const all = A.visibleMsgs(uid, cid);
    const list = all.filter(function (m) { const d = String(m.time || '').slice(0, 10); return d >= from && d <= to; });
    if (!list.length) {
      return { n: 0, allCount: all.length, parts: [], topics: [], done: [], todo: [], open: [], refs: [], steps: [
        { name: '读取会话权限', detail: 'local.perm@1.0 · 仅取当前身份可见消息', result: '区间内可见 0 条', status: 'ok', ms: 2 }
      ], from: from, to: to };
    }
    const names = {};
    list.forEach(function (m) { if (m.uid) names[m.uid] = (names[m.uid] || 0) + 1; });
    const parts = Object.keys(names).sort(function (a, b) { return names[b] - names[a]; });
    const textAll = list.map(function (m) { return String(m.text || ''); }).join('\n');
    const DICT = ['专线', '复测', '回访', '割接', '故障', '告警', '卡顿', '丢包', '备件', '台账', '光模块', '接续', '扇区', '负载', '工单', '验收', '方案', '进度', '日报', '周报', '客户', '高校', '产业园', '滨江', '临港', '青湖', '光猫', '监控', '会议', '视频', '交接', '资源', '路由', '指标', '抢修', '总结', '园区', '分时', '终端'];
    const topics = DICT.map(function (k) { return { k: k, n: (textAll.match(new RegExp(k, 'g')) || []).length }; })
      .filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 5).map(function (x) { return x.k; });
    const isQ = function (t) { return /[？?]|吗|呢|是否|怎么|谁|哪|多少|能不能|要不要|行吗/.test(t); };
    const merged = function (t) { return /刚才有人问进度|留份过程记录|这版是过程稿|按时间合在一起/.test(t); };
    const doneRe = /恢复正常|复测通过|通过复测|均通过|已恢复|已完成|已解决|核对完成|接续完成|已上传|已调整|已修复|闭环|排查完成|恢复完成|验证通过|已确认恢复|确认恢复|均正常|已定位|业务正常|已提交|已交接/;
    const doneBad = /还没|尚未|未查明|未完成|待确认|待核|预计|请|麻烦|前交|前提交|跟进|安排|记得|通知|提醒|写清楚|准备先|我想|你看行吗|行不行|吗/;
    const isDone = function (t) {
      return t.length <= 120 && !isQ(t) && !merged(t) && doneRe.test(t) && !doneBad.test(t);
    };
    const todoRe = /请你|请把|请于|前交|前给|前提交|提交|写清楚|尽快|安排|负责|跟进|麻烦|记得|通知|提醒|需要|回访|复测|核对|确认一下|发一下|补充|顺带|别忘|一并|盯|交接|上传|整理|补齐/;
    const isTodo = function (t) {
      return t.length >= 18 && t.length <= 120 && !merged(t) && !isQ(t) && todoRe.test(t) && !/后备箱|提醒我一下/.test(t);
    };
    const isOpen = function (t) { return t.length >= 8 && t.length <= 100 && isQ(t) && !merged(t); };
    const pick = function (fn, n) {
      const out = [], seenTxt = {};
      for (let i = list.length - 1; i >= 0 && out.length < n; i--) {
        const tx = String(list[i].text || '');
        if (!fn(tx)) continue;
        const k = tx.replace(/\s+/g, '').slice(0, 28);
        if (seenTxt[k]) continue;
        seenTxt[k] = 1; out.push(list[i]);
      }
      return out.reverse();
    };
    const done = pick(isDone, 3), todo = pick(isTodo, 3), open = pick(isOpen, 2);
    const refs = uniq(done.concat(todo).concat(open).map(function (m) { return m.mid; })).slice(0, 10);
    const steps = [
      { name: '读取会话权限', detail: 'local.perm@1.0 · 仅取当前身份可见消息', result: '区间内可见 ' + list.length + ' 条（全部 ' + all.length + ' 条）', status: 'ok', ms: 3 },
      { name: '按区间切分消息', detail: 'local.segment@1.0 · ' + from + ' ~ ' + to, result: '参与 ' + parts.length + ' 人', status: 'ok', ms: 4 },
      { name: '提取讨论主题', detail: 'local.topic@1.0 · 关键词频次', result: topics.length ? topics.join('、') : '日常协作与信息同步', status: 'ok', ms: 5 },
      { name: '识别进展与待办', detail: 'local.extract@1.0 · 规则抽取', result: '进展 ' + done.length + ' · 待跟进 ' + todo.length + ' · 待确认 ' + open.length, status: 'ok', ms: 6 },
      { name: '生成摘要', detail: 'local.summarize@1.0 · 带引用', result: '引用 ' + refs.length + ' 条，未自动发送', status: 'ok', ms: 7 }
    ];
    return { n: list.length, allCount: all.length, parts: parts, topics: topics, done: done, todo: todo, open: open, refs: refs, steps: steps, from: from, to: to };
  };
  A.aiSummaryReqFor = function (cid, days) {
    const uid = A.state.uid;
    const list = A.visibleMsgs(uid, cid);
    const last = list.length ? String(list[list.length - 1].time || '').slice(0, 10) : A.today();
    return { cid: cid, days: days, from: dbAddDays(last, -(days - 1)), to: last, anchor: last };
  };
  A.aiSummaryRangeTrace = function (cid, question, req) {
    const uid = A.state.uid;
    const res = A.msgSummaryRange(cid, uid, req.from, req.to);
    const title = A.convTitle(cid);
    const span = req.from.slice(5) + ' ~ ' + req.to.slice(5);
    const spanText = '最近 ' + req.days + ' 天（' + span + '，按该群最新可见消息日回溯）';
    const scopeText = '范围：指定会话 ' + cid + ' ' + title + '；区间：' + req.from + ' ~ ' + req.to + '；仅当前身份可见消息';
    if (!res.n) {
      return A.aiLocalTrace({
        question: question, intent: '群聊总结（近 ' + req.days + ' 天）', cids: [cid],
        answer: '群聊：' + title + '（' + cid + '）\n区间：' + spanText + '\n该区间内没有当前身份可见的消息，无法总结。可确认群聊名称是否正确，或换一个时间范围再问。',
        steps: res.steps, refs: [], missing: ['该区间内的可见消息'],
        mode: '本地规则 · 群聊摘要（未调用在线模型）', scopeText: scopeText, asOf: ''
      });
    }
    const lines = [];
    lines.push('群聊：' + title + '（' + cid + '）· ' + spanText);
    lines.push('消息量：' + res.n + ' 条可见消息 · 参与 ' + res.parts.length + ' 人（' + res.parts.slice(0, 5).map(function (u) { return A.name(u); }).join('、') + (res.parts.length > 5 ? ' 等' : '') + '）');
    lines.push('主题聚焦：' + (res.topics.length ? res.topics.join('、') : '日常协作与信息同步'));
    if (res.done.length) { lines.push('关键进展：'); res.done.forEach(function (m) { lines.push('· ' + A.shortTime(m.time) + ' ' + A.name(m.uid) + '：' + clip(String(m.text || '').replace(/\s+/g, ' '), 72) + '（' + m.mid + '）'); }); }
    if (res.todo.length) { lines.push('待跟进事项：'); res.todo.forEach(function (m) { lines.push('· ' + A.shortTime(m.time) + ' ' + A.name(m.uid) + '：' + clip(String(m.text || '').replace(/\s+/g, ' '), 72) + '（' + m.mid + '）'); }); }
    if (res.open.length) { lines.push('待确认问题：'); res.open.forEach(function (m) { lines.push('· ' + A.shortTime(m.time) + ' ' + A.name(m.uid) + '：' + clip(String(m.text || '').replace(/\s+/g, ' '), 72) + '（' + m.mid + '）'); }); }
    lines.push('结论：' + spanText + '，讨论主要集中在「' + (res.topics.slice(0, 3).join('、') || '日常协作') + '」；识别到 ' + res.done.length + ' 条关键进展、' + res.todo.length + ' 条待跟进事项、' + res.open.length + ' 条待确认问题。以上仅基于当前身份可见消息，点击引用编号可回看原文。');
    const tr = A.aiLocalTrace({
      question: question, intent: '群聊总结（近 ' + req.days + ' 天）', answer: lines.join('\n'), refs: res.refs, cids: [cid],
      steps: res.steps, missing: [],
      tools: ['local.perm@1.0', 'local.segment@1.0', 'local.topic@1.0', 'local.extract@1.0', 'local.summarize@1.0'],
      mode: '本地规则 · 群聊摘要（未调用在线模型）', scopeText: scopeText, asOf: ''
    });
    return tr;
  };
  A.parseSummaryReq = function (q) {
    const s = String(q || '');
    if (!s || !/总结|汇总|摘要|要点|梳理/.test(s)) return null;
    const wantsGroup = /群|聊天|消息|讨论/.test(s);
    if (!wantsGroup) return null;
    const uid = A.state.uid, rd = A.cids(uid).read;
    let cid = '', deniedTitle = '';
    Object.keys(A.convs).forEach(function (c) {
      if (cid || deniedTitle) return;
      if (!A.isGroup(c)) return;
      const title = A.convTitle(c);
      if (!title || s.indexOf(title) < 0) return;
      if (rd.has(c)) cid = c; else deniedTitle = title;
    });
    if (!cid && !deniedTitle) {
      const sAI = A.aiState();
      if (sAI.scope && sAI.scope.cid && rd.has(sAI.scope.cid) && A.isGroup(sAI.scope.cid)) cid = sAI.scope.cid;
    }
    if (!cid && !deniedTitle) cid = A.aiPickSummaryCid();
    if (deniedTitle) return { denied: deniedTitle };
    if (!cid) return { denied: '' };
    let days = 7;
    const m = /(?:最近|近|过去)\s*([0-9一二两三四五六七八九十]+)\s*天/.exec(s);
    if (m) {
      const map = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
      days = parseInt(m[1], 10) || map[m[1]] || 7;
    } else if (/今天|今日/.test(s)) days = 1;
    else if (/最近一个月|近一个月|本月|这个月/.test(s)) days = 30;
    if (!(days >= 1 && days <= 90)) days = 7;
    return { cid: cid, days: days };
  };
  A.aiAskOrSummary = function (q) {
    const uid = A.state.uid;
    const req = A.parseSummaryReq(q);
    if (!req) {
      if (/我的待办|待我办理|我有哪些待办/.test(q)) A.aiAppendTrace(q,A.aiTodoTrace(q));
      else if (/个人简报|个人工作简报|我的工作简报/.test(q)) A.aiAppendTrace(q,A.aiBriefTrace('personal',q));
      else A.aiAsk(q);
      return false;
    }
    const chat = A.aiEnsureChat(uid);
    A.aiPushUser(chat, q);
    if (req.denied !== undefined) {
      const msg = req.denied
        ? ('无法总结：群聊「' + req.denied + '」不在当前身份的可读范围内，未读取该群消息。请切换到有权限的身份，或改问你有权查看的群聊。')
        : '当前身份没有可总结的群聊（或未在问题中指明群聊名称），无法生成群聊总结。';
      const tr = A.aiLocalTrace({ question: q, intent: '群聊总结', answer: msg, steps: [{ name: '读取会话权限', detail: 'local.perm@1.0 · 仅取当前身份可见会话', result: '授权范围外，未读取', status: 'fail', ms: 2 }], missing: ['该群聊的读取授权'], mode: '本地规则 · 群聊摘要（未调用在线模型）' });
      tr.question = q; tr.aiChat = chat.id;
      A.aiApplyPref(tr); A.aiPushAi(chat, tr);
      A.audit('云网办公 · 群聊总结被拒绝', req.denied ? ('「' + req.denied + '」不在授权范围') : '没有可总结的群聊');
      A.save();
      return true;
    }
    const win = A.aiSummaryReqFor(req.cid, req.days);
    const tr = A.aiSummaryRangeTrace(req.cid, q, win);
    tr.question = q; tr.aiChat = chat.id; tr.from = win.from; tr.to = win.to; tr.cids = [req.cid];
    A.aiApplyPref(tr); A.aiPushAi(chat, tr);
    A.audit('云网办公 · 群聊总结', tr.id + ' · ' + req.cid + ' · ' + win.from + ' ~ ' + win.to + ' · ' + req.days + ' 天');
    A.save();
    return true;
  };
  A.aiMyNeedsTrace = function (question) {
    const uid = A.state.uid;
    const readable = A.state.threads.filter(function (t) { return t.askedBy === uid && A.canReadCid(t.cid, uid); })
      .sort(function (a, b) { return String(b.askedAt || '').localeCompare(String(a.askedAt || '')); });
    const isDone = function (t) { return t.status === 'resolved' || t.status === 'confirmed'; };
    const open = readable.filter(function (t) { return !isDone(t); });
    const done = readable.filter(isDone);
    const lines = [];
    lines.push('我的需求台账 · ' + A.name(uid) + '（' + A.ROLE_LABEL[A.roleKey(uid)] + ' · ' + A.user(uid).dept + '）');
    lines.push('· 共 ' + readable.length + ' 条我提出的需求：推进中 ' + open.length + ' 条，已解决或已确认 ' + done.length + ' 条。');
    if (open.length) {
      lines.push('推进中：');
      open.slice(0, 6).forEach(function (t) {
        lines.push('· [' + A.STATUS_LABEL[t.status] + '] ' + t.title + '：' + clip(t.question, 40) + '（' + t.id + ' · 责任人 ' + (t.assignee ? A.name(t.assignee) : '未指派') + '）');
      });
    }
    if (done.length) {
      lines.push('已结案（最近 ' + Math.min(3, done.length) + ' 条）：');
      done.slice(0, 3).forEach(function (t) {
        lines.push('· [' + A.STATUS_LABEL[t.status] + '] ' + t.title + (t.verify ? '（验证：' + clip(t.verify, 36) + '）' : ''));
      });
    }
    lines.push('结论：' + (open.length ? '当前有 ' + open.length + ' 条需求仍在推进，建议优先跟进等待确认或责任人未回复的事项。' : '你提出的需求均已结案，可在工作回顾中查看并导出个人工作报告。'));
    const refs = readable.slice(0, 8).map(function (t) { return t.anchorMid; });
    return A.aiLocalTrace({
      question: question, intent: '我的需求进展', answer: lines.join('\n'), refs: refs,
      steps: [
        { name: '读取我的需求', detail: 'local.perm@1.0 · 仅当前身份可读的问题记录', result: '我提出 ' + readable.length + ' 条', ms: 3 },
        { name: '汇总状态与责任人', detail: 'local.extract@1.0 · 区分推进中与已结案', result: '推进中 ' + open.length + ' · 已结案 ' + done.length, ms: 4 },
        { name: '生成需求台账', detail: 'local.answer@1.0 · 不自动通知他人', result: '来源 ' + uniq(refs).length + ' 条', ms: 3 }
      ],
      tools: ['local.perm@1.0', 'local.extract@1.0', 'local.answer@1.0'],
      mode: '本地规则 · 需求台账（未调用在线模型）'
    });
  };
  A.aiTodoTrace = function (question) {
    const uid = A.state.uid, rk = A.roleKey(uid);
    const readable = A.state.threads.filter(function (t) { return A.canReadCid(t.cid, uid); });
    const mine = readable.filter(function (t) {
      if (t.assignee === uid && t.status !== 'resolved' && t.status !== 'confirmed') return true;
      if (t.askedBy === uid && (t.status === 'replied' || t.status === 'partial')) return true;
      if (t.status === 'unclaimed' && rk === 'ops') return true;
      return false;
    });
    const personal = A.state.todos.filter(function (x) { return x.by === uid; }).map(function (x) {
      const id = String(x.key || '').replace(/^todo\|/, '');
      const t = A.thread(id);
      return t && A.canReadCid(t.cid, uid) ? t : null;
    }).filter(Boolean);
    const lines = [];
    lines.push('待我办理事项 · ' + A.name(uid) + '（' + A.ROLE_LABEL[rk] + '）');
    if (mine.length) {
      mine.forEach(function (t) {
        const act = A.threadAction(t, uid);
        lines.push('· [' + act.label + '] ' + t.title + '：' + clip(t.question, 44) + '（' + t.id + ' · ' + A.STATUS_LABEL[t.status] + '）');
      });
    }
    if (personal.length) {
      lines.push('我勾选的个人待办：');
      personal.forEach(function (t) { lines.push('· ' + t.title + '（' + t.id + '）'); });
    }
    if (!mine.length && !personal.length) lines.push('当前没有待你办理的事项。');
    lines.push('结论：共 ' + (mine.length + personal.length) + ' 条待办，其中问题记录 ' + mine.length + ' 条、个人勾选待办 ' + personal.length + ' 条。建议优先处理「待我确认」「待我回复」与重开事项。');
    const refs = uniq(mine.concat(personal).map(function (t) { return t.anchorMid; }));
    return A.aiLocalTrace({
      question: question, intent: '待办提取', answer: lines.join('\n'), refs: refs,
      steps: [
        { name: '读取我负责与我提出的问题', detail: 'local.perm@1.0 · 仅当前身份可读的问题记录', result: '候选 ' + readable.length + ' 条', ms: 3 },
        { name: '匹配待我办理规则', detail: 'local.todo@1.0 · 责任人 / 待确认 / 待认领', result: '待我办理 ' + mine.length + ' 条', ms: 4 },
        { name: '合并个人待办勾选', detail: 'local.todo@1.0 · 仅本人勾选', result: '个人待办 ' + personal.length + ' 条', ms: 2 },
        { name: '生成待办清单', detail: 'local.answer@1.0 · 不改变任何问题状态', result: '来源 ' + uniq(refs).length + ' 条', ms: 3 }
      ],
      tools: ['local.perm@1.0', 'local.todo@1.0', 'local.answer@1.0'],
      mode: '本地规则 · 待办提取（未调用在线模型）'
    });
  };
  A.aiBriefTrace = function (kind, question) {
    const uid = A.state.uid, u = A.user(uid), rk = A.roleKey(uid);
    if (kind === 'team') {
      const d = A.dash({ range: 30, scope: 'team' });
      const rateTxt = d.rateState === 'ok' ? (d.resolved.length + ' / ' + d.faults.length + ' = ' + d.rate + '%') : (d.rateState === 'missing' ? ('数据不足（缺失结局 ' + d.missingOutcome + ' 起，不计算）') : '不可计算（周期内没有故障类问题）');
      const lines = [];
      lines.push('团队工作简报 · ' + u.name + '（' + A.ROLE_LABEL[rk] + ' · ' + u.dept + '）· 近 30 天（' + d.from + ' ~ ' + d.to + '）');
      lines.push('· 新建问题 ' + d.created.length + ' 条，其中有效故障 ' + d.faults.length + ' 条；已确认解决 ' + d.resolved.length + ' 条；重新处理中 ' + d.reopened + ' 条。');
      lines.push('· 解决率：' + rateTxt);
      lines.push('· 高频主题：' + (d.topTopics.length ? d.topTopics.slice(0, 3).map(function (t) { return t.name + ' ' + t.count + ' 条（未决 ' + t.open + '）'; }).join('；') : '暂无样本'));
      lines.push('· 重点事件：' + (d.topEvents.length ? d.topEvents.slice(0, 3).map(function (e) { return e.id + ' ' + e.name + '（' + e.count + ' 条，未决 ' + e.open + '）'; }).join('；') : '暂无样本'));
      lines.push('结论：建议优先跟进未决较多的事件与重开问题；缺失结局的问题需补充验证结果后再计入解决率。另有 ' + d.hidden + ' 条无权查看的线程已排除。');
      const refs = [];
      d.topEvents.slice(0, 3).forEach(function (e) {
        A.threadsOf(e.id).forEach(function (t) { if (A.canReadCid(t.cid, uid)) refs.push(t.anchorMid); });
      });
      return A.aiLocalTrace({
        question: question, intent: '团队工作简报', answer: lines.join('\n'), refs: refs,
        steps: [
          { name: '读取团队可读范围', detail: 'local.perm@1.0 · 授权交集', result: '可读线程 ' + d.all.length + ' 条，排除 ' + d.hidden + ' 条', ms: 4 },
          { name: '汇总新建与解决', detail: 'local.stats@1.0 · 按周期统计', result: '新建 ' + d.created.length + ' · 解决 ' + d.resolved.length + ' · 重开 ' + d.reopened, ms: 6 },
          { name: '识别风险与高频主题', detail: 'local.extract@1.0 · TOP 主题与事件', result: '主题 ' + d.topTopics.length + ' 类 · 事件 ' + d.topEvents.length + ' 个', ms: 5 },
          { name: '生成团队简报', detail: 'local.answer@1.0 · 不做绩效评分', result: '来源 ' + uniq(refs).length + ' 条', ms: 4 }
        ],
        tools: ['local.perm@1.0', 'local.stats@1.0', 'local.extract@1.0', 'local.answer@1.0'],
        mode: '本地规则 · 团队简报（未调用在线模型）'
      });
    }
    const readable = A.state.threads.filter(function (t) { return A.canReadCid(t.cid, uid) && (t.askedBy === uid || t.assignee === uid || (t.replies || []).some(function (r) { return r.uid === uid; })); });
    const isDone = function (t) { return t.status === 'resolved' || t.status === 'confirmed'; };
    const done = readable.filter(isDone), open = readable.filter(function (t) { return !isDone(t); });
    const lines = [];
    lines.push('个人工作简报 · ' + u.name + '（' + A.ROLE_LABEL[rk] + ' · ' + u.dept + '）');
    lines.push('· 我提出或经手的问题共 ' + readable.length + ' 条：已完成 ' + done.length + ' 条，推进中 ' + open.length + ' 条。');
    if (done.length) { lines.push('已完成：'); done.slice(0, 4).forEach(function (t) { lines.push('· ' + t.title + '（' + A.STATUS_LABEL[t.status] + (t.verify ? ' · 验证：' + clip(t.verify, 30) : '') + '）'); }); }
    if (open.length) { lines.push('推进中：'); open.slice(0, 5).forEach(function (t) { lines.push('· ' + t.title + '（' + A.STATUS_LABEL[t.status] + ' · ' + (t.assignee === uid ? '我负责' : t.assignee ? '责任人 ' + A.name(t.assignee) : '待认领') + '）'); }); }
    lines.push('结论：' + (open.length ? '下一步优先推进 ' + open.slice(0, 2).map(function (t) { return '「' + t.title + '」'; }).join('、') + '；已完成事项可在工作回顾中导出个人工作报告。' : '当前没有推进中的事项，可在工作回顾中导出个人工作报告。'));
    const refs = readable.slice(0, 10).map(function (t) { return t.anchorMid; });
    return A.aiLocalTrace({
      question: question, intent: '个人工作简报', answer: lines.join('\n'), refs: refs,
      steps: [
        { name: '汇总我提出与经手的问题', detail: 'local.perm@1.0 · 仅当前身份可读', result: '共 ' + readable.length + ' 条', ms: 3 },
        { name: '区分已完成与推进中', detail: 'local.extract@1.0 · 按问题状态归类', result: '已完成 ' + done.length + ' · 推进中 ' + open.length, ms: 4 },
        { name: '提炼下一步', detail: 'local.plan@1.0 · 不承诺未验证时间', result: '优先事项 ' + Math.min(2, open.length) + ' 项', ms: 3 },
        { name: '生成个人简报', detail: 'local.answer@1.0 · 可写入工作回顾', result: '来源 ' + uniq(refs).length + ' 条', ms: 3 }
      ],
      tools: ['local.perm@1.0', 'local.extract@1.0', 'local.plan@1.0', 'local.answer@1.0'],
      mode: '本地规则 · 个人简报（未调用在线模型）'
    });
  };
  A.aiAppendTrace = function (question, tr) {
    const uid = A.state.uid;
    const chat = A.aiEnsureChat(uid);
    A.aiPushUser(chat, question);
    tr.aiChat = chat.id;
    A.aiApplyPref(tr);
    A.aiPushAi(chat, tr);
    A.audit('云网办公 · ' + tr.intent, tr.id + ' · ' + clip(question, 24));
    A.save();
  };
  A.AI_QUICK = function (rk) {
    const NOV = { from: '2026-11-01', to: '2026-11-30' };
    if (rk === 'manager') return [
      { title: '事件与进展', icon: 'flag', hint: '先看风险与事件', items: [
        { kind: 'ask', icon: 'flag', title: '事件进展分析', desc: 'YS-1102 现在进展如何、还缺什么', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
        { kind: 'go', icon: 'dash', title: '团队数据看板', desc: '趋势、状态分布、高频主题与下钻', route: 'dash' },
        { kind: 'myneeds', icon: 'target', title: '我的需求进展', desc: '查看我提出的需求及当前处理状态' }
      ] },
      { title: '消息与协作', icon: 'msgs', hint: '统计口径透明', items: [
        { kind: 'summary', icon: 'msgs', title: '群聊要点总结', desc: '总结当前范围或最近活跃群聊的要点与待办' },
        { kind: 'ask', icon: 'doc', title: '11 月消息量统计', desc: '当前可读范围内 11 月消息总量', q: '11 月有多少条消息？', opts: NOV },
        { kind: 'ask', icon: 'link', title: '@ 与引用统计', desc: '11 月带 @ 与带引用的消息数量', q: '11 月带 @ 和带引用的消息各有多少条？', opts: NOV }
      ] },
      { title: '报告与待办', icon: 'doc', hint: '可导出与追溯', items: [
        { kind: 'brief', v: 'team', icon: 'dash', title: '团队工作简报', desc: '近 30 天新建、解决、风险与高频主题' },
        { kind: 'brief', v: 'personal', icon: 'doc', title: '个人工作简报', desc: '汇总我提出与经手问题的进展和下一步' },
        { kind: 'ask', icon: 'scale', title: '指标口径核对', desc: '数据源没有的记录，AI 明确说无法计算', q: 'AI 拦截率是多少？', opts: NOV }
      ] }
    ];
    if (rk === 'ops') return [
      { title: '事件与进展', icon: 'flag', hint: '先看缺口与待办', items: [
        { kind: 'ask', icon: 'flag', title: '事件进展分析', desc: 'YS-1102 现在进展如何、还缺什么', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
        { kind: 'ask', icon: 'alert', title: '复测与验证缺口', desc: 'YS-1102 还缺哪些复测或验证结果', q: 'YS-1102 还缺哪些复测或验证结果？', ev: 'YS-1102' },
        { kind: 'todo', icon: 'checkc', title: '待我办理事项', desc: '待我回复、待我确认、待认领与个人待办' }
      ] },
      { title: '消息与协作', icon: 'msgs', hint: '结论必须有依据', items: [
        { kind: 'summary', icon: 'msgs', title: '群聊要点总结', desc: '总结当前范围或最近活跃群聊的要点与待办' },
        { kind: 'ask', icon: 'doc', title: '结论依据核对', desc: 'YS-1102 的当前结论依据了哪些原文', q: 'YS-1102 的当前结论依据了哪些原文？', ev: 'YS-1102' },
        { kind: 'ask', icon: 'link', title: '跨群证据核查', desc: 'YS-1102 的跨群后续证据有哪些', q: 'YS-1102 的跨群后续证据有哪些？', ev: 'YS-1102' }
      ] },
      { title: '报告与待办', icon: 'doc', hint: '归档与回顾', items: [
        { kind: 'brief', v: 'personal', icon: 'doc', title: '个人工作简报', desc: '汇总我提出与经手问题的进展和下一步' },
        { kind: 'myneeds', icon: 'target', title: '我的需求进展', desc: '查看我提出的需求及当前处理状态' },
        { kind: 'go', icon: 'review', title: '工作回顾与报告导出', desc: '查看已完成事项并导出个人工作报告', route: 'review' }
      ] }
    ];
    return [
      { title: '事件与进展', icon: 'flag', hint: '先看进展与回访', items: [
        { kind: 'ask', icon: 'flag', title: '事件进展分析', desc: 'YS-1102 现在进展如何、还缺什么', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
        { kind: 'ask', icon: 'checkc', title: '复测进度核实', desc: '三条专线到底复测完成了没有', q: '三条专线复测完成了吗？', ev: 'YS-1102' },
        { kind: 'ask', icon: 'users', title: '客户回访进展', desc: 'YS-1102 的客户回访推进到哪一步', q: 'YS-1102 的客户回访进展如何？', ev: 'YS-1102' }
      ] },
      { title: '消息与协作', icon: 'msgs', hint: '结论与依据可追溯', items: [
        { kind: 'summary', icon: 'msgs', title: '群聊要点总结', desc: '总结当前范围或最近活跃群聊的要点与待办' },
        { kind: 'ask', icon: 'link', title: '跨群证据核查', desc: 'YS-1102 的跨群后续证据有哪些', q: 'YS-1102 的跨群后续证据有哪些？', ev: 'YS-1102' },
        { kind: 'ask', icon: 'doc', title: '结论依据核对', desc: 'YS-1102 的当前结论依据了哪些原文', q: 'YS-1102 的当前结论依据了哪些原文？', ev: 'YS-1102' }
      ] },
      { title: '报告与待办', icon: 'doc', hint: '沉淀为个人回顾', items: [
        { kind: 'brief', v: 'personal', icon: 'doc', title: '个人工作简报', desc: '汇总我提出与经手问题的进展和下一步' },
        { kind: 'myneeds', icon: 'target', title: '我的需求进展', desc: '查看我提出的需求及当前处理状态' },
        { kind: 'todo', icon: 'checkc', title: '待我办理事项', desc: '待我回复、待我确认、待认领与个人待办' }
      ] }
    ];
  };
;
  /* 云网办公欢迎页：向千问办公式极简布局靠拢——问候语 + 大输入框 + 一行快捷业务胶囊 */
  A.aiChips = function (rk) {
    const NOV = { from: '2026-11-01', to: '2026-11-30' };
    if (rk === 'manager') return [
      { kind: 'ask', icon: 'flag', title: '事件进展', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
      { kind: 'brief', v: 'team', icon: 'dash', title: '团队简报' },
      { kind: 'summary', icon: 'msgs', title: '群聊总结' },
      { kind: 'myneeds', icon: 'target', title: '我的需求' },
      { kind: 'todo', icon: 'checkc', title: '待我办理' },
      { kind: 'ask', icon: 'doc', title: '消息统计', q: '11 月有多少条消息？', opts: NOV }
    ];
    if (rk === 'ops') return [
      { kind: 'ask', icon: 'flag', title: '事件进展', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
      { kind: 'summary', icon: 'msgs', title: '群聊总结' },
      { kind: 'todo', icon: 'checkc', title: '待我办理' },
      { kind: 'ask', icon: 'alert', title: '复测缺口', q: 'YS-1102 还缺哪些复测或验证结果？', ev: 'YS-1102' },
      { kind: 'ask', icon: 'doc', title: '依据核对', q: 'YS-1102 的当前结论依据了哪些原文？', ev: 'YS-1102' },
      { kind: 'brief', v: 'personal', icon: 'doc', title: '工作简报' }
    ];
    return [
      { kind: 'ask', icon: 'flag', title: '事件进展', q: 'YS-1102 高新区产业园三条专线中断现在进展如何，还缺什么？', ev: 'YS-1102' },
      { kind: 'summary', icon: 'msgs', title: '群聊总结' },
      { kind: 'myneeds', icon: 'target', title: '我的需求' },
      { kind: 'todo', icon: 'checkc', title: '待我办理' },
      { kind: 'brief', v: 'personal', icon: 'doc', title: '工作简报' },
      { kind: 'ask', icon: 'users', title: '客户回访', q: 'YS-1102 的客户回访进展如何？', ev: 'YS-1102' }
    ];
  };
  A.aiChipHTML = function (it) {
    let attrs = '';
    if (it.kind === 'ask') attrs = 'data-act="ai-quick" data-kind="ask" data-q="' + esc(it.q) + '"' + (it.ev ? ' data-ev="' + esc(it.ev) + '"' : '') + (it.opts ? ' data-opts="' + esc(JSON.stringify(it.opts)) + '"' : '');
    else if (it.kind === 'go') attrs = 'data-act="ai-quick" data-kind="go" data-route="' + esc(it.route) + '"';
    else attrs = 'data-act="ai-quick" data-kind="' + esc(it.kind) + '"' + (it.v ? ' data-v="' + esc(it.v) + '"' : '');
    return '<button class="ai-chip" ' + attrs + '><span class="aic-ic">' + ic(it.icon || 'ai', 15) + '</span>' + esc(it.title) + '</button>';
  };

  function assistantInput(welcome) {
    const uid = A.state.uid, sc = A.aiScopeInfo();
    const groups = Array.from(A.cids(uid).read).filter(cid => A.isGroup(cid));
    return `<div class="ai-bigcomposer">
      <textarea id="aiInput" rows="${welcome ? 3 : 2}" aria-label="向 AI 助手提问" placeholder="${welcome ? '输入问题，例如「帮我总结最近 7 天的群聊要点」' : '继续追问，或输入新的问题…'}"></textarea>
      <div class="ai-bigbar">
        <label class="as-scope">${ic('msgs',16)}
          <select id="asGroup" aria-label="消息检索范围" title="用于消息检索和事件分析。群聊总结默认选消息最多的群，个人待办与简报按身份汇总。">
            <option value="">全部可见会话</option>
            ${groups.map(cid => `<option value="${esc(cid)}" ${sc.cid===cid?'selected':''}>${esc(A.convTitle(cid))}</option>`).join('')}
          </select>
        </label>
        <span class="spacer"></span><span class="as-enter">Enter 发送 · Shift + Enter 换行</span>
        <button class="btn primary ai-sendbtn" data-act="ai-send" aria-label="发送" title="发送">${ic('send',19)}</button>
      </div></div>`;
  }
  document.addEventListener('change', function(e) {
    if (e.target.id !== 'asGroup') return;
    const cid = e.target.value;
    if (cid && !A.cids(A.state.uid).read.has(cid)) return;
    A.aiState().scope.cid = cid;
    A.save();
    const hint = $('#asSummary');
    if (hint) hint.textContent = summaryHint();
  });
  document.addEventListener('input', function(e) {
    if (e.target.id !== 'asFind') return;
    const q = e.target.value.trim().toLowerCase();
    let count = 0;
    document.querySelectorAll('.ai-hist').forEach(row => {
      row.hidden = !row.querySelector('b').textContent.toLowerCase().includes(q);
      if (!row.hidden) count++;
    });
    $('#asEmpty').hidden = count > 0;
  });
  function summaryHint() {
    const cid = A.aiScopeInfo().cid || A.aiPickSummaryCid();
    return cid ? A.convTitle(cid) + ' · 7天' : '暂无可见群聊';
  }
  function suggestions(rk, page) {
    const items = A.AI_QUICK(rk).flatMap(g => g.items).filter(it => it.kind !== 'summary');
    return Array.from({length:3}, (_,i) => {
      const item = items[(page*3+i)%items.length];
      return A.aiChipHTML({...item, title:item.q || item.desc});
    }).join('');
  }
  A.actions['as-refresh'] = function(el) {
    const page = Number(el.dataset.page || 0)+1;
    el.dataset.page = page;
    $('#asPrompts').innerHTML = suggestions(A.roleKey(A.state.uid),page);
  };
  A.aiWelcomeHTML = function(uid,rk) {
    const event = A.aiChips(rk)[0];
    const tasks = [
      ['msgs','群聊总结',summaryHint(),'summary'],
      ['flag','事件分析','专线中断 · YS-1102','ask'],
      ['checkc','我的待办','全部个人待办','todo'],
      ['doc','工作简报','生成个人工作简报','brief']
    ];
    return `<div class="ai-welcome"><div class="ai-welcome-inner">
      <header class="as-hero"><img src="assistant.svg" alt="">
        <div><h2>${esc(A.greet())}，${esc(A.name(uid))}</h2>
        <h1>我是你的<span>云网 AI 助手</span></h1></div>
      </header>
      ${assistantInput(true)}
      <div class="as-tasks">${tasks.map(([icon,title,desc,kind]) => `
        <button data-act="ai-quick" data-kind="${kind}" ${kind==='ask'?'data-q="'+esc(event.q)+'" data-ev="'+event.ev+'"':''}>
          <i>${ic(icon,20)}</i><b>${title}</b><small ${kind==='summary'?'id="asSummary"':''}>${esc(desc)}</small>
        </button>`).join('')}</div>
      <div class="as-title"><b>试试这样问</b><button data-act="as-refresh">↻　换一批</button></div>
      <div id="asPrompts">${suggestions(rk,0)}</div>
      </div></div>`;
  };
  /* 欢迎页底部：待我办理 / 我提出的需求 / 最近会话，直接用现有可读数据填充，避免大片留白 */
;
;
;
  A.aiMsgHTML = function (tr, m) {
    if (!tr) return '<div class="ai-msg ai"><span class="ai-orb">' + ic('ai', 16) + '</span><div class="ai-card"><div class="muted small">该回答的记录已不存在或已清理。</div></div></div>';
    const refs = tr.refs || [];
    return '<div class="ai-msg ai"><span class="ai-orb">' + ic('ai', 16) + '</span><div class="ai-card' + (tr.failed ? ' failed' : '') + '">' +
      '<div class="ai-card-head"><b>云网办公</b><span class="tag ' + (tr.failed ? 'danger' : 'ok') + '">' + (tr.failed ? '未完成' : '已完成') + '</span>' +
      '<span class="muted small">' + esc(A.shortTime(m.at || tr.at)) + ' · ' + esc(tr.intent || '') + (tr.skill ? ' · Skill ' + esc(tr.skill) : '') + '</span></div>' +
      '<div class="ai-card-body">' + A.answerHTML(tr) + '</div>' +
      (tr.missing && tr.missing.length ? '<div class="askmiss"><span class="tag warn">缺项</span>' + tr.missing.map(function (x) { return '<span class="missitem">' + esc(x) + '</span>'; }).join('') + '</div>' : '') +
      (refs.length ? '<div class="askrefs"><span class="muted small">来源</span>' + refs.map(function (mid, i) { return A.cite(mid, i, 'ai'); }).join('') + '</div>' : '') +
      A.aiTraceHTML(tr) +
      '<div class="ai-card-foot"><span class="muted small">' + ic('info', 13) + ' 内容由 AI 生成，仅供参考；不会自动通知或代发消息。</span>' +
      '<span class="ai-card-acts"><button class="link" data-act="ai-copy" data-req="' + tr.id + '">' + ic('copy', 13) + ' 复制</button>' +
      (tr.event ? '<button class="link" data-act="ai-open-event" data-ev="' + esc(tr.event) + '">去工作台查看事件</button>' : '') +
      '<button class="link" data-act="ai-regen" data-req="' + tr.id + '">重新生成</button><button class="link" data-act="as-export" data-req="' + esc(tr.id) + '">导出文本</button></span></div>' +
      '</div></div>';
  };
  A.aiThreadHTML = function (chat) {
    return '<div class="ai-thread" id="aiThread" aria-live="polite">' + chat.msgs.map(function (m) {
      if (m.role === 'user') {
        return '<div class="ai-msg user"><div class="ai-bubble user">' + esc(m.text) + '</div><span class="ai-msg-time">' + esc(A.shortTime(m.at)) + '</span></div>';
      }
      return A.aiMsgHTML(A.traceById(m.traceId), m);
    }).join('') + '</div>';
  };

  A.aiComposerHTML = function() {
    const chat = A.aiActiveChat(A.state.uid);
    const tr = A.traceById(chat.msgs[chat.msgs.length-1]?.traceId);
    const summaryCid = tr?.intent?.startsWith('群聊总结') && tr.cids?.[0];
    const follow = summaryCid ? [1,7,30].map(days => {
      const q = '总结「'+A.convTitle(summaryCid)+'」最近 '+days+' 天的群聊要点';
      return '<button class="ai-chip" data-act="as-period" data-q="'+esc(q)+'">近 '+days+' 天</button>';
    }) : tr?.event ? ['还缺哪些复测结果？','当前结论依据了哪些原文？'].map(q =>
      { const text = tr.event+' '+q; return A.aiChipHTML({kind:'ask',icon:'flag',title:q,q:text,ev:tr.event}); }) :
      [A.aiChipHTML({kind:'summary',title:'群聊总结',icon:'msgs'}),A.aiChipHTML({kind:'todo',title:'我的待办',icon:'checkc'}),A.aiChipHTML({kind:'brief',title:'个人简报',icon:'doc'})];
    return '<div class="ai-composer"><div class="as-follow">'+follow.join('')+'</div>'+assistantInput(false)+'</div>';
  };
  A.actions['as-period'] = function(el) {
    A.aiAskOrSummary(el.dataset.q);
    A.render(); A.aiAfter();
  };
  A.actions['as-export'] = function(el) {
    const tr = A.traceById(el.dataset.req);
    if (!tr || tr.uid !== A.state.uid) return;
    const body = [tr.question,tr.intent,tr.answer,'来源消息编号　'+(tr.refs || []).join('、'),'云网 AI 助手 · 仅供参考'].join('\n\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff',body],{type:'text/plain;charset=utf-8'}));
    link.download = '云网分析-'+tr.id+'.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  };
  A.viewAI = function () {
    const uid = A.state.uid, rk = A.roleKey(uid);
    if (rk === 'admin') {
      return '<div class="page aipage"><div class="card empty"><span class="empty-ic">' + ic('lock', 28) + '</span><h3>系统管理员不参与业务会话</h3><p class="muted">云网办公仅基于当前身份有权查看的消息作答；管理员请前往「系统管理」维护 Skill、模型与运行监控，或在「通讯录」查看组织信息。</p>' +
        '<p><button class="btn primary" data-act="go" data-route="admin">前往系统管理</button></p></div></div>';
    }
    const s = A.aiState();
    const pref = A.aiPref(uid);
    const chat = A.aiActiveChat(uid);
    const chats = A.aiChatsOf(uid);
    return '<div class="page aipage">' +
      '<div class="ai-shell">' +
      '<aside class="ai-side">' +
      '<div class="ai-side-head"><img src="assistant.svg" width="36" alt=""><span>云网 AI 助手</span></div>' +
      '<button class="btn primary ai-newbtn" data-act="ai-new">' + ic('plus', 16) + ' 新建对话</button>' +
      '<div class="ai-side-sec"><div class="ai-side-title">最近对话</div>' +
      (chats.length ? '<input type="search" class="inp" id="asFind" placeholder="搜索对话标题" aria-label="搜索对话标题"><div hidden id="asEmpty" class="muted small">没有匹配的对话</div>' : '') +
      (chats.length ? chats.map(function (c) {
        return '<div class="ai-hist' + (chat && c.id === chat.id ? ' on' : '') + '"><button class="ai-hist-main" data-act="ai-open" data-id="' + esc(c.id) + '"><b>' + esc(c.title || '新对话') + '</b><small>' + esc(A.shortTime(c.at)) + ' · ' + c.msgs.filter(function (m) { return m.role === 'user'; }).length + ' 问</small></button>' +
          '<button class="ai-hist-del" data-act="ai-del" data-id="' + esc(c.id) + '" aria-label="删除对话" title="删除对话">' + ic('trash', 14) + '</button></div>';
      }).join('') : '<div class="muted small ai-hist-empty">还没有对话记录</div>') + '</div>' +
      '<div class="ai-side-foot">' +
      '<button class="ai-tool" data-act="ai-pref-open">' + ic('brain', 16) + '<span>个人记忆与偏好</span></button>' +
      '<button class="ai-tool" data-act="skill-new">' + ic('puzzle', 16) + '<span>新建个人 Skill</span></button>' +
      '</div></aside>' +
      '<section class="ai-main">' +
      '<details class="ai-mhist"><summary>历史对话（' + chats.length + '）与个人设置</summary><div class="ai-mhist-body">' +
      (chats.length ? chats.slice(0, 10).map(function (c) { return '<button class="chip' + (chat && c.id === chat.id ? ' on' : '') + '" data-act="ai-open" data-id="' + esc(c.id) + '">' + esc(c.title || '新对话') + '</button>'; }).join('') : '<span class="muted small">暂无历史对话</span>') +
      '<button class="btn sm" data-act="ai-new">+ 新建对话</button><button class="btn sm" data-act="ai-pref-open">个人记忆与偏好</button><button class="btn sm" data-act="skill-new">新建个人 Skill</button></div></details>' +
      '<div class="as-top"><b>云网办公</b><span>仅检索授权消息</span><span class="spacer"></span>'+ic('shield',15)+' 不会自动发送消息</div>' +
      (chat ? A.aiThreadHTML(chat) + A.aiComposerHTML() : A.aiWelcomeHTML(uid, rk, pref)) +
      '</section>' +
      '</div></div>';
  };
  A.openPrefModal = function () {
    const uid = A.state.uid;
    const pref = A.aiPref(uid);
    const rows = pref.memory.map(function (m) {
      return '<li class="memrow"><span>' + esc(m.text) + '</span><button class="iconbtn" data-act="ai-mem-del" data-id="' + esc(m.id) + '" aria-label="删除这条记忆" title="删除">' + ic('trash', 14) + '</button></li>';
    }).join('');
    const html = '<div class="prefwrap">' +
      '<div class="prefsec"><h4>回答风格</h4><div class="prefopts">' +
      '<label class="prefopt"><input type="radio" name="prefStyle" value="concise"' + (pref.style !== 'detail' ? ' checked' : '') + '> 简洁要点<span class="muted small">先结论后依据，默认</span></label>' +
      '<label class="prefopt"><input type="radio" name="prefStyle" value="detail"' + (pref.style === 'detail' ? ' checked' : '') + '> 详细说明<span class="muted small">保留更多原文与推理说明</span></label></div></div>' +
      '<div class="prefsec"><h4>个人记忆</h4><label class="prefchk"><input type="checkbox" id="prefMemOn"' + (pref.memoryOn ? ' checked' : '') + '> 提问时参考我的长期偏好与角色记忆（仅本人可见，处理过程中会显示是否使用）</label>' +
      '<ul class="memlist" id="memList">' + (rows || '<li class="muted small">还没有个人记忆。</li>') + '</ul>' +
      '<div class="memadd"><input id="memNew" class="inp" type="text" maxlength="80" placeholder="例如：回复客户时不要承诺具体恢复时间"><button class="btn sm" data-act="ai-mem-add">添加记忆</button></div></div>' +
      '<div class="prefsec"><h4>个人 Skill</h4><p class="muted small">个人 Skill 可在云网办公左侧「新建个人 Skill」创建与调用；分享到部门或全员后由系统管理员在后台审核管理。</p></div>' +
      '</div>';
    A.modal({ title: '个人记忆与偏好', body: html, foot: '<button class="btn ghost" data-act="modal-close">取消</button><button class="btn primary" data-act="ai-pref-save">保存偏好</button>' });
  };
  A.actions['ai-new'] = function () { const s = A.aiState(); s.active = '__new__'; A.save(); A.render(); const ta = $('#aiInput'); if (ta) ta.focus(); };
  A.actions['ai-open'] = function (el) { const s = A.aiState(); s.active = el.getAttribute('data-id'); A.save(); A.render(); };
  A.actions['ai-del'] = function (el) {
    const s = A.aiState(); const id = el.getAttribute('data-id');
    s.chats = s.chats.filter(function (c) { return !(c.id === id && c.uid === A.state.uid); });
    if (s.active === id) s.active = '';
    A.save(); A.render(); A.toast('已删除该对话');
  };
  A.aiAfter = function () {
    const box = $('#aiThread');
    if (box) box.scrollTop = box.scrollHeight;
    if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) {
      const last = document.querySelector('#aiThread .ai-msg.ai:last-child');
      if (last) last.scrollIntoView({ block: 'start' });
    }
  };
  A.actions['ai-send'] = function () {
    const ta = $('#aiInput');
    const q = (ta ? ta.value : '').trim();
    if (!q) { A.toast('先写下要向云网办公提问的内容'); if (ta) ta.focus(); return; }
    if (q.length > 500) { A.toast('问题过长，请精简到 500 字以内'); return; }
    A.aiAskOrSummary(q);
    A.render();
    A.aiAfter();
  };
  A.actions['ai-quick'] = function (el) {
    const kind = el.getAttribute('data-kind');
    if (kind === 'go') { A.go(el.getAttribute('data-route')); return; }
    if (kind === 'ask') {
      const q = el.getAttribute('data-q') || '';
      let opts = {};
      try { opts = JSON.parse(el.getAttribute('data-opts') || '{}'); } catch (e) { opts = {}; }
      const ev = el.getAttribute('data-ev');
      if (ev) opts.eventId = ev;
      A.aiAsk(q, opts);
    } else if (kind === 'summary') {
      const cid = A.aiPickSummaryCid();
      if (!cid) { A.toast('当前身份没有可总结的群聊'); return; }
      const q = '总结「' + A.convTitle(cid) + '」最近 7 天的消息要点、进展与待办';
      const win = A.aiSummaryReqFor(cid, 7);
      const tr = A.aiSummaryRangeTrace(cid, q, win);
      tr.question = q; tr.from = win.from; tr.to = win.to; tr.cids = [cid];
      A.aiAppendTrace(q, tr);
    } else if (kind === 'brief') {
      const v = el.getAttribute('data-v') || 'personal';
      const q = v === 'team' ? '生成本团队工作简报' : '生成我的个人工作简报';
      A.aiAppendTrace(q, A.aiBriefTrace(v, q));
    } else if (kind === 'myneeds') {
      const q = '梳理我提出的需求及当前进展';
      A.aiAppendTrace(q, A.aiMyNeedsTrace(q));
    } else if (kind === 'todo') {
      const q = '梳理待我办理的事项';
      A.aiAppendTrace(q, A.aiTodoTrace(q));
    }
    A.save(); A.render();
    A.aiAfter();
  };
;
;
;
;
;
  A.actions['ai-copy'] = function (el) {
    const tr = A.traceById(el.getAttribute('data-req'));
    if (!tr) return;
    const txt = String(tr.answer || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { A.toast('已复制回答内容'); }, function () { A.toast('复制失败，请手动选择文本'); });
    } else A.toast('当前浏览器不支持自动复制');
  };
  A.actions['ai-regen'] = function (el) {
    const tr = A.traceById(el.getAttribute('data-req'));
    if (!tr) return;
    if (tr.intent && String(tr.intent).indexOf('群聊总结') === 0 && tr.cids && tr.cids[0] && A.canReadCid(tr.cids[0], A.state.uid)) {
      const m = /近\s*(\d+)\s*天/.exec(tr.intent);
      const win = A.aiSummaryReqFor(tr.cids[0], m ? Math.max(1, Math.min(90, +m[1])) : 7);
      const nt = A.aiSummaryRangeTrace(tr.cids[0], tr.question || '请重新总结', win);
      nt.question = tr.question || ''; nt.from = win.from; nt.to = win.to; nt.cids = [tr.cids[0]];
      const chat = A.aiEnsureChat(A.state.uid);
      A.aiPushAi(chat, nt);
      A.save(); A.render(); A.aiAfter();
      return;
    }
    A.aiAskOrSummary(tr.question || '请重新回答');
    A.render();
    A.aiAfter();
  };
  A.actions['ai-retry'] = A.actions['ai-regen'];
  A.actions['ai-open-event'] = function (el) {
    const ev = el.getAttribute('data-ev');
    if (A.roleKey(A.state.uid) === 'admin') return;
    A.state.work.tab = 'all'; A.state.work.filter = 'all'; A.state.work.q = '';
    A.state.work.detail = ev;
    A.go('work');
  };
  A.actions['ai-pref-open'] = function () { A.openPrefModal(); };
  A.actions['ai-mem-add'] = function () {
    const inp = $('#memNew');
    const t = (inp ? inp.value : '').trim();
    if (!t) { A.toast('先写下要记住的内容'); return; }
    const pref = A.aiPref(A.state.uid);
    pref.memory.push({ id: 'M' + (Date.now() % 1000000), text: t, at: A.nowStr() });
    A.save(); A.openPrefModal();
  };
  A.actions['ai-mem-del'] = function (el) {
    const pref = A.aiPref(A.state.uid);
    pref.memory = pref.memory.filter(function (m) { return m.id !== el.getAttribute('data-id'); });
    A.save(); A.openPrefModal();
  };
  A.actions['ai-pref-save'] = function () {
    const pref = A.aiPref(A.state.uid);
    const st = document.querySelector('input[name="prefStyle"]:checked');
    pref.style = st ? st.value : 'concise';
    const cb = $('#prefMemOn');
    pref.memoryOn = !!(cb && cb.checked);
    A.audit('更新个人偏好', '回答风格 ' + (pref.style === 'detail' ? '详细' : '简洁') + ' · 记忆 ' + (pref.memoryOn ? '开启' : '关闭'));
    A.save(); A.closeModal(); A.render(); A.toast('个人偏好已保存');
  };
  document.addEventListener('change', function (e) {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const a = el.getAttribute('data-act');
    if (a === 'ai-scope' || a === 'ai-asof' || a === 'ai-from' || a === 'ai-to') {
      const s = A.aiState();
      const v = el.value || '';
      if (a === 'ai-scope') s.scope.cid = v;
      if (a === 'ai-asof') s.scope.asOf = v;
      if (a === 'ai-from') s.scope.from = v;
      if (a === 'ai-to') s.scope.to = v;
      A.save(); A.render();
    }
  });

  /* ================= 通讯录 ================= */
  function dirState() {
    const d = A.state.dir = A.state.dir || {};
    if (d.dept == null) d.dept = '';
    if (d.q == null) d.q = '';
    if (!d.tab) d.tab = 'people';
    return d;
  }
  A.dirDepts = function () {
    const order = ['云网运营部', '网络监控中心', '传输维护中心', '信息化部', '政企客户部', '平台运维'];
    const cnt = {};
    Object.keys(A.users).forEach(function (u) { const d = A.users[u].dept; cnt[d] = (cnt[d] || 0) + 1; });
    const names = order.filter(function (d) { return cnt[d]; }).concat(Object.keys(cnt).filter(function (d) { return order.indexOf(d) < 0; }));
    return names.map(function (d) { return { name: d, count: cnt[d] }; });
  };
  A.dirGroups = function (uid) {
    const sc = A.cids(uid).read;
    const out = [];
    sc.forEach(function (cid) {
      if (!A.isGroup(cid)) return;
      const list = A.visibleMsgs(uid, cid);
      if (!list.length) return;
      const lm = list[list.length - 1];
      out.push({ cid: cid, title: A.convTitle(cid), members: A.membersOf(cid).length, last: lm.time, snip: A.name(lm.uid) + '：' + clip(lm.text, 48) });
    });
    out.sort(function (a, b) { return String(b.last || '').localeCompare(String(a.last || '')); });
    return out;
  };
  A.dirListHTML = function () {
    const uid = A.state.uid, d = dirState();
    const q = (d.q || '').trim().toLowerCase();
    if (d.tab === 'groups') {
      const groups = A.dirGroups(uid).filter(function (g) { return !q || (g.title + ' ' + g.cid).toLowerCase().indexOf(q) >= 0; });
      if (!groups.length) return '<div class="card empty"><span class="empty-ic">' + ic('msgs', 26) + '</span><h3>没有匹配的群聊</h3><p class="muted">清空搜索关键词后重试。</p></div>';
      return '<div class="glist">' + groups.map(function (g) {
        return '<div class="grow">' + A.avHTML(g.cid, g.title, 'group', 'av-md') +
          '<div class="grow-main"><b>' + esc(g.title) + '</b><small>' + esc(g.cid) + ' · ' + g.members + ' 位成员 · ' + esc(g.snip || '暂无可见消息') + '</small></div>' +
          '<span class="grow-meta">最近 ' + esc(A.shortTime(g.last)) + '</span>' +
          '<button class="btn sm primary" data-act="dir-open-conv" data-cid="' + g.cid + '">' + ic('msgs', 14) + ' 打开会话</button></div>';
      }).join('') + '</div>';
    }
    let list = Object.keys(A.users).map(function (u) { return A.users[u]; });
    if (d.dept) list = list.filter(function (u) { return u.dept === d.dept; });
    if (q) list = list.filter(function (u) { return (u.name + ' ' + u.dept + ' ' + u.position + ' ' + u.role + ' ' + u.uid).toLowerCase().indexOf(q) >= 0; });
    list.sort(function (a, b) { return (a.dept === b.dept ? 0 : (a.dept < b.dept ? -1 : 1)) || (a.role === b.role ? 0 : (a.role < b.role ? -1 : 1)) || (a.uid < b.uid ? -1 : 1); });
    if (!list.length) return '<div class="card empty"><span class="empty-ic">' + ic('users', 26) + '</span><h3>没有匹配的成员</h3><p class="muted">换个关键词，或选择其他部门。</p></div>';
    return '<div class="plist"><div class="prow-head"><span>姓名 / 角色</span><span>岗位</span><span>部门</span><span>直属主管</span><span>操作</span></div>' + list.map(function (u) {
      const off = !A.accountActive(u.uid);
      const rk = A.roleKey(u.uid);
      return '<div class="prow' + (off ? ' off' : '') + '" data-uid="' + u.uid + '">' +
        '<span class="prow-user">' + A.avHTML(u.uid, u.name, 'person', 'av-md') + '<span class="prow-id"><b>' + esc(u.name) + '</b><span class="rtag rt-' + rk + '">' + esc(A.ROLE_LABEL[rk]) + '</span>' + (off ? '<span class="tag muted">已停用</span>' : '') + '</span></span>' +
        '<span class="prow-cell"><small>岗位</small>' + esc(u.position) + '</span>' +
        '<span class="prow-cell"><small>部门</small>' + esc(u.dept) + '</span>' +
        '<span class="prow-cell"><small>直属主管</small>' + (u.leader ? esc(A.name(u.leader)) : '—') + '</span>' +
        '<span class="prow-acts"><button class="btn sm" data-act="dir-person" data-uid="' + u.uid + '">' + ic('eye', 14) + ' 查看资料</button>' +
        (u.uid !== uid ? '<button class="btn sm soft" data-act="dir-msg" data-uid="' + u.uid + '"' + (off ? ' disabled title="账号已停用"' : '') + '>' + ic('msgs', 14) + ' 发消息</button>' : '<span class="tag primary">当前身份</span>') +
        '</span></div>';
    }).join('') + '</div>';
  };
  A.dirMainHTML = function () {
    const d = dirState();
    const isGroups = d.tab === 'groups';
    const cnt = isGroups ? A.dirGroups(A.state.uid).filter(function (g) { const q = (d.q || '').trim().toLowerCase(); return !q || (g.title + ' ' + g.cid).toLowerCase().indexOf(q) >= 0; }).length
      : (function () { let n = 0; const q = (d.q || '').trim().toLowerCase(); Object.keys(A.users).forEach(function (k) { const u = A.users[k]; if (d.dept && u.dept !== d.dept) return; if (q && (u.name + ' ' + u.dept + ' ' + u.position + ' ' + u.role + ' ' + u.uid).toLowerCase().indexOf(q) < 0) return; n++; }); return n; })();
    return '<div class="dirbar"><span class="sfield grow">' + ic('search', 15) +
      '<input id="dirQ" class="sel search" type="search" placeholder="' + (isGroups ? '搜索群聊名称或编号' : '搜索姓名、部门、岗位或角色') + '" value="' + esc(d.q || '') + '" aria-label="搜索通讯录">' +
      '</span><span class="muted small">' + (isGroups ? '群聊' : esc(d.dept || '全部成员')) + ' · ' + cnt + (isGroups ? ' 个' : ' 人') + '</span></div>' +
      '<div id="dirList">' + A.dirListHTML() + '</div>';
  };
  A.viewDirectory = function () {
    const uid = A.state.uid, d = dirState();
    const depts = A.dirDepts();
    const total = Object.keys(A.users).length;
    return '<div class="page dirpage"><div class="dirwrap">' +
      '<aside class="dirorg"><div class="dirorg-head"><h1>通讯录</h1><p class="dirorg-sub">共 ' + total + ' 位成员 · ' + depts.length + ' 个部门</p></div>' +
      '<button class="orgitem' + (d.tab === 'people' && !d.dept ? ' on' : '') + '" data-act="dir-dept" data-dept=""><span class="org-ic">' + ic('users', 16) + '</span><span class="org-name">全部成员</span><span class="org-n">' + total + '</span></button>' +
      depts.map(function (x) {
        return '<button class="orgitem' + (d.tab === 'people' && d.dept === x.name ? ' on' : '') + '" data-act="dir-dept" data-dept="' + esc(x.name) + '"><span class="org-ic">' + ic('building', 16) + '</span><span class="org-name">' + esc(x.name) + '</span><span class="org-n">' + x.count + '</span></button>';
      }).join('') +
      '<div class="org-sep"></div>' +
      '<button class="orgitem' + (d.tab === 'groups' ? ' on' : '') + '" data-act="dir-tab" data-v="groups"><span class="org-ic">' + ic('msgs', 16) + '</span><span class="org-name">群聊</span><span class="org-n">' + A.dirGroups(uid).length + '</span></button>' +
      '<div class="dirorg-note muted small">' + ic('shield', 13) + ' 只展示当前身份可查看的群聊；同事资料仅用于内部协作。</div>' +
      '</aside>' +
      '<section class="dirmain" id="dirMain">' + A.dirMainHTML() + '</section>' +
      '</div></div>';
  };
  A.openProfile = function (uid) {
    const u = A.user(uid);
    if (!u || !u.uid) return;
    const rk = A.roleKey(uid), me = A.state.uid;
    const sc = A.cids(me).read;
    const shared = [];
    sc.forEach(function (cid) { if (A.isGroup(cid) && A.membersOf(cid).some(function (m) { return m.uid === uid; })) shared.push({ cid: cid, title: A.convTitle(cid) }); });
    const off = !A.accountActive(uid);
    const html = '<div class="profile"><div class="profile-head">' + A.avHTML(uid, u.name, 'person', 'av-xl') +
      '<div><h3>' + esc(u.name) + '</h3><p class="muted">' + esc(u.position) + ' · ' + esc(u.dept) + '</p>' +
      '<div class="profile-tags"><span class="rtag rt-' + rk + '">' + esc(A.ROLE_LABEL[rk]) + '</span>' + (off ? '<span class="tag muted">账号已停用</span>' : '<span class="tag ok">在职启用</span>') + '</div></div></div>' +
      '<dl class="profiledl"><div><dt>账号编号</dt><dd class="code">' + esc(uid) + '</dd></div><div><dt>部门</dt><dd>' + esc(u.dept) + '</dd></div><div><dt>岗位</dt><dd>' + esc(u.position) + '</dd></div>' +
      '<div><dt>直属主管</dt><dd>' + (u.leader ? esc(A.name(u.leader)) : '—') + '</dd></div><div><dt>角色</dt><dd>' + esc(u.role) + '</dd></div></dl>' +
      '<div class="profilesec"><h4>共同可见群聊（' + shared.length + '）</h4>' +
      (shared.length ? '<div class="chips">' + shared.map(function (g) { return '<button class="chip" data-act="dir-open-conv" data-cid="' + g.cid + '">' + esc(g.title) + '</button>'; }).join('') + '</div>' : '<p class="muted small">当前身份与该同事暂无共同可见群聊。</p>') +
      '</div></div>';
    A.modal({ title: '同事资料', body: html, foot: (uid !== me && !off ? '<button class="btn ghost" data-act="modal-close">关闭</button><button class="btn primary" data-act="dir-msg" data-uid="' + uid + '">' + ic('msgs', 15) + ' 发消息</button>' : '<button class="btn ghost" data-act="modal-close">关闭</button>') });
  };
  A.actions['dir-dept'] = function (el) { const d = dirState(); d.dept = el.getAttribute('data-dept') || ''; d.tab = 'people'; A.save(); A.render(); };
  A.actions['dir-tab'] = function (el) { const d = dirState(); d.tab = el.getAttribute('data-v') || 'people'; A.save(); A.render(); };
  A.actions['dir-open-conv'] = function (el) {
    if ($('#modalRoot').classList.contains('open')) A.closeModal();
    A.state.msgs.cid = el.getAttribute('data-cid'); A.state.msgs.mobileOpen = true; A.state.msgs.selMid = '';
    A.go('msgs');
  };
  A.actions['dir-msg'] = function (el) {
    const uid = A.state.uid, target = el.getAttribute('data-uid');
    if (!target || target === uid) return;
    if (!A.accountActive(target)) { A.toast(A.name(target) + ' 账号已停用，无法发起会话'); return; }
    if ($('#modalRoot').classList.contains('open')) A.closeModal();
    const cid = A.ensureDM(uid, target);
    if (!A.canReadCid(cid, uid)) { A.toast('当前身份无法打开与该同事的会话'); return; }
    A.state.msgs.cid = cid; A.state.msgs.mobileOpen = true; A.state.msgs.selMid = '';
    A.audit('通讯录发起会话', A.name(target) + ' · ' + cid);
    A.go('msgs');
  };
  A.actions['dir-person'] = function (el) { A.openProfile(el.getAttribute('data-uid')); };
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'dirQ') {
      dirState().q = e.target.value;
      const box = $('#dirList');
      if (box) box.innerHTML = A.dirListHTML();
    }
  });
  /* ================= 工作回顾（个人已完成事项归档 + 个人工作报告） ================= */
  function revState() {
    const r = A.state.review = A.state.review || {};
    if (!r.range) r.range = 'all';
    if (!A.state.reviewNotes) A.state.reviewNotes = {};
    return r;
  }
  A.reviewData = function (uid, range) {
    const days = range === '7' ? 7 : (range === '30' ? 30 : 0);
    const now = Date.parse(A.nowStr().replace(' ', 'T')) || 0;
    const within = function (t) {
      if (!days) return true;
      const ts = Date.parse(String(t || '').replace(' ', 'T'));
      return !!ts && (now - ts) <= days * 86400000;
    };
    const isDone = function (t) { return t.status === 'resolved' || t.status === 'confirmed'; };
    const readable = A.state.threads.filter(function (t) { return A.canReadCid(t.cid, uid); });
    const mine = readable.filter(function (t) {
      return t.askedBy === uid || t.assignee === uid || (t.replies || []).some(function (r) { return r.uid === uid; }) || (t.notes || []).some(function (n) { return n.uid === uid; });
    });
    const doneAt = function (t) { const ns = t.notes || []; return t.resolvedAt || (ns.length ? ns[ns.length - 1].at : '') || t.askedAt; };
    const done = mine.filter(function (t) { return isDone(t) && within(doneAt(t)); })
      .sort(function (a, b) { return String(doneAt(b)).localeCompare(String(doneAt(a))); });
    const pending = mine.filter(function (t) { return !isDone(t) && within(t.askedAt); })
      .sort(function (a, b) { return String(b.askedAt || '').localeCompare(String(a.askedAt || '')); });
    const asked = mine.filter(function (t) { return t.askedBy === uid; });
    const assigned = mine.filter(function (t) { return t.assignee === uid; });
    const events = A.EVENTS.filter(function (ev) {
      const v = A.eventView(ev, uid);
      if (!v.visible) return false;
      return A.threadsOf(ev.id).some(function (t) {
        return A.canReadCid(t.cid, uid) && (t.askedBy === uid || t.assignee === uid || isDone(t));
      });
    });
    return { done: done, pending: pending, asked: asked, assigned: assigned, events: events, mine: mine, isDone: isDone, days: days, doneAt: doneAt };
  };
  A.personalReportMarkdown = function (uid, range) {
    const d = A.reviewData(uid, range);
    const u = A.user(uid), rk = A.roleKey(uid);
    const notes = A.state.reviewNotes || {};
    const rangeText = range === '7' ? '近 7 天' : (range === '30' ? '近 30 天' : '全部历史记录');
    const lines = ['# 个人工作报告 · ' + u.name, '',
      '- 生成时间：' + A.nowStr(),
      '- 生成人：' + u.name + '（' + A.ROLE_LABEL[rk] + ' · ' + u.dept + '）',
      '- 统计范围：' + rangeText + ' · 仅含生成人有权查看的信息', '',
      '## 一、工作概览',
      '- 已完成事项：' + d.done.length + ' 条',
      '- 推进中事项：' + d.pending.length + ' 条',
      '- 我提出的需求：' + d.asked.length + ' 条（已完成 ' + d.asked.filter(d.isDone).length + ' 条）',
      '- 我负责处理的问题：' + d.assigned.length + ' 条（已完成 ' + d.assigned.filter(d.isDone).length + ' 条）',
      '- 关联事件：' + d.events.length + ' 个', '',
      '## 二、已完成事项'];
    if (d.done.length) {
      d.done.forEach(function (t) {
        lines.push('- ' + (t.eventId ? t.eventId + ' ' : '') + t.title + '：' + t.question + ' → ' + A.STATUS_LABEL[t.status] +
          (t.verify ? '（验证：' + t.verify + '）' : '') + ' · ' + (t.askedBy === uid ? '我提出' : '我负责') + ' · ' + A.shortTime(d.doneAt(t)));
        if (notes[t.id]) lines.push('  - 我的补充：' + String(notes[t.id]).replace(/\n/g, ' '));
      });
    } else lines.push('- 所选范围内暂无已完成事项');
    lines.push('', '## 三、事件回顾');
    if (d.events.length) {
      d.events.forEach(function (ev) {
        const v = A.eventView(ev, uid);
        lines.push('- ' + ev.id + ' ' + ev.title + '（' + v.state + '）：' + v.conclusion + ' 下一步：' + v.next);
      });
    } else lines.push('- 暂无关联事件');
    lines.push('', '## 四、推进中与下一步');
    if (d.pending.length) {
      d.pending.forEach(function (t) {
        lines.push('- [' + A.STATUS_LABEL[t.status] + '] ' + t.title + '：' + t.question + '（' + (t.assignee === uid ? '我负责' : (t.assignee ? '责任人 ' + A.name(t.assignee) : '待认领')) + '）');
      });
    } else lines.push('- 当前没有推进中的事项');
    lines.push('', '## 五、个人补充与心得', String(notes.summary || '').trim() || '（可在工作回顾页面补充本期总结与心得）', '',
      '> 本报告由 Astra 云网协同办公平台根据当前身份可读的历史记录生成；报告为 ' + A.nowStr() + ' 的快照，之后的变化不会回写。');
    return lines.join('\n');
  };
  A.personalReportPreviewHTML = function (uid, range) {
    const d = A.reviewData(uid, range);
    const u = A.user(uid), rk = A.roleKey(uid), notes = A.state.reviewNotes || {};
    const rangeText = range === '7' ? '近 7 天' : (range === '30' ? '近 30 天' : '全部历史记录');
    return '<div class="rpt">' +
      '<div class="rpt-title"><h4>个人工作报告</h4><p>' + esc(u.name) + ' · ' + esc(A.ROLE_LABEL[rk]) + ' · ' + esc(u.dept) + '</p>' +
      '<small class="muted">生成时间 ' + esc(A.nowStr()) + ' · 范围 ' + rangeText + '</small></div>' +
      '<div class="rpt-sec"><h5>一、工作概览</h5><ul><li>已完成事项 <b>' + d.done.length + '</b> 条，推进中 <b>' + d.pending.length + '</b> 条</li>' +
      '<li>我提出的需求 <b>' + d.asked.length + '</b> 条，我负责的问题 <b>' + d.assigned.length + '</b> 条</li>' +
      '<li>关联事件 <b>' + d.events.length + '</b> 个</li></ul></div>' +
      '<div class="rpt-sec"><h5>二、已完成事项</h5>' +
      (d.done.length ? '<ul class="rpt-list">' + d.done.slice(0, 6).map(function (t) {
        return '<li><b>' + esc(t.title) + '</b><span>' + esc(A.STATUS_LABEL[t.status]) + (t.verify ? ' · ' + esc(clip(t.verify, 36)) : '') + '</span></li>';
      }).join('') + '</ul>' + (d.done.length > 6 ? '<p class="muted small">另有 ' + (d.done.length - 6) + ' 条已完成事项，见左侧列表与导出报告。</p>' : '') : '<p class="muted small">暂无已完成事项</p>') + '</div>' +
      '<div class="rpt-sec"><h5>三、推进中与下一步</h5>' +
      (d.pending.length ? '<ul class="rpt-list">' + d.pending.slice(0, 4).map(function (t) {
        return '<li><b>' + esc(t.title) + '</b><span>' + esc(A.STATUS_LABEL[t.status]) + '</span></li>';
      }).join('') + '</ul>' : '<p class="muted small">当前没有推进中事项</p>') + '</div>' +
      '<div class="rpt-sec"><h5>四、个人补充与心得</h5><p class="rpt-sum">' + (notes.summary ? esc(notes.summary) : '<span class="muted">尚未填写，可在下方补充本期总结。</span>') + '</p></div>' +
      '</div>';
  };
  A.histItemHTML = function (t, uid, notes) {
    const isMine = t.askedBy === uid, isAssigned = t.assignee === uid;
    const note = (notes || {})[t.id];
    return '<article class="histitem">' +
      '<div class="hist-head"><span class="tag ' + A.STATUS_TONE[t.status] + '">' + esc(A.STATUS_LABEL[t.status]) + '</span><b>' + esc(t.title) + '</b>' +
      (t.eventId ? '<span class="code">' + esc(t.eventId) + '</span>' : '') + '<span class="spacer"></span>' +
      '<span class="muted small">' + esc(A.shortTime(t.resolvedAt || (t.notes && t.notes.length ? t.notes[t.notes.length - 1].at : '') || t.askedAt)) + '</span></div>' +
      '<p class="hist-q">' + (isMine ? '<span class="tq-label">我的需求内容</span>' : '') + esc(t.question) + '</p>' +
      '<div class="hist-meta"><span>' + A.nameHTML(t.askedBy, A.name(t.askedBy)) + ' 提出</span>' +
      '<span>责任人 ' + (t.assignee ? A.nameHTML(t.assignee, A.name(t.assignee)) : '未指派') + '</span>' +
      '<span>' + (isAssigned ? '我负责处理' : (isMine ? '我提出并跟进' : '我参与处理')) + '</span>' +
      (t.verify ? '<span class="hist-verify">验证：' + esc(t.verify) + '</span>' : '') + '</div>' +
      (note ? '<div class="hist-note">' + ic('edit', 13) + ' 我的补充：' + esc(note) + '</div>' : '') +
      '<div class="hist-acts"><button class="btn sm" data-act="review-open" data-t="' + t.id + '">' + ic('eye', 14) + ' 查看经过' + (note ? ' / 修改补充' : ' / 补充回顾') + '</button>' +
      (t.anchorMid && A.msgVisibleTo(uid, t.anchorMid) ? '<button class="btn sm ghost" data-act="open-chat" data-t="' + t.id + '" data-mid="' + t.anchorMid + '" data-cid="' + t.cid + '">' + ic('link', 14) + ' 定位原话</button>' : '') +
      '</div></article>';
  };
  A.reportHistoryHTML = function (uid) {
    const list = (A.state.reports || []).filter(function (r) { return r.allowed && r.allowed.indexOf(uid) >= 0; }).slice().reverse();
    if (!list.length) return '<p class="muted small">还没有生成过报告快照。</p>';
    return list.slice(0, 8).map(function (r) {
      return '<div class="reprow"><div><b>' + esc(r.id) + '</b> <span class="tag ' + (r.redacted ? 'muted' : 'info') + '">' + (r.redacted ? '受限已清空' : (r.kind === 'personal' ? '个人报告' : '事件快照')) + '</span>' +
        '<small class="muted">' + esc(A.shortTime(r.at)) + ' · ' + esc(A.name(r.uid)) + (r.eventId ? ' · ' + esc(r.eventId) : '') + '</small></div>' +
        '<button class="link" data-act="open-report" data-rid="' + esc(r.id) + '">查看</button></div>';
    }).join('');
  };
  A.viewReview = function () {
    const uid = A.state.uid, rv = revState(), range = rv.range || 'all';
    const d = A.reviewData(uid, range);
    const notes = A.state.reviewNotes || {};
    const ranges = [['all', '全部'], ['30', '近 30 天'], ['7', '近 7 天']];
    const kpis = [
      ['已完成事项', d.done.length, 'checkc', '已解决或已确认收到'],
      ['推进中事项', d.pending.length, 'clock', '待回复 / 待确认 / 重开'],
      ['我提出的需求', d.asked.length, 'flag', '其中已完成 ' + d.asked.filter(d.isDone).length + ' 条'],
      ['我负责的问题', d.assigned.length, 'target', '其中已完成 ' + d.assigned.filter(d.isDone).length + ' 条'],
      ['关联事件', d.events.length, 'layer', '可导出事件回顾快照']
    ];
    return '<div class="page revpage">' +
      A.pageHead({ title: '工作回顾', sub: '个人已完成任务的历史总结与回顾 · 工作台处理完的事项归档在这里，可一键导出个人工作报告' }) +
      '<div class="rev-toolbar"><div class="seg" role="group" aria-label="统计范围">' +
      ranges.map(function (r) { return '<button class="segbtn' + (range === r[0] ? ' on' : '') + '" data-act="rev-range" data-v="' + r[0] + '">' + r[1] + '</button>'; }).join('') +
      '</div><div class="rev-toolbar-r"><button class="btn" data-act="gen-personal-report">' + ic('doc', 15) + ' 生成报告快照</button>' +
      '<button class="btn primary" data-act="dl-personal-report">' + ic('download', 15) + ' 导出个人工作报告</button></div></div>' +
      '<div class="rev-kpis">' + kpis.map(function (k) {
        return '<div class="rstat"><span class="rstat-ic">' + ic(k[2], 18) + '</span><div class="rstat-main"><b>' + k[1] + '</b><small>' + k[0] + '</small><span class="muted small">' + k[3] + '</span></div></div>';
      }).join('') + '</div>' +
      '<div class="revgrid2">' +
      '<div class="revcol">' +
      '<section class="card"><div class="sechead"><h3 class="cardh">' + ic('checkc', 17) + ' 已完成事项 <span class="muted small">' + d.done.length + ' 条</span></h3><span class="muted small">按完成时间倒序</span></div>' +
      (d.done.length ? '<div class="histlist">' + d.done.map(function (t) { return A.histItemHTML(t, uid, notes); }).join('') + '</div>'
        : '<div class="empty slim"><p class="muted">所选范围内还没有已完成事项。在工作台把问题推进到「已解决」或「已确认收到」后，会自动归档到这里。</p></div>') +
      '</section>' +
      (d.pending.length ? '<section class="card"><div class="sechead"><h3 class="cardh">' + ic('clock', 17) + ' 推进中事项 <span class="muted small">' + d.pending.length + ' 条</span></h3></div>' +
        '<div class="pendlist">' + d.pending.map(function (t) {
          const act = A.threadAction(t, uid);
          return '<div class="pendrow"><div class="pendrow-main"><b>' + esc(t.title) + '</b><span class="muted small">' + esc(t.question) + '</span></div>' +
            '<span class="tag ' + A.STATUS_TONE[t.status] + '">' + esc(A.STATUS_LABEL[t.status]) + '</span><span class="tag ' + act.tone + '">' + esc(act.label) + '</span>' +
            '<button class="link" data-act="review-go-work" data-t="' + t.id + '">去工作台处理</button></div>';
        }).join('') + '</div></section>' : '') +
      '<section class="card"><div class="sechead"><h3 class="cardh">' + ic('layer', 17) + ' 事件归档 <span class="muted small">' + d.events.length + ' 个</span></h3><span class="muted small">保留事件结论与流程快照</span></div>' +
      (d.events.length ? '<div class="evarch">' + d.events.map(function (ev) {
        const v = A.eventView(ev, uid);
        const ts = A.threadsOf(ev.id).filter(function (t) { return A.canReadCid(t.cid, uid); });
        const doneN = ts.filter(d.isDone).length, openN = ts.length - doneN;
        return '<article class="evarch-item"><div class="evarch-head"><b>' + esc(ev.title) + '</b><span class="tag ' + (/待/.test(v.state) ? 'warn' : 'ok') + '">' + esc(v.state) + '</span>' +
          '<span class="code">' + esc(ev.id) + '</span><span class="spacer"></span><span class="muted small">已解决 ' + doneN + ' · 未决 ' + openN + '</span></div>' +
          '<p class="evarch-concl">' + esc(v.conclusion) + '</p>' +
          '<div class="evarch-foot"><span class="muted small">下一步：' + esc(v.next) + '</span>' +
          '<span class="evarch-acts"><button class="btn sm" data-act="gen-report" data-ev="' + ev.id + '">' + ic('doc', 14) + ' 生成事件快照</button>' +
          '<button class="btn sm ghost" data-act="dl-report" data-ev="' + ev.id + '">' + ic('download', 14) + ' 导出事件回顾</button></span></div></article>';
      }).join('') + '</div>' : '<p class="muted">当前没有可归档的事件。</p>') +
      '</section>' +
      '</div>' +
      '<aside class="revcol revside">' +
      '<section class="card revreport"><div class="sechead"><h3 class="cardh">' + ic('doc', 17) + ' 个人工作报告 · 预览</h3><span class="tag info">实时生成</span></div>' +
      A.personalReportPreviewHTML(uid, range) +
      '<div class="revnote"><label class="muted small" for="revSummary">本期总结与心得（会写入报告）</label>' +
      '<textarea id="revSummary" class="chattext" rows="3" data-review-note="summary" placeholder="例如：本月重点跟进了产业园专线复测与回访，客户确认恢复；下月继续跟进台账更新。">' + esc(notes.summary || '') + '</textarea></div>' +
      '<div class="revreport-acts"><button class="btn primary" data-act="dl-personal-report">' + ic('download', 15) + ' 导出 Markdown 报告</button>' +
      '<button class="btn" data-act="gen-personal-report">' + ic('doc', 15) + ' 生成快照</button></div>' +
      '<p class="muted small">报告只含当前身份可读的历史记录；快照生成后不随之后变化回写。</p>' +
      '</section>' +
      '<section class="card"><div class="sechead"><h3 class="cardh">' + ic('folder', 17) + ' 历史报告快照</h3></div>' + A.reportHistoryHTML(uid) + '</section>' +
      '</aside>' +
      '</div></div>';
  };
  A.reportMarkdown = function (evId) {
    const e = A.event(evId);
    const ts = A.threadsOf(evId);
    const uid = A.state.uid;
    const v = A.eventView(e, uid);
    const share = [uid].concat(A.roleKey(uid) === 'manager' ? A.descendants(uid) : []);
    const lines = ['# ' + e.id + ' ' + e.title, '', '- 生成时间：' + A.nowStr(), '- 生成人：' + A.name(uid), '- 当前状态：' + v.state,
      '- 分享范围：' + share.map(function (u) { return A.name(u); }).join('、'), '', '## 背景', e.background, '', '## 影响', e.impact, '', '## 动作'];
    v.points.forEach(function (p) { lines.push('- ' + p.time + ' ' + p.who + '：' + p.act + '（' + p.mid + '）'); });
    lines.push('', '## 结果', v.conclusion + (v.updated && e.update && e.update.need ? '（已并入跨群后续证据 ' + e.update.need + '）' : ''), '', '## 未决与下一步');
    ts.forEach(function (t) { lines.push('- [' + A.STATUS_LABEL[t.status] + '] ' + t.title + '：' + t.question); });
    lines.push('- ' + v.next);
    lines.push('', '> 本报告是 ' + A.nowStr() + ' 的快照：只含生成人当时可读的消息；之后的新消息不回写，重新生成才采用新证据。');
    return lines.join('\n');
  };
  A.actions['rev-range'] = function (el) { revState().range = el.getAttribute('data-v') || 'all'; A.save(); A.render(); };
;
  A.actions['review-open'] = function (el) {
    const t = A.thread(el.getAttribute('data-t'));
    if (!t) return;
    const uid = A.state.uid;
    if (!A.canReadCid(t.cid, uid)) { A.toast('当前身份无法查看该问题的来源会话'); return; }
    const ev = t.eventId ? A.event(t.eventId) : null;
    const v = ev ? A.eventView(ev, uid) : null;
    const note = (A.state.reviewNotes || {})[t.id] || '';
    const replies = (t.replies || []).map(function (r) {
      return '<li><span class="tl-time">' + esc(A.shortTime(r.time)) + '</span><b>' + esc(A.name(r.uid)) + '</b><span class="tl-text">' + esc(r.text) + '</span>' +
        (r.mid && A.msg(r.mid) && A.msgVisibleTo(uid, r.mid) ? A.cite(r.mid, 0, 'review') : '') + '</li>';
    }).join('');
    const notes = (t.notes || []).map(function (n) {
      return '<li><span class="tl-time">' + esc(A.shortTime(n.at)) + '</span><b>' + esc(A.name(n.uid)) + '</b><span class="tl-text">' + esc(n.text) + '</span></li>';
    }).join('');
    const html = '<div class="revdetail"><div class="revdetail-head"><span class="tag ' + A.STATUS_TONE[t.status] + '">' + esc(A.STATUS_LABEL[t.status]) + '</span>' +
      '<h3>' + esc(t.title) + '</h3>' + (t.eventId ? '<span class="code">' + esc(t.eventId) + '</span>' : '') + '</div>' +
      '<dl class="profiledl"><div class="wide"><dt>我的需求内容</dt><dd>' + esc(t.question) + '</dd></div>' +
      '<div><dt>提出人</dt><dd>' + esc(A.name(t.askedBy)) + ' · ' + esc(A.shortTime(t.askedAt)) + '</dd></div>' +
      '<div><dt>责任人</dt><dd>' + (t.assignee ? esc(A.name(t.assignee)) : '未指派') + '</dd></div>' +
      (t.verify ? '<div class="wide"><dt>验证结果</dt><dd>' + esc(t.verify) + '</dd></div>' : '') +
      (t.resolvedAt ? '<div><dt>完成时间</dt><dd>' + esc(t.resolvedAt) + '</dd></div>' : '') + '</dl>' +
      (v ? '<div class="revdetail-ev"><b>关联事件：' + esc(ev.title) + '（' + esc(ev.id) + '）</b><p>' + esc(v.conclusion) + '</p><p class="muted small">下一步：' + esc(v.next) + '</p></div>' : '') +
      (replies ? '<h4 class="revdetail-h">答复记录</h4><ul class="revtimeline">' + replies + '</ul>' : '') +
      (notes ? '<h4 class="revdetail-h">处理记录</h4><ul class="revtimeline">' + notes + '</ul>' : '') +
      '<label class="revdetail-note"><span>我的回顾与补充（仅本人可见，写入个人工作报告）</span>' +
      '<textarea id="reviewNoteModal" class="chattext" rows="3" data-review-key="' + esc(t.id) + '" placeholder="写下你的处理心得、经验或需要记住的补充内容…">' + esc(note) + '</textarea></label></div>';
    A.modal({ title: '事项经过 · ' + t.id, body: html, wide: true, foot: '<button class="btn ghost" data-act="modal-close">关闭</button><button class="btn primary" data-act="review-note-save" data-t="' + t.id + '">保存补充</button>' });
  };
  A.actions['review-note-save'] = function (el) {
    const t = A.thread(el.getAttribute('data-t'));
    const ta = $('#reviewNoteModal');
    if (!t || !ta) return;
    const v = ta.value.trim();
    if (v) A.state.reviewNotes[t.id] = v; else delete A.state.reviewNotes[t.id];
    A.audit('补充工作回顾', t.id + ' · ' + (v ? '已保存' : '已清空'));
    A.save(); A.closeModal(); A.render();
    A.toast(v ? '已保存回顾补充，并写入个人工作报告' : '已清空该事项的回顾补充');
  };
  A.actions['gen-personal-report'] = function () {
    const uid = A.state.uid, range = revState().range || 'all';
    const md = A.personalReportMarkdown(uid, range);
    const r = { id: 'RP-' + (A.state.reports.length + 1), eventId: '', kind: 'personal', range: range, at: A.nowStr(), uid: uid, md: md, allowed: [uid], mids: (md.match(/MA\d{6}/g) || []) };
    A.state.reports.push(r);
    A.audit('生成个人工作报告快照', r.id + ' · ' + range);
    A.save(); A.render();
    A.toast('已生成 ' + r.id + ' 个人工作报告快照（不随之后变化）');
  };
  A.actions['dl-personal-report'] = function () {
    const uid = A.state.uid, range = revState().range || 'all';
    const md = A.personalReportMarkdown(uid, range);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '个人工作报告_' + A.name(uid) + '_' + A.today() + '.md';
    document.body.appendChild(a); a.click(); a.remove();
    A.audit('导出个人工作报告', range);
    A.toast('已导出个人工作报告 Markdown');
  };
  A.actions['review-go-work'] = function (el) {
    const t = A.thread(el.getAttribute('data-t'));
    if (!t) return;
    A.state.work.tab = 'all'; A.state.work.filter = 'all'; A.state.work.q = '';
    A.state.work.detail = t.eventId && A.event(t.eventId) ? t.eventId : '';
    A.go('work');
  };
  A.actions['gen-report'] = function (el) {
    const evId = el.getAttribute('data-ev');
    const md = A.reportMarkdown(evId);
    const r = {
      id: 'RP-' + (A.state.reports.length + 1), eventId: evId, kind: 'event', at: A.nowStr(), uid: A.state.uid, md: md,
      allowed: [A.state.uid].concat(A.roleKey(A.state.uid) === 'manager' ? A.descendants(A.state.uid) : []),
      mids: (md.match(/MA\d{6}/g) || [])
    };
    A.state.reports.push(r);
    A.audit('生成报告快照', r.id + ' ' + evId);
    A.save(); A.render();
    A.toast('已生成 ' + r.id + '（快照，不随之后变化）');
  };
  A.actions['dl-report'] = function (el) {
    const md = A.reportMarkdown(el.getAttribute('data-ev'));
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Astra_事件回顾_' + el.getAttribute('data-ev') + '.md';
    document.body.appendChild(a); a.click(); a.remove();
    A.audit('导出事件回顾', el.getAttribute('data-ev'));
    A.toast('已导出事件回顾 Markdown');
  };
  A.actions['open-report'] = function (el) {
    const r = A.state.reports.filter(function (x) { return x.id === el.getAttribute('data-rid'); })[0];
    if (!r) return;
    if (r.allowed.indexOf(A.state.uid) < 0) { A.toast('无权查看该报告：分享范围不含当前身份'); return; }
    const body = r.redacted ? '<div class="restricted"><b>受限内容已移除</b><p>该报告快照引用的消息已不在当前授权范围内（撤销、到期或权限变化后重新核权），正文不再展示。</p></div>' : '<pre class="mdpre">' + esc(r.md) + '</pre>';
    A.modal({ title: r.id + ' · ' + (r.kind === 'personal' ? '个人工作报告' : r.eventId + ' 事件回顾') + ' 快照', wide: true, body: body });
  };
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (!t || !t.getAttribute) return;
    if (t.id === 'revSummary' && t.getAttribute('data-review-note')) {
      A.state.reviewNotes['summary'] = t.value;
      A.save();
      const p = document.querySelector('.rpt-sum');
      if (p) p.innerHTML = t.value ? esc(t.value) : '<span class="muted">尚未填写，可在下方补充本期总结。</span>';
    }
    if (t.id === 'reviewNoteModal') {
      const k = t.getAttribute('data-review-key');
      if (k) { A.state.reviewNotes[k] = t.value; A.save(); }
    }
  });

  /* ================= 技能（个人 Skill 能力；独立界面已移除，管理归系统管理后台） ================= */
  /* 可见性只看：作者本人 / 管理员 / 分享范围（个人→仅自己，部门→同部门，全员→所有人）；
     启用状态单独判断；两者都满足才允许调用（试用），调用次数只在真正执行时 +1。 */
  A.skillVisible = function (s, uid) {
    uid = uid || A.state.uid;
    if (!s) return false;
    if (A.roleKey(uid) === 'admin' || s.owner === uid) return true;
    if (s.status !== 'on') return false;
    if (s.scope === 'person') return false;
    if (s.scope === 'dept') return !!s.scopeDept && (A.user(uid) || {}).dept === s.scopeDept;
    if (s.scope === 'all') return true;
    return false;
  };
  A.skillById = function (k) {
    return A.state.skillList.filter(function (x) { return x.id === k || x.name === k; })[0] || null;
  };
  /* 唯一调用入口：界面按钮与直接调用都走这里；不可见 / 已停用 / 不存在 → 拒绝且不计数 */
  A.skillCall = function (k, uid, opts) {
    const s = A.skillById(k);
    uid = uid || A.state.uid;
    if (!s) return { ok: false, reason: 'notfound', msg: '技能不存在' };
    if (!A.skillVisible(s, uid)) {
      if (s.status !== 'on') return { ok: false, reason: 'off', msg: '该技能已停用，不能调用（复用次数不增加）' };
      return { ok: false, reason: 'hidden', msg: '当前身份看不到这个技能：还没有分享给你' };
    }
    if (s.status !== 'on') return { ok: false, reason: 'off', msg: '该技能已停用，不能调用（复用次数不增加）' };
    s.uses++;
    const tr = A.ask(String(s.tpl || '').replace(/\{event\}/g, 'YS-1102'), Object.assign({ skill: s.name }, opts || {}));
    return { ok: true, skill: s, tr: tr };
  };
  A.skillScopeText = function (s) {
    return s.scope === 'person' ? '仅自己' : (s.scope === 'all' ? '全员' : ((s.scopeDept || '—') + ' 内'));
  };
  /* 旧独立技能页已按需求移除：普通身份回到云网办公的个人 Skill 面板，管理员进入后台 Skill 管理 */
;
  A.actions['skill-new'] = function () {
    const isAdmin = A.roleKey(A.state.uid) === 'admin';
    A.modal({
      title: isAdmin ? '新建 Skill（后台）' : '新建个人 Skill',
      body: '<label class="fld">名称<input id="skName" class="inp" maxlength="24" placeholder="例如：复测缺口检查"></label>' +
        '<label class="fld">说明<textarea id="skDesc" class="inp" rows="2" maxlength="80" placeholder="这个 Skill 做什么、适用什么场景"></textarea></label>' +
        '<label class="fld">Prompt 模板（支持 {event} 变量）<textarea id="skTpl" class="inp" rows="3" placeholder="按事件 {event} 汇总：已做事项、未决问题、下一步"></textarea></label>' +
        '<label class="fld">分享范围<select id="skScope" class="sel"><option value="person">仅自己（默认）</option><option value="dept">本部门</option><option value="all">全员</option></select></label>' +
        '<p class="muted small">' + (isAdmin ? '管理员新建的 Skill 默认通过审核；模板与分享范围可在后台继续维护。' : '个人 Skill 默认仅自己可见；分享到部门 / 全员后由系统管理员在后台审核管理。调用时始终按调用者自己的权限读取消息。') + '</p>',
      foot: '<button class="btn ghost" data-act="modal-close">取消</button><button class="btn primary" data-act="skill-create">保存</button>'
    });
  };
  A.actions['skill-create'] = function () {
    const name = (($('#skName') || {}).value || '').trim();
    if (!name) { A.toast('先填名称'); return; }
    const uid = A.state.uid, isAdmin = A.roleKey(uid) === 'admin';
    const scope = (($('#skScope') || {}).value || 'person');
    const s = {
      id: 'SK-' + (A.state.skillList.length + 1), name: name, owner: uid, scope: scope,
      scopeDept: scope === 'dept' ? A.user(uid).dept : '', status: 'on', review: isAdmin ? '已通过' : '待审核', uses: 0, at: A.nowStr(),
      desc: (($('#skDesc') || {}).value || '').trim(), tpl: (($('#skTpl') || {}).value || '').trim()
    };
    A.state.skillList.push(s);
    if (!isAdmin) { const pref = A.aiPref(uid); if (pref.skills.indexOf(s.id) < 0) pref.skills.push(s.id); }
    A.closeModal(); A.audit('新建 Skill', name + ' · ' + A.skillScopeText(s)); A.save(); A.render();
    A.toast(isAdmin ? '已创建 Skill：' + s.name : '已创建个人 Skill：默认仅自己可见，可在云网办公快捷入口看到');
  };
  A.actions['skill-edit'] = function (el) {
    const s = A.skillById(el.getAttribute('data-s'));
    if (!s) return;
    const uid = A.state.uid;
    if (s.owner !== uid && A.roleKey(uid) !== 'admin') { A.toast('只有作者本人或系统管理员可以编辑 Skill'); return; }
    A.modal({
      title: '编辑 Skill · ' + s.name,
      body: '<label class="fld">名称<input id="skEditName" class="inp" maxlength="24" value="' + esc(s.name) + '"></label>' +
        '<label class="fld">说明<textarea id="skEditDesc" class="inp" rows="2" maxlength="80">' + esc(s.desc || '') + '</textarea></label>' +
        '<label class="fld">Prompt 模板（支持 {event} 变量）<textarea id="skEditTpl" class="inp" rows="3">' + esc(s.tpl || '') + '</textarea></label>' +
        '<p class="muted small">创建人：' + esc(A.name(s.owner)) + ' · 分享范围：' + esc(A.skillScopeText(s)) + ' · 累计复用 ' + s.uses + ' 次。修改模板不会改变调用者的权限范围。</p>',
      foot: '<button class="btn ghost" data-act="modal-close">取消</button><button class="btn primary" data-act="skill-edit-save" data-s="' + s.id + '">保存修改</button>'
    });
  };
  A.actions['skill-edit-save'] = function (el) {
    const s = A.skillById(el.getAttribute('data-s'));
    if (!s) return;
    const name = (($('#skEditName') || {}).value || '').trim();
    if (!name) { A.toast('名称不能为空'); return; }
    s.name = name;
    s.desc = (($('#skEditDesc') || {}).value || '').trim();
    s.tpl = (($('#skEditTpl') || {}).value || '').trim();
    s.at = A.nowStr();
    A.audit('编辑 Skill', s.name);
    A.closeModal(); A.save(); A.render();
    A.toast('已保存 Skill 修改');
  };
  /* v13：测试运行。默认按当前登录身份权限执行；系统管理员可选择一个业务身份做本地模拟试跑（不改变登录身份、不开放管理员读取业务原文） */
  A.runSkillTest = function (sid, actor) {
    const s = A.skillById(sid);
    if (!s) return;
    const uid = A.state.uid;
    const isAdmin = A.roleKey(uid) === 'admin';
    const actorId = (isAdmin && actor && actor !== '__admin__' && A.users[actor]) ? actor : uid;
    const bak = A.state.uid;
    let r;
    if (actorId !== uid) {
      A.state.uid = actorId;
      try { r = A.skillCall(sid, actorId); } finally { A.state.uid = bak; }
    } else {
      r = A.skillCall(sid, uid);
    }
    if (!r.ok) { A.audit('拒绝调用技能', r.msg); A.toast(r.msg); return; }
    const tr = r.tr;
    if (actorId !== uid) A.audit('以模拟身份测试 Skill', s.name + ' · 模拟 ' + A.name(actorId) + '（' + A.ROLE_LABEL[A.roleKey(actorId)] + '），不改变当前登录身份');
    else A.audit('测试运行 Skill', s.name + ' · 按 ' + A.name(actorId) + ' 权限执行');
    A.save();
    let actorHtml = '';
    if (isAdmin) {
      const cands = ['U008', 'U005', 'U011', 'U017'].filter(function (u) { return !!A.users[u]; });
      actorHtml = '<label class="fld skill-actor" for="skillActor">试跑身份（本地演示）' +
        '<select id="skillActor" class="sel" data-act="skill-actor" data-s="' + esc(s.id) + '">' +
        '<option value="__admin__"' + (actorId === uid ? ' selected' : '') + '>当前身份：' + esc(A.name(uid)) + '（' + esc(A.ROLE_LABEL[A.roleKey(uid)]) + '，仅脱敏运行信息）</option>' +
        cands.map(function (u) { const usr = A.user(u); return '<option value="' + esc(u) + '"' + (actorId === u ? ' selected' : '') + '>' + esc(usr.name) + '（' + esc(A.ROLE_LABEL[A.roleKey(u)]) + ' · ' + esc(usr.dept) + '）</option>'; }).join('') +
        '</select><small class="muted">仅用于本地试跑：按所选身份的授权范围检索，不改变当前登录身份；系统管理员默认不读取业务原文。</small></label>';
    }
    A.modal({
      title: '测试运行：' + s.name, wide: true,
      body: '<p class="muted small">按 <b>' + esc(A.name(actorId)) + '</b>（' + esc(A.ROLE_LABEL[A.roleKey(actorId)]) + '）的权限执行，不因技能作者而放宽；本次调用计入复用次数。' + (actorId !== uid ? '（模拟试跑，不改变当前登录身份）' : '') + '</p>' +
        actorHtml + '<div class="askans">' + A.answerHTML(tr) + '</div>' +
        '<details class="tracedet" open><summary>展开 AI 处理过程</summary>' + A.traceHTML(tr, true) + '</details>'
    });
  };
  A.actions['skill-try'] = function (el) { A.runSkillTest(el.getAttribute('data-s'), '__admin__'); };
  A.actions['skill-test-run'] = A.actions['skill-try'];
;
;
  A.actions['skill-toggle'] = function (el) {
    const s = A.skillById(el.getAttribute('data-s'));
    if (!s) return;
    if (s.owner !== A.state.uid && A.roleKey(A.state.uid) !== 'admin') { A.toast('只有作者本人或管理员可以停用/启用'); return; }
    s.status = s.status === 'on' ? 'off' : 'on';
    A.audit(s.status === 'on' ? '启用技能' : '停用技能', s.name);
    A.save(); A.render();
    A.toast(s.status === 'on' ? '已启用「' + s.name + '」' : '已停用「' + s.name + '」：直接调用也会被拒绝且不计数');
  };
  A.actions['skill-pass'] = function (el) {
    const s = A.skillById(el.getAttribute('data-s'));
    if (!s) return;
    if (A.roleKey(A.state.uid) !== 'admin') { A.toast('只有系统管理员可以审核技能'); return; }
    s.review = '已通过';
    A.audit('审核通过技能', s.name);
    A.save(); A.render();
    A.toast('已通过审核');
  };

  /* ================= 数据看板（管理人员）v13 ================= */
  A.DASH_DEPTS = ['云网运营部', '网络监控中心', '传输维护中心', '信息化部', '政企客户部'];
  A.dashRange = function (n) { n = +n; return [1, 7, 30].indexOf(n) >= 0 ? n : 30; };
  function dbPad(n) { return String(n).padStart(2, '0'); }
  function dbAddDays(day, delta) {
    const d = new Date(day + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    return d.getFullYear() + '-' + dbPad(d.getMonth() + 1) + '-' + dbPad(d.getDate());
  }
  function dbDateOf(s) { return String(s || '').slice(0, 10); }
  function dbHours(a, b) {
    const x = Date.parse(String(a || '').replace(' ', 'T'));
    const y = Date.parse(String(b || '').replace(' ', 'T'));
    if (!isFinite(x) || !isFinite(y) || y <= x) return 0;
    return (y - x) / 3600000;
  }
  function dbDurParts(h) {
    if (h == null || !isFinite(h) || !(h > 0)) return { v: '—', u: '' };
    if (h < 1) return { v: String(Math.max(1, Math.round(h * 60))), u: '分钟' };
    if (h < 48) return { v: (Math.round(h * 10) / 10).toFixed(1), u: '小时' };
    return { v: (Math.round(h / 24 * 10) / 10).toFixed(1), u: '天' };
  }
  function dbDurText(h) { const p = dbDurParts(h); return p.v === '—' ? '—' : (p.v + ' ' + p.u); }
  function dbStatusTag(st) { return '<span class="tag ' + (A.STATUS_TONE[st] || 'info') + '">' + esc(A.STATUS_LABEL[st] || st) + '</span>'; }
  function dbEvTone(state) { return /已关闭|已解决|已恢复/.test(state) ? 'ok' : (/待|未|中/.test(state) ? 'warn' : 'info'); }

  /* 看板数据：全部从当前状态实时计算，不写死数字；筛选维度 = 部门 / 周期 / 来源 / 事件类型 */
  A.dashData = function (f) {
    f = f || {};
    const uid = A.state.uid;
    const range = A.dashRange(f.range);
    const today = A.today();
    const from = range === 1 ? today : dbAddDays(today, -(range - 1));
    const to = today;
    const dept = f.dept || '';
    const src = ['all', 'group', 'dm'].indexOf(f.src) >= 0 ? f.src : 'all';
    const evF = ['all', 'fault', 'special'].indexOf(f.ev) >= 0 ? f.ev : 'all';
    const rd = A.cids(uid).read;
    const allThreads = A.state.threads || [];
    const readable = allThreads.filter(function (t) { return t.cid && rd.has(t.cid); });
    const hidden = allThreads.length - readable.length;
    const inDept = readable.filter(function (t) {
      if (dept && t.dept !== dept) return false;
      if (src === 'group') return A.isGroup(t.cid);
      if (src === 'dm') return !A.isGroup(t.cid);
      return true;
    });
    const inWin = function (t) { const x = dbDateOf(t.askedAt); return x >= from && x <= to; };
    const created = inDept.filter(inWin).sort(function (a, b) { return String(b.askedAt || '').localeCompare(String(a.askedAt || '')) || String(b.id).localeCompare(String(a.id)); });
    const faults = created.filter(function (t) { return t.kind === '故障'; });
    const resolvedFaults = faults.filter(function (t) { return t.status === 'resolved'; });
    const unresolvedFaults = faults.filter(function (t) { return t.status !== 'resolved'; });
    const rate = faults.length ? Math.round(resolvedFaults.length / faults.length * 1000) / 10 : null;
    const resolvedAll = created.filter(function (t) { return t.status === 'resolved'; });
    const live = created.filter(function (t) { return t.status !== 'resolved'; });
    const liveWaitVerify = live.filter(function (t) { return t.status === 'replied' || t.status === 'confirmed'; });
    const liveWaitFeedback = live.filter(function (t) { return t.status === 'open' || t.status === 'unclaimed'; });
    const liveHigh = live.filter(function (t) { return t.status === 'reopened' || t.status === 'partial'; });

    /* 处置耗时（已确认解决） */
    let durSum = 0, durN = 0; const durations = {};
    resolvedAll.forEach(function (t) {
      if (!t.resolvedAt) return;
      const h = dbHours(t.askedAt, t.resolvedAt);
      if (h > 0) { durations[t.id] = h; durSum += h; durN++; }
    });
    const avgHours = durN ? durSum / durN : null;

    /* 首次响应时长：提问 → 第一条回复 */
    let frSum = 0, frN = 0; const firstRes = {};
    created.forEach(function (t) {
      const rs = (t.replies || []).slice().sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
      const r0 = rs[0];
      if (!r0 || !r0.time) return;
      const h = dbHours(t.askedAt, r0.time);
      if (h > 0) { firstRes[t.id] = h; frSum += h; frN++; }
    });
    const firstHours = frN ? frSum / frN : null;

    /* 每日趋势 */
    const createdByDay = {}, resolvedByDay = {};
    created.forEach(function (t) { const k = dbDateOf(t.askedAt); (createdByDay[k] = createdByDay[k] || []).push(t.id); });
    inDept.forEach(function (t) {
      if (t.status !== 'resolved' || !t.resolvedAt) return;
      const k = dbDateOf(t.resolvedAt);
      if (k >= from && k <= to) (resolvedByDay[k] = resolvedByDay[k] || []).push(t.id);
    });
    const days = [];
    for (let i = range - 1; i >= 0; i--) {
      const day = dbAddDays(today, -i);
      const c = (createdByDay[day] || []).slice(), r = (resolvedByDay[day] || []).slice();
      days.push({ date: day, created: c.length, resolved: r.length, createdIds: c, resolvedIds: r });
    }

    /* 状态分组 */
    const statusBuckets = [
      { k: 'open', name: '待回复 / 待认领', color: '#2563EB', ids: [] },
      { k: 'replied', name: '已回复 · 待确认', color: '#F59E0B', ids: [] },
      { k: 'rework', name: '重开 / 部分恢复', color: '#8B5CF6', ids: [] },
      { k: 'resolved', name: '已解决', color: '#10B981', ids: [] }
    ];
    created.forEach(function (t) {
      const k = t.status === 'resolved' ? 'resolved' : ((t.status === 'reopened' || t.status === 'partial') ? 'rework' : ((t.status === 'replied' || t.status === 'confirmed') ? 'replied' : 'open'));
      statusBuckets.filter(function (b) { return b.k === k; })[0].ids.push(t.id);
    });

    /* 问题主题聚类（TOP 问题） */
    const topicMap = {};
    created.forEach(function (t) {
      const k = t.topic || '未归类';
      if (!topicMap[k]) topicMap[k] = { name: k, count: 0, open: 0, ids: [], kinds: {} };
      topicMap[k].count++; topicMap[k].ids.push(t.id);
      topicMap[k].kinds[t.kind || '咨询'] = 1;
      if (t.status !== 'resolved') topicMap[k].open++;
    });
    const topTopics = Object.keys(topicMap).map(function (k) { return topicMap[k]; }).sort(function (a, b) { return b.count - a.count || b.open - a.open || a.name.localeCompare(b.name); });

    /* 事件（跨群协作聚合，不按部门切割） */
    const eventsAll = A.EVENTS.map(function (ev) {
      const v = A.eventView(ev, uid);
      const rel = A.threadsOf(ev.id).filter(function (t) { return A.canReadCid(t.cid, uid); });
      const replies = rel.reduce(function (n, t) { return n + (t.replies || []).length + (t.notes || []).length; }, 0);
      const pts = v.points || [];
      const times = [];
      pts.forEach(function (p) { const m = A.msg(p.mid); if (m && m.time) times.push(m.time); });
      times.sort();
      const spanH = (pts.length >= 2 && times.length >= 2) ? Math.max(0, dbHours(times[0], times[times.length - 1])) : 0;
      const state = v.state || ev.state || '';
      return {
        id: ev.id, title: ev.title, state: state, tone: dbEvTone(state),
        kind: /^RW-|台账|备件|盘点/.test(ev.id + ev.title) ? 'special' : 'fault',
        points: pts.length, count: rel.length, heat: pts.length + rel.length + replies,
        desc: v.conclusion || ev.conclusion || '', times: times, spanH: spanH
      };
    });
    const eventsShown = eventsAll.filter(function (e) { return evF === 'all' || e.kind === evF; }).sort(function (a, b) { return b.heat - a.heat || a.id.localeCompare(b.id); });
    const spans = eventsAll.filter(function (e) { return e.times.length >= 2; }).map(function (e) { return e.spanH; });
    const eventSpanHours = spans.length ? spans.reduce(function (a, b) { return a + b; }, 0) / spans.length : null;

    /* AI 辅助成效：周期内 AI 请求 / AI 操作 / 草稿采纳 / 事件进度分析覆盖 */
    const inPeriodAt = function (at) { const x = dbDateOf(at); return x >= from && x <= to; };
    const userDeptOK = function (u) { return !dept || (A.user(u).dept || '') === dept; };
    const tracesP = (A.state.traces || []).filter(function (tr) { return inPeriodAt(tr.at) && userDeptOK(tr.uid); });
    const aiAuditActs = ['AI 预填快捷回复', '消息 AI 总结', '消息 AI 解读', '调用个人 Skill', '拒绝调用技能'];
    const auditsAll = A.state.audit || [];
    const aiAuditsP = auditsAll.filter(function (a) { return inPeriodAt(a.at) && userDeptOK(a.uid) && aiAuditActs.indexOf(a.act) >= 0; });
    const draftAuditsP = aiAuditsP.filter(function (a) { return a.act === 'AI 预填快捷回复'; });
    const adoptAuditsP = auditsAll.filter(function (a) { return inPeriodAt(a.at) && userDeptOK(a.uid) && a.act === '快捷回复发送（采纳 AI 草稿）'; });
    const coveredSet = {};
    tracesP.forEach(function (tr) { if (tr.event && A.event(tr.event)) coveredSet[tr.event] = 1; });
    const coveredEvents = Object.keys(coveredSet);
    const traceTids = {};
    tracesP.forEach(function (tr) { if (tr.evAi && String(tr.evAi).indexOf('T:') === 0) traceTids[String(tr.evAi).slice(2)] = 1; });
    const aiThreads = created.filter(function (t) { return !!traceTids[t.id]; }).length;
    const ai = {
      total: tracesP.length + aiAuditsP.length,
      traces: tracesP, audits: aiAuditsP, drafts: draftAuditsP, adopted: adoptAuditsP,
      coveredEvents: coveredEvents, coverage: Math.round(coveredEvents.length / Math.max(1, A.EVENTS.length) * 100),
      draftCount: draftAuditsP.length, adoptedCount: adoptAuditsP.length,
      draftRate: draftAuditsP.length ? Math.round(adoptAuditsP.length / draftAuditsP.length * 100) : null,
      aiThreads: aiThreads
    };

    return {
      uid: uid, range: range, from: from, to: to, dept: dept, src: src, evF: evF, today: today,
      readable: readable, hidden: hidden, inDept: inDept, created: created,
      faults: faults, resolvedFaults: resolvedFaults, unresolvedFaults: unresolvedFaults, rate: rate,
      resolvedAll: resolvedAll, live: live, liveWaitVerify: liveWaitVerify, liveWaitFeedback: liveWaitFeedback, liveHigh: liveHigh,
      durations: durations, avgHours: avgHours, firstRes: firstRes, firstHours: firstHours,
      days: days, statusBuckets: statusBuckets, topTopics: topTopics,
      eventsAll: eventsAll, eventsShown: eventsShown, eventSpanHours: eventSpanHours, ai: ai
    };
  };

  A.dashLineSVG = function (days, range) {
    const W = 760, H = 258, L = 34, R = 16, T = 18, B = 34;
    const iw = W - L - R, ih = H - T - B;
    const n = days.length;
    const maxV = Math.max.apply(null, days.map(function (d) { return Math.max(d.created, d.resolved); }).concat([1]));
    const top = Math.max(4, Math.ceil(maxV / 4) * 4);
    const x = function (i) { return n === 1 ? L + iw / 2 : L + iw * i / (n - 1); };
    const y = function (v) { return T + ih - ih * v / top; };
    let grid = '';
    for (let k = 0; k <= 4; k++) {
      const v = top * (4 - k) / 4, yy = y(v);
      grid += '<line x1="' + L + '" y1="' + yy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + yy.toFixed(1) + '" class="dsh-grid' + (k === 4 ? ' base' : '') + '"/>' +
        '<text x="' + (L - 8) + '" y="' + (yy + 4).toFixed(1) + '" text-anchor="end" class="dsh-ax">' + v + '</text>';
    }
    const pathOf = function (key) { return days.map(function (d, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(d[key]).toFixed(1); }).join(' '); };
    const dotsOf = function (key, cls) { return days.map(function (d, i) { return '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(d[key]).toFixed(1) + '" r="' + (d[key] > 0 ? 3.4 : 2.1) + '" class="dsh-dot ' + cls + (d[key] > 0 ? '' : ' zero') + '"/>'; }).join(''); };
    const area = n > 1 ? (pathOf('created') + ' L' + x(n - 1).toFixed(1) + ' ' + y(0).toFixed(1) + ' L' + x(0).toFixed(1) + ' ' + y(0).toFixed(1) + ' Z') : '';
    let xl = '';
    const step = n <= 7 ? 1 : Math.ceil(n / 6);
    for (let i = 0; i < n; i++) {
      const last = i === n - 1;
      if (i !== 0 && !last && i % step !== 0) continue;
      if (last && n > 3 && i !== 0 && (i % step !== 0) && (i - Math.floor(i / step) * step) < Math.max(1, Math.ceil(step / 2))) continue;
      xl += '<text x="' + x(i).toFixed(1) + '" y="' + (H - 11) + '" text-anchor="middle" class="dsh-ax">' + days[i].date.slice(5).replace('-', '/') + '</text>';
    }
    let hits = '';
    for (let i = 0; i < n; i++) {
      const left = i === 0 ? L : (x(i - 1) + x(i)) / 2;
      const right = i === n - 1 ? W - R : (x(i) + x(i + 1)) / 2;
      if (right - left < 1) continue;
      const dd = days[i];
      hits += '<rect x="' + left.toFixed(1) + '" y="' + T + '" width="' + (right - left).toFixed(1) + '" height="' + ih + '" class="dsh-hit" data-act="dash-day" data-d="' + dd.date + '"><title>' + dd.date + ' · 新建问题 ' + dd.created + ' · 确认解决 ' + dd.resolved + '（点击查看明细）</title></rect>';
    }
    return '<div class="dsh-chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="问题趋势：新增与确认解决">' +
      '<defs><linearGradient id="dshAreaBlue" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2563EB" stop-opacity=".16"/><stop offset="100%" stop-color="#2563EB" stop-opacity="0"/></linearGradient></defs>' +
      grid + (area ? '<path d="' + area + '" fill="url(#dshAreaBlue)"/>' : '') +
      '<path d="' + pathOf('created') + '" class="dsh-line blue"/>' +
      '<path d="' + pathOf('resolved') + '" class="dsh-line green"/>' +
      dotsOf('created', 'blue') + dotsOf('resolved', 'green') + xl + hits +
      '</svg></div>' +
      '<div class="dsh-legend"><span><i class="dsh-dot-i blue"></i>新建问题</span><span><i class="dsh-dot-i green"></i>确认解决</span><span class="dsh-legend-tip">' + ic('info', 13) + ' 点击任意日期查看当天新建与确认解决的问题明细</span></div>';
  };

  A.dashDonut = function (d) {
    const total = d.created.length;
    const R = 50, C = 2 * Math.PI * R, cx = 66, cy = 66, sw = 17;
    let segs = '', acc = 0;
    d.statusBuckets.forEach(function (b) {
      const n = b.ids.length;
      if (!n || !total) return;
      const len = C * n / total;
      segs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="' + b.color + '" stroke-width="' + sw + '" stroke-dasharray="' + Math.max(0.5, len - 1.6).toFixed(1) + ' ' + (C - len + 1.6).toFixed(1) + '" stroke-dashoffset="' + (-acc).toFixed(1) + '" transform="rotate(-90 66 66)"/>';
      acc += len;
    });
    const rows = total ? d.statusBuckets.filter(function (b) { return b.ids.length; }).map(function (b) {
      return '<button type="button" class="dsh-drow" data-act="dash-drill" data-k="status" data-sub="' + b.k + '" aria-label="查看' + esc(b.name) + '问题"><i style="background:' + b.color + '"></i><span class="dsh-dname">' + esc(b.name) + '</span><b>' + b.ids.length + '</b><small>' + Math.round(b.ids.length / total * 100) + '%</small></button>';
    }).join('') : '<p class="muted small">当前筛选下没有问题单。</p>';
    return '<div class="dsh-donut">' +
      '<svg viewBox="0 0 132 132" width="150" height="150" role="img" aria-label="问题状态分布"><circle cx="66" cy="66" r="50" fill="none" stroke="#EDF1F7" stroke-width="' + sw + '"/>' + segs +
      '<text x="66" y="63" text-anchor="middle" class="dsh-dnum">' + total + '</text><text x="66" y="81" text-anchor="middle" class="dsh-dlab">条问题</text></svg>' +
      '<div class="dsh-dlist">' + rows + '</div></div>';
  };

  /* 看板下钻弹窗：所有数字都能看到具体问题单，并可直接跳到工作台处理 */
  A.dashDrill = function (k, sub) {
    const f = A.state.dash || {};
    const d = A.dashData(f);
    const rangeLabel = d.range === 1 ? '今日' : ('近 ' + d.range + ' 天');
    const ctxLine = '统计周期 ' + rangeLabel + '（' + d.from + ' ~ ' + d.to + '）· 部门：' + (d.dept || '全部部门') + ' · 问题来源：' + (d.src === 'group' ? '仅群聊' : (d.src === 'dm' ? '仅单聊' : '群聊 + 单聊')) + '。';
    const openBtn = function (t) { return '<button class="btn sm ghost dsh-openbtn" data-act="dash-thread" data-t="' + esc(t.id) + '">在工作台打开</button>'; };
    const listByIds = function (ids) { return (ids || []).map(function (id) { return A.thread(id); }).filter(Boolean); };
    const tbl = function (list, head, rowFn, empty) {
      if (!list.length) return '<p class="muted small dsh-empty">' + esc(empty || '暂无记录。') + '</p>';
      return '<div class="tblwrap"><table class="tbl dsh-dtbl"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + list.map(rowFn).join('') + '</tbody></table></div>';
    };
    const stdRows = function (list, extra) {
      return tbl(list, ['问题单号', '问题摘要', '提问人', '处理人', '状态', '提问时间', '分类', '意图', ''], function (t) {
        return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td>' + dbStatusTag(t.status) + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="nowrap">' + esc(t.kind || '—') + '</td><td>' + esc(t.topic || '—') + '</td><td class="nowrap">' + (extra ? extra(t) : '') + openBtn(t) + '</td></tr>';
      });
    };
    let title = '', body = '';
    if (k === 'rate') {
      const pct = d.rate == null ? '—' : d.rate + '%';
      title = '故障解决率明细';
      body = '<div class="dshdl-top"><div class="dshdl-big"><small>故障解决率</small><b>' + pct + '</b><span>' + (d.faults.length ? '已确认解决 ' + d.resolvedFaults.length + ' / 新建故障 ' + d.faults.length + ' · 未闭环 ' + d.unresolvedFaults.length + ' 起' : '周期内没有新建故障问题，分母为 0，不计算') + '</span></div>' +
        '<div class="dshdl-formula"><small>计算口径</small><p>故障解决率 = 已确认解决的故障问题数 ÷ 同期新建故障问题数 × 100%</p><p class="code">' + (d.faults.length ? d.resolvedFaults.length + ' ÷ ' + d.faults.length + ' × 100% = ' + d.rate + '%' : '分母为 0，不计算') + '</p></div></div>' +
        '<p class="muted small dsh-dl-note">' + ctxLine + ' 仅统计当前身份有权读取的问题单；故障类问题单指 kind=故障；状态为「已解决」计入分子，其余状态（待回复 / 待认领 / 已回复待确认 / 重开 / 部分恢复）计入分母并列为未闭环。</p>' +
        '<h4 class="dshdl-h">已确认解决 <em>' + d.resolvedFaults.length + '</em></h4>' +
        tbl(d.resolvedFaults, ['问题单号', '问题摘要', '提问人', '处理人', '提问时间', '确认解决时间', '处置耗时', ''], function (t) {
          const h = dbHours(t.askedAt, t.resolvedAt);
          return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="small nowrap">' + (t.resolvedAt ? esc(A.shortTime(t.resolvedAt)) : '—') + '</td><td class="nowrap">' + (h > 0 ? esc(dbDurText(h)) : '—') + '</td><td class="nowrap">' + openBtn(t) + '</td></tr>';
        }, '周期内暂无已确认解决的故障问题。') +
        '<h4 class="dshdl-h">未闭环 / 未解决 <em>' + d.unresolvedFaults.length + '</em></h4>' +
        tbl(d.unresolvedFaults, ['问题单号', '问题摘要', '当前状态', '提问人', '处理人', '提问时间', '未闭环原因', ''], function (t) {
          const why = t.status === 'reopened' ? '验证未通过 / 问题重开，重新处理中' : (t.status === 'partial' ? '仅部分恢复，待继续验证' : (t.status === 'replied' ? '已回复，等待提问人确认' : (t.status === 'unclaimed' ? '尚未认领，无人接手' : '尚未回复 / 未确认解决')));
          return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td>' + dbStatusTag(t.status) + '</td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="small muted">' + why + '</td><td class="nowrap">' + openBtn(t) + '</td></tr>';
        }, '没有未闭环的故障问题。');
    } else if (k === 'live') {
      title = '进行中问题明细（' + d.live.length + ' 起）';
      body = '<div class="dshdl-chips"><span><small>待验证 / 待确认</small><b>' + d.liveWaitVerify.length + '</b></span><span><small>待回访 / 待反馈</small><b>' + d.liveWaitFeedback.length + '</b></span><span class="warn"><small>高风险（重开 / 部分恢复）</small><b>' + d.liveHigh.length + '</b></span></div>' +
        '<p class="muted small dsh-dl-note">' + ctxLine + ' 「进行中」指当前尚未解决且未关闭的问题单（含待回复、待认领、已回复待确认、重开与部分恢复）。</p>' +
        stdRows(d.live);
    } else if (k === 'eff') {
      const keys = {
        first: ['首次响应时长', dbDurText(d.firstHours), '首次响应时长 = 问题提问时间到第一条回复时间的平均间隔（仅统计周期内新建且已有回复的问题）。'],
        solve: ['问题解决时长', dbDurText(d.avgHours), '问题解决时长 = 周期内已确认解决的问题，从提问到确认解决的平均耗时。'],
        span: ['事件处置时长', dbDurText(d.eventSpanHours), '事件处置时长 = 当前身份可见事件节点首末时间跨度的平均值（至少 2 个可见节点才计入）。'],
        total: ['提问总量', d.created.length + ' 条', '当前周期、部门与来源筛选下的问题单总量。'],
        resolved: ['已确认解决', d.resolvedAll.length + ' 条', '当前周期、部门与来源筛选下状态为「已解决」的问题单（含故障、咨询、资源）。'],
        live: ['待人工核实 / 未结', d.live.length + ' 条', '当前周期、部门与来源筛选下尚未解决且未关闭的问题单。']
      };
      const cfg = keys[sub || 'first'] || keys.first;
      title = '效率指标明细 · ' + cfg[0];
      let content = '';
      if (sub === 'first') {
        const list = d.created.filter(function (t) { return d.firstRes[t.id] != null; });
        content = tbl(list, ['问题单号', '问题摘要', '提问人', '处理人', '提问时间', '首次回复时间', '响应时长', ''], function (t) {
          const rs = (t.replies || []).slice().sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
          return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="small nowrap">' + esc(A.shortTime((rs[0] || {}).time)) + '</td><td class="nowrap">' + esc(dbDurText(d.firstRes[t.id])) + '</td><td class="nowrap">' + openBtn(t) + '</td></tr>';
        }, '周期内暂无同时具备提问时间与首次回复时间的问题单。');
      } else if (sub === 'solve') {
        const list = d.resolvedAll.filter(function (t) { return d.durations[t.id] != null; });
        content = tbl(list, ['问题单号', '问题摘要', '提问人', '处理人', '提问时间', '确认解决时间', '处置耗时', ''], function (t) {
          return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="small nowrap">' + esc(A.shortTime(t.resolvedAt)) + '</td><td class="nowrap">' + esc(dbDurText(d.durations[t.id])) + '</td><td class="nowrap">' + openBtn(t) + '</td></tr>';
        }, '周期内暂无已确认解决且带确认解决时间的问题单。');
      } else if (sub === 'span') {
        content = tbl(d.eventsAll, ['事件', '可见节点数', '最早可见节点', '最新可见节点', '跨度', '状态'], function (e) {
          return '<tr><td><b>' + esc(e.title) + '</b> <span class="code">' + esc(e.id) + '</span></td><td>' + e.points + '</td><td class="small nowrap">' + (e.times[0] ? esc(A.shortTime(e.times[0])) : '—') + '</td><td class="small nowrap">' + (e.times.length ? esc(A.shortTime(e.times[e.times.length - 1])) : '—') + '</td><td class="nowrap">' + (e.points >= 2 && e.times.length >= 2 ? esc(dbDurText(e.spanH)) : '—') + '</td><td><span class="tag ' + e.tone + '">' + esc(e.state) + '</span></td></tr>';
        }, '当前身份暂无可见事件节点。');
      } else if (sub === 'resolved') {
        content = stdRows(d.resolvedAll);
      } else if (sub === 'live') {
        content = stdRows(d.live);
      } else {
        content = stdRows(d.created);
      }
      body = '<div class="dshdl-top"><div class="dshdl-big"><small>' + cfg[0] + '</small><b>' + cfg[1] + '</b><span>' + ctxLine + '</span></div></div><p class="muted small dsh-dl-note">' + cfg[2] + '</p>' + content;
    } else if (k === 'ai') {
      const a = d.ai;
      title = 'AI 辅助成效明细';
      body = '<div class="dshdl-chips"><span><small>进度分析覆盖事件</small><b>' + a.coveredEvents.length + ' / ' + A.EVENTS.length + '</b></span><span><small>AI 进度分析 / 问答次数</small><b>' + a.total + '</b></span><span><small>生成草稿份数</small><b>' + a.draftCount + '</b></span><span><small>草稿采纳率</small><b>' + (a.draftRate == null ? '—' : a.draftRate + '%') + '</b></span></div>' +
        '<p class="muted small dsh-dl-note">' + ctxLine + ' AI 辅助次数 = 当前周期内云网办公请求（含群聊总结、单问与追问）与 AI 预填回复、消息 AI 总结/解读、Skill 调用等操作记录之和；草稿采纳 = 使用 AI 预填草稿后实际发送的回复；事件进度分析覆盖 = 有 AI 分析/问答请求关联到的事件数。</p>' +
        '<h4 class="dshdl-h">AI 请求记录 <em>' + a.traces.length + '</em></h4>' +
        (a.traces.length ? '<div class="tblwrap"><table class="tbl dsh-dtbl"><thead><tr><th>请求号</th><th>时间</th><th>提问人</th><th>意图</th><th>关联事件</th><th>来源数</th><th>问题摘要</th></tr></thead><tbody>' + a.traces.map(function (tr) {
          return '<tr><td class="code nowrap">' + esc(tr.id) + '</td><td class="small nowrap">' + esc(A.shortTime(tr.at)) + '</td><td class="nowrap">' + esc(A.name(tr.uid)) + '</td><td>' + esc(tr.intent || '—') + (tr.skill ? ' · ' + esc(tr.skill) : '') + (tr.failed ? ' <span class="tag danger">未完成</span>' : '') + '</td><td class="code nowrap">' + esc(tr.event || '—') + '</td><td class="nowrap">' + (tr.refs || []).length + ' 条</td><td class="small">' + esc(clip(tr.question, 46)) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="muted small dsh-empty">当前周期内还没有 AI 请求记录。可在云网办公提问或总结群聊，或在事件/问题详情中使用 AI 辅助分析。</p>') +
        '<h4 class="dshdl-h">AI 草稿与采纳记录 <em>' + (a.audits.length + a.adopted.length) + '</em></h4>' +
        (a.audits.length || a.adopted.length ? '<ul class="dshdl-aud">' + a.audits.concat(a.adopted).sort(function (x, y) { return String(y.at).localeCompare(String(x.at)); }).map(function (x) { return '<li><span class="tag ' + (x.act.indexOf('采纳') >= 0 ? 'ok' : 'info') + '">' + esc(x.act) + '</span><span>' + esc(A.name(x.uid)) + ' · ' + esc(A.shortTime(x.at)) + ' · ' + esc(clip(x.detail, 64)) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted small dsh-empty">暂无 AI 草稿记录。</p>');
    } else if (k === 'day') {
      const dd = d.days.filter(function (x) { return x.date === sub; })[0];
      if (!dd) { title = '日期明细'; body = '<p class="muted">未找到该日期。</p>'; }
      else {
        const cl = listByIds(dd.createdIds), rl = listByIds(dd.resolvedIds);
        title = dd.date + ' · 新建 ' + dd.created + ' 条 · 确认解决 ' + dd.resolved + ' 条';
        body = '<p class="muted small dsh-dl-note">' + ctxLine + ' 点击任意行右侧按钮可进入工作台查看完整时间线与依据。</p>' +
          '<h4 class="dshdl-h">当天新建问题 <em>' + cl.length + '</em></h4>' + stdRows(cl);
        if (!cl.length) body += '';
        body += '<h4 class="dshdl-h">当天确认解决问题 <em>' + rl.length + '</em></h4>' +
          tbl(rl, ['问题单号', '问题摘要', '提问人', '处理人', '提问时间', '确认解决时间', '状态', ''], function (t) {
            return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="small nowrap">' + esc(A.shortTime(t.resolvedAt)) + '</td><td>' + dbStatusTag(t.status) + '</td><td class="nowrap">' + openBtn(t) + '</td></tr>';
          }, '当天没有确认解决的问题。');
      }
    } else if (k === 'status') {
      const b = d.statusBuckets.filter(function (x) { return x.k === sub; })[0];
      if (!b) return;
      title = '问题状态 · ' + b.name + '（' + b.ids.length + '）';
      body = '<p class="muted small dsh-dl-note">' + ctxLine + ' 状态按问题单当前状态归类：待回复 / 待认领 = 待回复与待认领；已回复 · 待确认 = 已回复与已确认收到；重开 / 部分恢复 = 重新处理中与部分恢复待验证；已解决 = 已解决。</p>' + stdRows(listByIds(b.ids));
    } else if (k === 'topic') {
      const tp = d.topTopics.filter(function (x) { return x.name === sub; })[0];
      if (!tp) return;
      title = 'TOP 问题 · ' + sub + '（' + tp.count + ' 条）';
      body = '<div class="dshdl-top"><div class="dshdl-big"><small>主题「' + esc(tp.name) + '」</small><b>' + tp.count + ' 条</b><span>未决 ' + tp.open + ' 条 · 占当前筛选问题总量 ' + Math.round(tp.count / Math.max(1, d.created.length) * 100) + '%</span></div></div><p class="muted small dsh-dl-note">' + ctxLine + ' 同类问题按 problem.topic 聚类；点击「在工作台打开」可查看该问题的原文与处理记录。</p>' + stdRows(listByIds(tp.ids));
    } else if (k === 'recent') {
      title = '最近问题 · 全部 ' + d.created.length + ' 条';
      body = '<p class="muted small dsh-dl-note">' + ctxLine + ' 按提问时间倒序排列；点击「在工作台打开」可查看完整详情与原文依据。</p>' + stdRows(d.created);
    }
    if (!title) return;
    A.modal({ title: title, body: body, wide: true });
  };
  A.actions['dash-drill'] = function (el) { A.dashDrill(el.getAttribute('data-k'), el.getAttribute('data-sub') || ''); };
  A.actions['dash-day'] = function (el) { A.dashDrill('day', el.getAttribute('data-d') || ''); };
  A.actions['dash-dept'] = function (el) { A.state.dash.dept = el.getAttribute('data-v') || ''; A.save(); A.render(); };
  A.actions['dash-ev'] = function (el) { A.state.dash.ev = el.getAttribute('data-v') || 'all'; A.save(); A.render(); };
  A.actions['dash-range'] = function (el) { A.state.dash.range = A.dashRange(el.getAttribute('data-v')); A.state.dash.from = ''; A.state.dash.to = ''; A.save(); A.render(); };
  A.actions['dash-goto-work'] = function () {
    A.state.work.filter = 'all'; A.state.work.q = ''; A.state.work.detail = ''; A.state.work.page = 1;
    A.go('work');
  };
  A.actions['dash-event'] = function (el) {
    const id = el.getAttribute('data-ev');
    if (!A.event(id)) return;
    A.state.work.filter = 'all'; A.state.work.q = ''; A.state.work.detail = id; A.state.work.page = 1; A.state.asOf = '';
    A.go('work');
    A.toast('已进入工作台查看事件 ' + id);
  };
  A.actions['dash-thread'] = function (el) {
    const t = A.thread(el.getAttribute('data-t'));
    if (!t) return;
    if (!A.canReadCid(t.cid, A.state.uid)) { A.toast('当前身份无权查看该问题所在会话'); return; }
    A.closeModal();
    A.state.work.filter = 'all'; A.state.work.q = ''; A.state.work.detail = 'T:' + t.id; A.state.work.page = 1; A.state.asOf = '';
    A.go('work');
    A.toast('已打开问题 ' + t.id + '，可在详情中查看时间线与原文依据');
  };

  A.viewDash = function () {
    const uid = A.state.uid;
    const u = A.user(uid);
    const f = A.state.dash || (A.state.dash = {});
    f.range = A.dashRange(f.range);
    if (typeof f.dept !== 'string') f.dept = '';
    if (['all', 'group', 'dm'].indexOf(f.src) < 0) f.src = 'all';
    if (['all', 'fault', 'special'].indexOf(f.ev) < 0) f.ev = 'all';
    const d = A.dashData(f);
    const rk = A.roleKey(uid);
    const rangeLabel = d.range === 1 ? '今日' : ('近 ' + d.range + ' 天');
    const deptPills = [{ v: '', label: '全部部门' }].concat(A.DASH_DEPTS.map(function (x) { return { v: x, label: x + (x === u.dept ? '（本部门）' : '') }; })).map(function (x) {
      return '<button type="button" class="dsh-pill' + (f.dept === x.v ? ' on' : '') + '" data-act="dash-dept" data-v="' + esc(x.v) + '" aria-pressed="' + (f.dept === x.v) + '">' + esc(x.label) + '</button>';
    }).join('');
    const segs = [[1, '今日'], [7, '近 7 天'], [30, '近 30 天']].map(function (x) {
      return '<button type="button" class="dsh-segbtn' + (d.range === x[0] ? ' on' : '') + '" data-act="dash-range" data-v="' + x[0] + '" aria-pressed="' + (d.range === x[0]) + '">' + x[1] + '</button>';
    }).join('');
    const srcSel = '<select id="dashSrc" class="sel dsh-src" data-act="dash-src" aria-label="问题来源"><option value="all"' + (f.src === 'all' ? ' selected' : '') + '>问题：群聊 + 单聊</option><option value="group"' + (f.src === 'group' ? ' selected' : '') + '>问题：仅群聊</option><option value="dm"' + (f.src === 'dm' ? ' selected' : '') + '>问题：仅单聊</option></select>';
    const evBtn = function (v, label) { return '<button type="button" class="dsh-evbtn' + (f.ev === v ? ' on' : '') + '" data-act="dash-ev" data-v="' + v + '" aria-pressed="' + (f.ev === v) + '">' + label + '</button>'; };

    const ratePct = d.rate == null ? '—' : (String(d.rate).replace(/\.0$/, '') + '<small>%</small>');
    const rateSub = d.faults.length ? ('已确认解决 ' + d.resolvedFaults.length + ' / 新建故障 ' + d.faults.length + ' · 未闭环 ' + d.unresolvedFaults.length + ' 起') : '周期内没有新建故障问题 · 分母为 0，不计算';
    const avgP = dbDurParts(d.avgHours);
    const aiRateTxt = d.ai.draftRate == null ? '—' : (d.ai.draftRate + '%');
    const liveSub = '待验证/待确认 ' + d.liveWaitVerify.length + ' · 待回访/待反馈 ' + d.liveWaitFeedback.length + ' · 高风险 ' + d.liveHigh.length;
    const aiSub = '草稿 ' + d.ai.draftCount + ' 份 · 采纳率 ' + aiRateTxt + ' · 进度分析覆盖 ' + d.ai.coverage + '%';
    const eff = function (key, p, label, tone) {
      return '<button type="button" class="dsh-eff-tile' + (tone ? ' ' + tone : '') + '" data-act="dash-drill" data-k="eff" data-sub="' + key + '"><b>' + esc(p.v) + (p.u ? '<small>' + esc(p.u) + '</small>' : '') + '</b><span>' + label + '</span></button>';
    };
    const aiStat = function (sub, val, label, note) {
      return '<button type="button" class="dsh-aistat" data-act="dash-drill" data-k="ai"><b>' + val + '</b><span>' + label + '</span><small>' + esc(note) + '</small></button>';
    };
    const prog = function (label, val, pct) {
      const w = Math.max(0, Math.min(100, pct || 0));
      return '<div class="dsh-prog"><span class="dsh-prog-lab">' + label + '</span><span class="dsh-prog-track"><i style="width:' + w + '%"></i></span><b>' + val + '</b></div>';
    };

    return '<div class="page dashpage dsh13" id="dashPage">' +
      '<div class="dsh-head"><div><h1>数据看板</h1><p class="dsh-head-sub">' + esc(u.name) + ' · ' + esc(u.dept) + ' ' + esc(u.position) + ' · ' + esc(A.ROLE_LABEL[rk] || '') + ' · 当前可读的模拟问题单 · 精选事件无法计算正式关单率或真实问题单解决率</p></div>' +
      '<span class="dsh-live">' + ic('shield', 13) + ' 原型模拟统计 · A 全量看板未接入</span></div>' +
      '<div class="dsh-top"><div class="dsh-depts" role="group" aria-label="问题单部门"><span class="dsh-depts-lab">' + ic('building', 16) + ' 问题单部门</span>' + deptPills + '</div>' +
      '<div class="dsh-ctrl"><div class="dsh-seg" role="group" aria-label="统计周期">' + segs + '</div>' + srcSel + '</div></div>' +
      '<div class="dsh-note"><span class="dsh-note-ic">' + ic('info', 15) + '</span><span class="dsh-note-txt">统计周期 <b>' + rangeLabel + '</b>（' + d.from.slice(5) + ' ~ ' + d.to.slice(5) + '） · 问题范围 <b>' + esc(d.dept || '全部部门') + '</b> · 事件按跨群协作范围聚合，不按部门切割；部门筛选作用于问题单、TOP 问题与 AI 辅助指标。</span><button type="button" class="btn primary sm dsh-gowork" data-act="dash-goto-work">' + ic('work', 15) + ' 进入工作台看事件进度</button></div>' +

      '<div class="dsh-sechead"><div class="dsh-sectitle"><h2>问题进展与解决</h2><span>周期内问题单 · 部门 / 周期 / 来源筛选联动下方全部指标</span></div><div class="dsh-evfilter" role="group" aria-label="事件筛选">' + evBtn('all', '全部事件') + evBtn('fault', '仅故障事件') + evBtn('special', '仅专项任务') + '</div></div>' +

      '<div class="dsh-kpis">' +
        '<button type="button" class="dsh-kpi dsh-kpi-rate" data-act="dash-drill" data-k="rate" aria-label="查看故障解决率明细"><div class="dsh-kpi-top"><span class="dsh-kpi-name">故障解决率</span><span class="dsh-badge">可复算</span><span class="dsh-kpi-ic">' + ic('target', 20) + '</span></div><div class="dsh-kpi-val">' + ratePct + '</div><div class="dsh-kpi-sub">' + esc(rateSub) + '</div><div class="dsh-kpi-cta">' + ic('arrowr', 13) + ' 点击查看具体解决情况</div></button>' +
        '<button type="button" class="dsh-kpi dsh-kpi-live" data-act="dash-drill" data-k="live" aria-label="查看进行中问题明细"><div class="dsh-kpi-top"><span class="dsh-kpi-name">进行中问题</span><span class="dsh-kpi-ic">' + ic('alert', 20) + '</span></div><div class="dsh-kpi-val">' + d.live.length + '<small> 起</small></div><div class="dsh-kpi-sub">' + esc(liveSub) + '</div><div class="dsh-kpi-cta">' + ic('arrowr', 13) + ' 点击查看进行中清单</div></button>' +
        '<button type="button" class="dsh-kpi dsh-kpi-avg" data-act="dash-drill" data-k="eff" data-sub="solve" aria-label="查看问题处置耗时明细"><div class="dsh-kpi-top"><span class="dsh-kpi-name">平均问题处置时长</span><span class="dsh-kpi-ic">' + ic('clock', 20) + '</span></div><div class="dsh-kpi-val">' + esc(avgP.v) + (avgP.u ? '<small> ' + esc(avgP.u) + '</small>' : '') + '</div><div class="dsh-kpi-sub">周期内确认解决 ' + d.resolvedAll.length + ' 起 · 发现 → 确认解决</div><div class="dsh-kpi-cta">' + ic('arrowr', 13) + ' 点击查看处置耗时明细</div></button>' +
        '<button type="button" class="dsh-kpi dsh-kpi-ai" data-act="dash-drill" data-k="ai" aria-label="查看 AI 辅助成效明细"><div class="dsh-kpi-top"><span class="dsh-kpi-name">AI 辅助成效</span><span class="dsh-kpi-ic">' + ic('ai', 20) + '</span></div><div class="dsh-kpi-val">' + d.ai.total + '<small> 次</small></div><div class="dsh-kpi-sub">' + esc(aiSub) + '</div><div class="dsh-kpi-cta">' + ic('arrowr', 13) + ' 点击查看 AI 明细</div></button>' +
      '</div>' +

      '<div class="dsh-row dsh-row-chart">' +
        '<section class="dsh-card dsh-trend"><div class="dsh-card-head"><h3>' + ic('dash', 17) + ' 问题趋势：新增与确认解决</h3><span class="dsh-sub">' + rangeLabel + ' · 按日统计 · 点击日期下钻</span></div>' + A.dashLineSVG(d.days, d.range) +
          '<p class="dsh-note-inline">' + ic('info', 13) + ' 解决率 = 周期内新建且已确认解决的故障问题数 ÷ 同期新建有效故障问题数；确认解决以问题状态「已解决」为准，未结案计入分母，不按 0% 或消息量替代。</p></section>' +
        '<section class="dsh-card dsh-status"><div class="dsh-card-head"><h3>' + ic('refresh', 17) + ' 问题状态分布</h3><span class="dsh-sub">当前未关闭 / 已关闭问题构成</span></div>' + A.dashDonut(d) +
          '<p class="dsh-note-inline">' + ic('info', 13) + ' 点击任意状态行查看对应问题单清单；状态按问题单当前处理状态归类。</p></section>' +
      '</div>' +

      '<div class="dsh-row dsh-row-top">' +
        '<section class="dsh-card dsh-topev"><div class="dsh-card-head"><h3>' + ic('flag', 17) + ' TOP 事件</h3><span class="dsh-sub">按讨论热度（可见节点 + 相关问题与回复）排序，点击进入工作台下钻</span></div>' +
          (d.eventsShown.length ? '<div class="dsh-toplist">' + d.eventsShown.slice(0, 5).map(function (e, i) {
            return '<button type="button" class="dsh-topev-item" data-act="dash-event" data-ev="' + esc(e.id) + '"><span class="dsh-rank' + (i < 3 ? ' top' : '') + '">' + (i + 1) + '</span><span class="dsh-topev-main"><span class="dsh-topev-title"><b>' + esc(e.title) + '</b><code>' + esc(e.id) + '</code><span class="tag ' + e.tone + '">' + esc(e.state) + '</span>' + (e.kind === 'special' ? '<span class="tag info">专项任务</span>' : '') + '</span><span class="dsh-topev-desc">' + esc(clip(e.desc, 62)) + '</span></span><span class="dsh-topev-side"><b>' + e.heat + '</b><small>条讨论</small><i>' + ic('arrowr', 14) + '</i></span></button>';
          }).join('') + '</div>' : '<div class="dsh-emptybox">' + ic('folder', 22) + '<p class="muted small">该筛选下暂无事件。</p></div>') +
        '</section>' +
        '<section class="dsh-card dsh-toptopic"><div class="dsh-card-head"><h3>' + ic('target', 17) + ' TOP 问题</h3><span class="dsh-sub">同类问题聚类 · ' + esc(d.dept || '全部部门') + ' · ' + rangeLabel + '</span></div>' +
          (d.topTopics.length ? '<div class="dsh-topics">' + d.topTopics.slice(0, 5).map(function (t, i) {
            const pct = Math.round(t.count / Math.max(1, d.created.length) * 100);
            return '<button type="button" class="dsh-topic-item" data-act="dash-drill" data-k="topic" data-sub="' + esc(t.name) + '"><span class="dsh-rank' + (i < 3 ? ' top' : '') + '">' + (i + 1) + '</span><span class="dsh-topic-main"><span class="dsh-topic-title">' + esc(t.name) + '<small>未决 ' + t.open + '</small></span><span class="dsh-track"><i style="width:' + Math.max(6, Math.round(t.count / Math.max(1, d.topTopics[0].count) * 100)) + '%"></i></span></span><span class="dsh-topic-val"><b>' + t.count + ' 条</b><small>' + pct + '%</small></span></button>';
          }).join('') + '</div>' : '<div class="dsh-emptybox">' + ic('folder', 22) + '<p class="muted small">当前筛选下暂无问题主题。</p></div>') +
          '<p class="dsh-foot-tip">占比 = 主题问题数 ÷ 当前筛选问题总量（' + d.created.length + ' 条）；点击某一行可下钻到问题单。</p></section>' +
      '</div>' +

      '<div class="dsh-row dsh-row-ai">' +
        '<section class="dsh-card dsh-ai"><div class="dsh-card-head"><h3>' + ic('ai', 17) + ' AI 辅助成效</h3><span class="dsh-sub">贯穿“看进展 → 找依据 → 拟回复 → 人确认”</span><span class="dsh-spacer"></span><span class="dsh-live-tag">本地实时统计</span></div>' +
          '<div class="dsh-aistats">' + aiStat('coverage', d.ai.coverage + '%', '事件进度分析覆盖率', '覆盖 ' + d.ai.coveredEvents.length + ' / ' + A.EVENTS.length + ' 个事件') + aiStat('total', d.ai.total + ' 次', 'AI 进度分析 / 问答次数', '请求 ' + d.ai.traces.length + ' · 其他 AI 操作 ' + (d.ai.total - d.ai.traces.length)) + aiStat('draft', d.ai.draftCount + ' 份', '生成草稿份数', 'AI 预填回复草稿') + aiStat('rate', aiRateTxt, '草稿采纳率', d.ai.draftCount ? ('已采纳 ' + d.ai.adoptedCount + ' / ' + d.ai.draftCount + ' 份') : '暂无草稿') + '</div>' +
          '<div class="dsh-progs">' + prog('事件进度分析覆盖', d.ai.coveredEvents.length + ' / ' + A.EVENTS.length, d.ai.coverage) + prog('草稿被本人采纳', d.ai.draftCount ? (d.ai.draftRate + '%（' + d.ai.adoptedCount + ' / ' + d.ai.draftCount + '）') : '—', d.ai.draftRate || 0) + prog('问题 AI 辅助分析覆盖', d.ai.aiThreads + ' / ' + d.created.length, d.created.length ? Math.round(d.ai.aiThreads / d.created.length * 100) : 0) + '</div>' +
          '<p class="dsh-aibound"><b>AI 的边界：</b>AI 负责查证、归并、提示缺口与起草；不自动发消息、不代替人工确认恢复、不承诺对外口径。草稿需本人预填并点击发送后才生效。</p></section>' +
        '<section class="dsh-card dsh-eff"><div class="dsh-card-head"><h3>' + ic('clock', 17) + ' 响应与解决效率</h3><span class="dsh-sub">问题单 · ' + esc(d.dept || '全部部门') + '</span></div>' +
          '<div class="dsh-effgrid">' + eff('first', dbDurParts(d.firstHours), '首次响应时长') + eff('solve', dbDurParts(d.avgHours), '问题解决时长') + eff('span', dbDurParts(d.eventSpanHours), '事件处置时长') + eff('total', { v: String(d.created.length), u: '条' }, '提问总量') + eff('resolved', { v: String(d.resolvedAll.length), u: '条' }, '已确认解决', 'ok') + eff('live', { v: String(d.live.length), u: '条' }, '待人工核实 / 未结', d.live.length ? 'warn' : '') + '</div>' +
          '<div class="dsh-rules"><b>指标口径说明</b><ul>' +
            '<li><b>故障解决率：</b>周期内新建的故障类问题单中「已确认解决」的占比；未结案计入分母，不按消息量或 AI 自动答复替代。</li>' +
            '<li><b>平均问题处置时长：</b>周期内已确认解决的问题从提问到确认解决的平均耗时；首次响应时长 = 提问到第一条回复的平均耗时。</li>' +
            '<li><b>事件处置时长：</b>按当前身份可见的事件节点首末时间跨度平均估算（至少 2 个可见节点才计入）。</li>' +
            '<li><b>数据边界：</b>只统计当前身份有权读取的问题单与事件；' + (d.hidden ? '另有 ' + d.hidden + ' 条无权查看的问题记录已排除。' : '当前身份可读全部问题记录。') + '</li>' +
          '</ul></div></section>' +
      '</div>' +

      '<section class="dsh-card dsh-recent"><div class="dsh-card-head"><h3>' + ic('layer', 17) + ' 最近问题</h3><span class="dsh-sub">' + esc(d.dept || '全部部门') + ' · ' + rangeLabel + '（' + d.from.slice(5) + ' ~ ' + d.to.slice(5) + '）· 共 ' + d.created.length + ' 条</span><span class="dsh-spacer"></span><button type="button" class="link dsh-all" data-act="dash-drill" data-k="recent">查看全部 →</button></div>' +
        (d.created.length ? '<div class="tblwrap"><table class="tbl dsh-tbl"><thead><tr><th>问题单号</th><th>问题摘要</th><th>提问人</th><th>意图</th><th>状态</th><th>提问时间</th><th>处理人</th></tr></thead><tbody>' + d.created.slice(0, 6).map(function (t) {
          return '<tr class="dsh-rowlink" data-act="dash-thread" data-t="' + esc(t.id) + '" tabindex="0"><td class="code nowrap">' + esc(t.id) + '</td><td><b>' + esc(t.title) + '</b></td><td class="nowrap">' + esc(A.name(t.askedBy)) + '</td><td>' + esc(t.topic || t.kind || '—') + '</td><td>' + dbStatusTag(t.status) + '</td><td class="small nowrap">' + esc(A.shortTime(t.askedAt)) + '</td><td class="nowrap">' + (t.assignee ? esc(A.name(t.assignee)) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="dsh-emptybox tall">' + ic('search', 24) + '<p class="muted small">当前筛选下没有问题单。可切换部门、时间范围或问题来源查看其他记录。</p></div>') +
      '</section>' +
      '</div>';
  };

    /* ================= 系统管理（后台） ================= */
  const DEFAULT_PROMPT = '只引用当前身份有权查看的消息；标注时点与范围；缺什么就说什么，不承诺未验证的恢复时间；建议含理由、适用范围、证据；联系他人或转人工前由本人确认。';

  /* ---------- 配置默认值（持久化在 A.state.admin 下） ---------- */
  A.adminModelDefaults = function () {
    return {
      baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-v4-pro', apiKey: 'sk-astra-demo-7f3c9b2e1d4a8c6f0b2e3f9a',
      temperature: 0.3, maxTokens: 2048, timeout: 55,
      topK: 8, finalK: 5, vectorWeight: 0.6, fullWeight: 0.4, minScore: 0.35, defaultRange: '30', topicGap: 30
    };
  };
  A.adminModelCfg = function () {
    const a = A.state.admin;
    if (!a.modelCfg) a.modelCfg = {};
    return Object.assign({}, A.adminModelDefaults(), a.modelCfg);
  };
  A.adminTimeoutDefaults = function () {
    return {
      timeoutMinutes: 120, cron: '*/10 * * * *',
      autoPending: true, autoManual: true, autoReopen: true, autoNotify: true,
      rules: '超时, 待核, 转人工, 重开, 部分恢复',
      remindDaily: true, remindOverdue: true, remindWeekly: false, lastScan: ''
    };
  };
  A.adminTimeoutCfg = function () {
    const a = A.state.admin;
    if (!a.timeoutCfg) a.timeoutCfg = {};
    return Object.assign({}, A.adminTimeoutDefaults(), a.timeoutCfg);
  };

  /* ---------- Skill 展示元数据（版本 / 触发意图 / Tool / 最近调用） ---------- */
  A.skillMeta = function (s) {
    const preset = {
      '生成交接摘要': { ver: 'v1.2', intents: ['交接摘要', '事件汇总', '进展同步'], tools: ['event.read', 'message.search', 'summary.compose'], last: '2026-12-23 16:40:00' },
      '客户回访说明': { ver: 'v1.1', intents: ['客户回访', '对外口径', '进展说明'], tools: ['event.read', 'message.search', 'reply.draft'], last: '2026-12-22 11:05:00' },
      '复测缺口检查': { ver: 'v1.0', intents: ['复测验证', '缺口检查', '责任人定位'], tools: ['event.read', 'thread.list', 'checklist.build'], last: '2026-12-24 09:15:00' }
    };
    const m = preset[s.name] || {};
    return {
      ver: s.ver || m.ver || 'v1.0',
      intents: (s.intents && s.intents.length) ? s.intents : (m.intents || [s.name]),
      tools: (s.tools && s.tools.length) ? s.tools : (m.tools || ['event.read', 'message.search']),
      last: s.lastCall || m.last || ''
    };
  };
  A.adminSkillCounts = function () {
    const l = A.state.skillList;
    return {
      all: l.length,
      pub: l.filter(function (s) { return s.status === 'on'; }).length,
      off: l.filter(function (s) { return s.status !== 'on'; }).length,
      pend: l.filter(function (s) { return s.review !== '已通过'; }).length
    };
  };
  A.adminSkillsHTML = function () {
    const list = A.state.skillList;
    return '<div class="adm-body skm-body">' +
      (list.length ? '<div class="skmlist">' + list.map(function (s) {
        const m = A.skillMeta(s);
        const on = s.status === 'on';
        return '<article class="skmcard' + (on ? '' : ' off') + '">' +
          '<div class="skm-top"><div class="skm-tl">' +
          '<div class="skm-title"><b>' + esc(s.name) + '</b><span class="skm-ver">' + esc(m.ver) + '</span>' +
          '<span class="tag ' + (on ? 'ok' : 'muted') + '">' + (on ? '已发布' : '已停用') + '</span>' +
          (s.review !== '已通过' ? '<span class="tag warn">待审核</span>' : '') + '</div>' +
          '<div class="skm-intents"><span class="skm-intent-lab">触发意图</span>' + m.intents.map(function (x) { return '<span class="skm-intent">' + esc(x) + '</span>'; }).join('') + '</div>' +
          '</div>' +
          '<div class="skm-right">调用 ' + s.uses + ' 次 · 更新于 ' + esc(A.shortTime(s.at)) + ' · 创建人 ' + esc(A.name(s.owner)) + '</div></div>' +
          '<p class="skm-desc">' + esc(s.desc || '暂无说明') + '</p>' +
          '<div class="skm-tools"><span class="skm-intent-lab">Tool</span>' + m.tools.map(function (x) { return '<code class="skm-tool">' + esc(x) + '</code>'; }).join('') + '</div>' +
          '<div class="skm-acts">' + (s.review !== '已通过' ? '<button class="btn sm primary" data-act="skill-pass" data-s="' + s.id + '">审核通过</button>' : '') +
          '<button class="btn sm" data-act="skill-try" data-s="' + s.id + '">' + ic('play', 13) + ' 测试运行</button>' +
          '<button class="btn sm ghost" data-act="skill-edit" data-s="' + s.id + '">' + ic('edit', 13) + ' 编辑</button>' +
          '<button class="btn sm ghost" data-act="skill-toggle" data-s="' + s.id + '">' + (on ? '停用' : '启用') + '</button>' +
          '<button class="link" data-act="skill-recent" data-s="' + s.id + '">最近调用</button></div></article>';
      }).join('') + '</div>' : '<div class="adm-card empty"><h3>暂无 Skill</h3><p class="muted">点击右上角「新建 Skill」创建第一个 Skill。</p></div>') +
      '<p class="muted small skm-note">复用别人的 Skill 时，按调用者自己的权限读取消息，不会因为技能作者而多看到内容；停用后直接调用也会被拒绝且不计数。</p></div>';
  };
  A.actions['skill-recent'] = function (el) {
    const s = A.skillById(el.getAttribute('data-s'));
    if (!s) return;
    const m = A.skillMeta(s);
    const rows = [];
    if (s.uses > 0) {
      const times = [m.last || s.at, '2026-12-21 10:15:00', '2026-12-19 15:30:00'];
      const events = ['YS-1102', 'YS-1105', 'RW-1130'];
      const n = Math.min(s.uses, 3);
      for (let i = 0; i < n; i++) rows.push({ at: times[i] || s.at, by: s.owner, ev: events[i], ms: 820 + i * 140 });
    }
    A.modal({
      title: '最近调用 · ' + s.name,
      body: '<p class="muted small">累计调用 ' + s.uses + ' 次 · 最近调用：' + (m.last ? esc(A.shortTime(m.last)) : '暂无调用记录') + '。调用始终按调用者自己的权限读取消息。</p>' +
        (rows.length ? '<div class="tblwrap"><table class="tbl"><thead><tr><th>时间</th><th>调用人</th><th>事件</th><th>耗时</th><th>结果</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><td class="small nowrap">' + esc(A.shortTime(r.at)) + '</td><td>' + esc(A.name(r.by)) + '</td><td class="code">' + r.ev + '</td><td>' + r.ms + ' ms</td><td><span class="tag ok">成功</span></td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="muted">该 Skill 还没有被调用过。</p>')
    });
  };

  /* ---------- 数据导入 ---------- */
  A.adminImportTotal = function () {
    const R = RAW();
    return R.users.length + R.conversations.length + R.members.length + R.messages.length;
  };
  A.adminImportBatches = function () {
    const a = A.state.admin;
    if (!a.importBatches || !a.importBatches.length) {
      a.importBatches = [
        { id: 'IMP-20261225-01', file: '四表工作簿_20261225.xlsx', at: '2026-12-25 09:00:00', total: 10122, ok: 10122, skip: 0, fail: 0, ms: '1.8s', by: 'SA01', result: '成功' },
        { id: 'IMP-20261225-02', file: '四表工作簿_20261225.xlsx', at: '2026-12-25 09:20:00', total: 10122, ok: 0, skip: 10122, fail: 0, ms: '0.6s', by: 'SA01', result: '幂等跳过' }
      ];
    }
    return a.importBatches;
  };
  A.adminImportFile = function (name) {
    const batches = A.adminImportBatches();
    const total = A.adminImportTotal();
    const seq = String(batches.length + 1).padStart(2, '0');
    const id = 'IMP-' + A.today().replace(/-/g, '') + '-' + seq;
    batches.unshift({ id: id, file: String(name || '四表工作簿_20261225.xlsx').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60), at: A.nowStr(), total: total, ok: 0, skip: total, fail: 0, ms: '0.5s', by: A.state.uid, result: '幂等跳过' });
    if (batches.length > 20) batches.length = 20;
    A.audit('再次导入（幂等校验）', id + ' · 跳过 ' + total + ' · 失败 0');
    A.save();
    if (A.state.route === 'admin' && A.state.admin.tab === 'data') A.render();
    A.toast('幂等校验通过：' + total.toLocaleString() + ' 行全部跳过（0 新增，0 失败）');
  };
  A.adminDataHTML = function () {
    const R = RAW();
    const mentions = R.messages.filter(function (m) { return m[5]; }).length;
    const replies = R.messages.filter(function (m) { return m[6]; }).length;
    const total = A.adminImportTotal();
    const stats = [
      ['用户', R.users.length, 'users'], ['会话', R.conversations.length, 'msgs'], ['成员关系', R.members.length, 'contacts'],
      ['消息', R.messages.length, 'doc'], ['@ 消息', mentions, 'bell'], ['引用消息', replies, 'link']
    ];
    const batches = A.adminImportBatches();
    const resTone = function (r) { return r === '成功' ? 'ok' : (r === '幂等跳过' ? 'info' : 'warn'); };
    return '<div class="adm-body imp-body">' +
      '<button type="button" class="imp-drop" data-act="admin-upload" aria-label="上传 Excel 四表工作簿">' +
      '<span class="imp-drop-ic">' + ic('download', 20) + '</span>' +
      '<b>点击上传 Excel 四表工作簿（.xlsx）</b>' +
      '<small>拖拽文件到此处，或点击选择文件 · 需包含 user / conversation / conversation_member / message 四张表</small>' +
      '</button>' +
      '<input type="file" id="impFile" class="imp-file" accept=".xlsx,.xls" data-act="imp-file" tabindex="-1" aria-hidden="true">' +
      '<div class="astats">' + stats.map(function (s) {
        return '<div class="astat"><span class="astat-ic">' + ic(s[2], 18) + '</span><div><b>' + s[1].toLocaleString() + '</b><small>' + s[0] + '</small></div></div>';
      }).join('') + '</div>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('db', 16) + ' 演示数据维护</h3>' +
      '<p class="muted small">演示数据来自课件样例四表快照（共 ' + total.toLocaleString() + ' 行）；「再次导入」按业务唯一键做幂等校验，不会产生重复数据。</p></div>' +
      '<div class="adm-acts"><button class="btn sm ghost" data-act="admin-check">' + ic('checkc', 14) + ' 校验数据一致性</button>' +
      '<button class="btn sm" data-act="admin-reimport">' + ic('refresh', 14) + ' 再次导入（幂等校验）</button>' +
      '<button class="btn sm danger-ghost" data-act="admin-reset">' + ic('trash', 14) + ' 重置演示数据并重建索引</button></div></div>' +
      '<div class="checkres" id="checkRes"></div>' +
      '<p class="muted small imp-note">最近一次导入：' + esc(batches[0].id) + ' · ' + esc(batches[0].result) + ' · 幂等键为业务唯一编号（uid / cid / mid），重复行计入「跳过」。</p></section>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('layer', 16) + ' 导入批次记录</h3><p class="muted small">每次导入或幂等校验都会生成一条批次记录，保留最近 20 条。</p></div>' +
      '<span class="tag muted">共 ' + batches.length + ' 个批次</span></div>' +
      '<div class="tblwrap"><table class="tbl imp-tbl"><thead><tr><th>批次号</th><th>文件名</th><th>导入时间</th><th>总行数</th><th>成功</th><th>跳过</th><th>失败</th><th>耗时</th><th>操作人</th><th>结果</th></tr></thead><tbody>' +
      batches.map(function (b) {
        return '<tr><td class="code nowrap">' + esc(b.id) + '</td><td class="nowrap">' + esc(b.file) + '</td><td class="small nowrap">' + esc(String(b.at).slice(0, 16)) + '</td>' +
          '<td class="nowrap">' + (+b.total).toLocaleString() + '</td><td class="nowrap oknum">' + (+b.ok).toLocaleString() + '</td><td class="nowrap">' + (+b.skip).toLocaleString() + '</td>' +
          '<td class="nowrap' + (b.fail ? ' badnum' : '') + '">' + (+b.fail).toLocaleString() + '</td><td class="nowrap">' + esc(b.ms) + '</td>' +
          '<td class="nowrap">' + esc(A.name(b.by)) + '</td><td><span class="tag ' + resTone(b.result) + '">' + esc(b.result) + '</span></td></tr>';
      }).join('') + '</tbody></table></div></section>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('alert', 16) + ' 错误清单</h3><p class="muted small">最近一次导入的错误行与失败原因；0 条表示唯一键、引用目标与成员关系全部通过。</p></div>' +
      '<span class="tag ok">0 条错误</span></div>' +
      '<div class="imp-ok"><span class="imp-ok-ic">' + ic('checkc', 20) + '</span><div><b>最近一次导入无错误</b><small>校验项：消息 mid 唯一 · 引用目标存在 · 发言人是会话成员 · 用户与角色一一对应</small></div></div></section>' +
      '</div>';
  };
  A.actions['admin-upload'] = function () { const f = $('#impFile'); if (f) f.click(); };
  A.actions['admin-reimport'] = function () { A.adminImportFile('四表工作簿_20261225.xlsx'); };
  A.actions['admin-reset'] = function () {
    A.modal({
      title: '重置演示数据并重建索引',
      body: '<p>将把演示数据恢复到初始快照，并重建消息与检索索引。</p><p class="muted small">本地演示改动（本地消息、草稿、待办、工单与请求运行记录）会被清空；账号、当前身份与后台配置保留。</p>',
      foot: '<button class="btn ghost" data-act="modal-close">取消</button><button class="btn danger" data-act="admin-reset-go">确认重置</button>'
    });
  };
  A.actions['admin-reset-go'] = function () {
    const total = A.adminImportTotal();
    const batches = A.adminImportBatches();
    A.state.localMsgs = []; A.state.localConvs = {}; A.state.drafts = {}; A.state.todos = [];
    A.state.traces = []; A.state.orders = A.seedOrders(); A.state.threads = A.seedThreads();
    A.state.sim = { left: {}, recalled: {}, revoked: {}, failNext: false, offline: false, autoRead: false, sendMode: '' };
    const seq = String(batches.length + 1).padStart(2, '0');
    batches.unshift({ id: 'IMP-' + A.today().replace(/-/g, '') + '-' + seq, file: '重置演示数据并重建索引', at: A.nowStr(), total: total, ok: total, skip: 0, fail: 0, ms: '2.1s', by: A.state.uid, result: '成功' });
    if (batches.length > 20) batches.length = 20;
    A.audit('重置演示数据并重建索引', '恢复初始快照，清空本地演示改动，共 ' + total + ' 行');
    A.closeModal(); A.save(); A.render();
    A.toast('已重置演示数据并重建索引');
  };

  /* ---------- 用户与权限（保持原样） ---------- */
  A.adminUsersTableHTML = function () {
    const q = (A.state.admin.userQ || '').trim().toLowerCase();
    const all = Object.keys(A.users).map(function (u) { return A.users[u]; });
    const list = all.filter(function (u) { return !q || (u.name + u.uid + u.dept + u.position + u.role).toLowerCase().indexOf(q) >= 0; })
      .sort(function (a, b) { return a.uid === 'SA01' ? 1 : (b.uid === 'SA01' ? -1 : (a.uid < b.uid ? -1 : 1)); });
    return '<div class="tblwrap"><table class="tbl"><thead><tr><th>账号</th><th>姓名</th><th>部门</th><th>岗位</th><th>角色</th><th>直属主管</th><th>状态</th><th>操作</th></tr></thead><tbody>' +
      list.map(function (u) {
        const on = A.accountActive(u.uid); const rk = A.roleKey(u.uid);
        return '<tr><td class="code">' + u.uid + '</td><td><b>' + esc(u.name) + '</b></td><td>' + esc(u.dept) + '</td><td>' + esc(u.position) + '</td>' +
          '<td><span class="rtag rt-' + rk + '">' + esc(A.ROLE_LABEL[rk]) + '</span></td><td>' + (u.leader ? esc(A.name(u.leader)) : '—') + '</td>' +
          '<td><span class="tag ' + (on ? 'ok' : 'muted') + '">' + (on ? '启用' : '停用') + '</span></td>' +
          '<td>' + (u.uid === 'SA01' ? '<span class="muted small">独立账号</span>' : '<button class="btn sm' + (on ? ' ghost' : ' primary') + '" data-act="acct-toggle" data-uid="' + u.uid + '">' + (on ? '停用' : '启用') + '</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted small">停用后该账号不能登录、不能发送，已有记录仍按权限可查；系统管理员账号独立于样例用户表，不读取业务原文，也不能代发。共 ' + list.length + ' 个账号。</p>';
  };
  A.adminUsersHTML = function () {
    const all = Object.keys(A.users).map(function (u) { return A.users[u]; });
    const active = all.filter(function (u) { return A.accountActive(u.uid); }).length;
    const off = all.length - active;
    const byRole = {};
    all.forEach(function (u) { byRole[u.role] = (byRole[u.role] || 0) + 1; });
    const stats = [['账号总数', all.length, 'users'], ['启用账号', active, 'checkc'], ['停用账号', off, 'lock'], ['角色分布', Object.keys(byRole).map(function (k) { return k + ' ' + byRole[k]; }).join(' · '), 'layer']];
    return '<div class="astats four">' + stats.map(function (s) {
      return '<div class="astat"><span class="astat-ic">' + ic(s[2], 18) + '</span><div><b' + (String(s[1]).length > 6 ? ' class="sm"' : '') + '>' + esc(s[1]) + '</b><small>' + s[0] + '</small></div></div>';
    }).join('') + '</div>' +
      '<section class="card"><div class="tblbar"><span class="sfield">' + ic('search', 15) + '<input class="sel search" type="search" data-act="admin-user-q" placeholder="搜索账号、姓名、部门、角色" value="' + esc(A.state.admin.userQ || '') + '" aria-label="搜索用户"></span>' +
      '<span class="muted small">按账号编号排序</span></div><div id="adminUsersBody">' + A.adminUsersTableHTML() + '</div></section>';
  };

  /* ---------- 模型与 Prompt ---------- */
  A.adminModelHTML = function () {
    const c = A.adminModelCfg();
    const fld = function (id, env, label, value, opts) {
      opts = opts || {};
      return '<label class="fld2 ' + (opts.span || '') + '" for="' + id + '"><span class="fld2-lab"><code>' + env + '</code>' + label + '</span>' +
        '<input id="' + id + '" class="inp" type="' + (opts.type || 'text') + '"' + (opts.attrs || '') + ' value="' + esc(value) + '" aria-label="' + env + '">' +
        (opts.hint ? '<small class="fld2-hint">' + opts.hint + '</small>' : '') + '</label>';
    };
    return '<div class="adm-body model-body">' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('cpu', 16) + ' 大模型服务（OpenAI 兼容）</h3>' +
      '<p class="muted small">兼容 OpenAI Chat Completions 接口；配置保存在本机，用于「用 DeepSeek 核对」与在线回答。</p></div>' +
      '<span class="llm-conn" role="status"><i></i>连接正常 · 延迟 142ms</span></div>' +
      '<div class="frm-grid">' +
      fld('llmBaseUrl', 'LLM_BASE_URL', '接口地址', c.baseUrl, { span: 'w6', hint: '例如 https://api.deepseek.com/v1 或自建 OpenAI 兼容网关' }) +
      fld('llmModel', 'LLM_MODEL', '模型名称', c.model, { span: 'w3', hint: '用于在线核对与在线回答的模型标识' }) +
      '<div class="fld2 w3"><label class="fld2-lab" for="llmApiKey"><code>LLM_API_KEY</code>API Key（已掩码）</label>' +
      '<span class="key-row"><input id="llmApiKey" class="inp" type="password" autocomplete="off" spellcheck="false" value="' + esc(c.apiKey) + '" aria-label="LLM_API_KEY">' +
      '<button type="button" class="btn sm ghost key-eye" data-act="llm-key-toggle" aria-label="显示或隐藏 API Key" aria-pressed="false">显示</button></span>' +
      '<small class="fld2-hint">仅保存在本机配置，页面不回传服务端；点击「显示」可核对密钥。</small></div>' +
      fld('llmTemp', 'LLM_TEMPERATURE', '采样温度', c.temperature, { span: 'w2', type: 'number', attrs: ' min="0" max="2" step="0.1"', hint: '0 ~ 2，越低越稳定（默认 0.3）' }) +
      fld('llmMaxTokens', 'LLM_MAX_TOKENS', '最大输出 tokens', c.maxTokens, { span: 'w2', type: 'number', attrs: ' min="1" max="32768" step="1"', hint: '1 ~ 32768（默认 2048）' }) +
      fld('llmTimeout', 'LLM_TIMEOUT_SECONDS', '请求超时（秒）', c.timeout, { span: 'w2', type: 'number', attrs: ' min="1" max="600" step="1"', hint: '1 ~ 600（默认 55）' }) +
      '</div></section>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('layer', 16) + ' 检索参数</h3>' +
      '<p class="muted small">控制证据召回、混合检索权重与相关度门槛，修改后保存生效。</p></div></div>' +
      '<div class="frm-grid cols4">' +
      fld('retTopK', 'TOP_K', '证据召回数', c.topK, { type: 'number', attrs: ' min="1" max="50" step="1"', hint: '向量 + 全文混合召回的证据条数' }) +
      fld('retFinalK', 'FINAL_EVIDENCE_K', '最终返回证据数', c.finalK, { type: 'number', attrs: ' min="1" max="50" step="1"', hint: '校验后交给模型的证据条数，不超过 topK' }) +
      fld('retMinScore', 'MIN_SCORE', '相关度阈值', c.minScore, { type: 'number', attrs: ' min="0" max="1" step="0.01"', hint: '低于阈值的证据不返回（默认 0.35）' }) +
      '<label class="fld2" for="retRange"><span class="fld2-lab"><code>DEFAULT_TIME_RANGE</code>默认时间范围</span>' +
      '<select id="retRange" class="sel" aria-label="DEFAULT_TIME_RANGE">' + [['', '不限（全部时间）'], ['7', '近 7 天'], ['30', '近 30 天'], ['90', '近 90 天']].map(function (o) {
        return '<option value="' + o[0] + '"' + (String(c.defaultRange) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select><small class="fld2-hint">未手动指定时间时默认检索的时间窗口</small></label>' +
      fld('retVecW', 'VECTOR_WEIGHT', '混合检索 · 向量权重', c.vectorWeight, { type: 'number', attrs: ' min="0" max="1" step="0.05"', hint: '向量检索得分占比（默认 0.6）' }) +
      fld('retFullW', 'FULLTEXT_WEIGHT', '混合检索 · 全文权重', c.fullWeight, { type: 'number', attrs: ' min="0" max="1" step="0.05"', hint: '全文检索得分占比；两格合计需为 1.0（默认 0.4）' }) +
      fld('retTopicGap', 'TOPIC_GAP_MINUTES', '话题时间间隔阈值（分钟）', c.topicGap, { type: 'number', attrs: ' min="0" max="1440" step="1"', hint: '相邻消息超过该间隔视为新话题（默认 30）' }) +
      '</div></section>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('doc', 16) + ' 系统 Prompt</h3>' +
      '<p class="muted small">统一约束本地规则与在线核对：只引用当前身份有权查看的消息；标注时点与范围；缺什么就说什么。</p></div></div>' +
      '<textarea id="adminPrompt" class="cfgtext" rows="7" aria-label="系统 Prompt">' + esc(A.state.admin.prompt || DEFAULT_PROMPT) + '</textarea></section>' +
      '<div class="adm-foot"><button class="btn primary" data-act="admin-prompt-save">' + ic('check', 15) + ' 保存配置</button>' +
      '<button class="btn ghost" data-act="admin-model-restore">恢复上次保存</button>' +
      '<span class="muted small">保存后即时生效；LLM_API_KEY 仅保存在本机，页面不回传服务端。</span></div>' +
      '</div>';
  };
  A.adminModelRestore = function () {
    const saved = A.state.admin.modelSaved;
    if (saved) {
      const copy = Object.assign({}, saved);
      const p = copy.prompt; delete copy.prompt;
      A.state.admin.modelCfg = copy;
      A.state.admin.prompt = p || '';
    } else {
      A.state.admin.modelCfg = {};
      A.state.admin.prompt = '';
    }
    A.save(); A.render();
    A.toast(saved ? '已恢复上次保存的配置' : '尚无保存记录，已恢复默认配置');
  };
  A.actions['admin-model-restore'] = A.adminModelRestore;
  A.actions['llm-key-toggle'] = function (el) {
    const i = $('#llmApiKey'); if (!i) return;
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    el.innerText = show ? '隐藏' : '显示';
    el.setAttribute('aria-pressed', show ? 'true' : 'false');
  };
  A.actions['admin-prompt-save'] = function () {
    const num = function (id) { const el = $('#' + id); const v = el ? parseFloat(el.value) : NaN; return v; };
    const str = function (id) { const el = $('#' + id); return el ? String(el.value).trim() : ''; };
    const baseUrl = str('llmBaseUrl'), model = str('llmModel'), apiKey = str('llmApiKey');
    if (!/^https?:\/\//i.test(baseUrl)) { A.toast('LLM_BASE_URL 需要以 http:// 或 https:// 开头'); return; }
    if (!model) { A.toast('LLM_MODEL 不能为空'); return; }
    if (!apiKey) { A.toast('LLM_API_KEY 不能为空'); return; }
    const temperature = num('llmTemp'), maxTokens = num('llmMaxTokens'), timeout = num('llmTimeout');
    if (!(temperature >= 0 && temperature <= 2)) { A.toast('LLM_TEMPERATURE 需在 0 ~ 2 之间'); return; }
    if (!(maxTokens >= 1 && maxTokens <= 32768 && Math.round(maxTokens) === maxTokens)) { A.toast('LLM_MAX_TOKENS 需为 1 ~ 32768 的整数'); return; }
    if (!(timeout >= 1 && timeout <= 600)) { A.toast('LLM_TIMEOUT_SECONDS 需在 1 ~ 600 之间'); return; }
    const topK = num('retTopK'), finalK = num('retFinalK'), vec = num('retVecW'), full = num('retFullW'), minScore = num('retMinScore'), gap = num('retTopicGap');
    const range = str('retRange');
    if (!(topK >= 1 && topK <= 50 && Math.round(topK) === topK)) { A.toast('topK 需为 1 ~ 50 的整数'); return; }
    if (!(finalK >= 1 && finalK <= topK && Math.round(finalK) === finalK)) { A.toast('最终返回证据数需为 1 ~ topK 的整数'); return; }
    if (!(vec >= 0 && vec <= 1) || !(full >= 0 && full <= 1) || Math.abs(vec + full - 1) > 0.011) { A.toast('混合检索权重需在 0 ~ 1 之间，且向量权重 + 全文权重 = 1.0'); return; }
    if (!(minScore >= 0 && minScore <= 1)) { A.toast('相关度阈值需在 0 ~ 1 之间'); return; }
    if (!(gap >= 0 && gap <= 1440)) { A.toast('话题时间间隔阈值需为 0 ~ 1440 分钟'); return; }
    const promptEl = $('#adminPrompt');
    const prompt = promptEl ? promptEl.value.trim() : '';
    if (!prompt) { A.toast('系统 Prompt 不能为空'); return; }
    const cfg = {
      baseUrl: baseUrl, model: model, apiKey: apiKey, temperature: temperature, maxTokens: maxTokens, timeout: timeout,
      topK: topK, finalK: finalK, vectorWeight: vec, fullWeight: full, minScore: minScore, defaultRange: range, topicGap: gap
    };
    A.state.admin.modelCfg = cfg;
    A.state.admin.modelSaved = Object.assign({}, cfg, { prompt: prompt });
    A.state.admin.prompt = prompt;
    A.audit('保存模型与 Prompt 配置', model + ' · topK ' + topK + ' · 最终证据 ' + finalK + ' · 温度 ' + temperature);
    A.save(); A.render();
    A.toast('模型与 Prompt 配置已保存');
  };
  A.actions['admin-model-save'] = A.actions['admin-prompt-save'];

  /* ---------- 超时与提醒 ---------- */
  A.adminScanRows = function (cfg) {
    const c = cfg || A.adminTimeoutCfg();
    const now = Date.parse(A.nowStr().replace(' ', 'T')) || 0;
    return A.state.threads.filter(function (t) { return t.status !== 'resolved' && t.status !== 'confirmed'; }).map(function (t) {
      const at = Date.parse(String(t.askedAt || '').replace(' ', 'T')) || now;
      const mins = Math.max(0, (now - at) / 60000);
      return { t: t, mins: mins, over: mins > c.timeoutMinutes };
    }).sort(function (a, b) { return (b.over ? 1 : 0) - (a.over ? 1 : 0) || b.mins - a.mins; });
  };
  A.adminTimeoutWait = function (mins) { return mins >= 120 ? Math.round(mins / 60) + ' 小时' : Math.max(1, Math.round(mins)) + ' 分钟'; };
  A.adminTimeoutNoteHTML = function () {
    const cfg = A.adminTimeoutCfg();
    const rows = A.adminScanRows(cfg);
    const over = rows.filter(function (r) { return r.over; }).length;
    return ic('clock', 15) + '<span>当前问题单 <b>' + A.state.threads.length + '</b> 条，未结 <b>' + rows.length + '</b> 条，其中 <b class="warn">' + over + '</b> 条按当前阈值已超时；上次扫描：' + (cfg.lastScan ? esc(A.shortTime(cfg.lastScan)) : '尚未执行') + '。</span>';
  };
  A.adminScanHTML = function () {
    const c = A.adminTimeoutCfg();
    const rows = A.adminScanRows(c);
    const over = rows.filter(function (r) { return r.over; }).length;
    if (!rows.length) return '<p class="muted small">当前没有未结问题，本次超时扫描 0 条超时。</p>';
    return '<p class="muted small to-scan-sum">未结问题 ' + rows.length + ' 条，其中 <b class="warn">' + over + ' 条已超时</b>（阈值 ' + c.timeoutMinutes + ' 分钟；扫描周期 ' + esc(c.cron) + '）。' + (c.autoPending ? '自动转待核已开启；' : '自动转待核未开启；') + '提醒仅通知责任人，不自动代发消息。</p>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>问题</th><th>状态</th><th>责任人</th><th>已等待</th><th>结果</th></tr></thead><tbody>' +
      rows.slice(0, 6).map(function (r) {
        return '<tr><td><b>' + esc(r.t.title) + '</b> <span class="code">' + r.t.id + '</span></td><td><span class="tag ' + A.STATUS_TONE[r.t.status] + '">' + esc(A.STATUS_LABEL[r.t.status]) + '</span></td>' +
          '<td>' + (r.t.assignee ? esc(A.name(r.t.assignee)) : '—') + '</td><td class="nowrap">' + A.adminTimeoutWait(r.mins) + '</td>' +
          '<td>' + (r.over ? '<span class="tag danger">已超时</span>' : '<span class="tag ok">正常</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  };
  A.adminTimeoutHTML = function () {
    const c = A.adminTimeoutCfg();
    const sw = function (k, label, hint) {
      return '<div class="to-switch"><div class="to-switch-info"><b>' + label + '</b><small>' + hint + '</small></div>' +
        '<input type="checkbox" class="tgl" id="to-' + k + '" data-act="to-switch" data-k="' + k + '" aria-label="' + label + '"' + (c[k] ? ' checked' : '') + '></div>';
    };
    const rem = function (k, icon, label, when, hint) {
      return '<div class="to-remind"><span class="to-remind-ic">' + ic(icon, 16) + '</span><div class="to-remind-main"><b>' + label + '</b><small>' + when + ' · ' + hint + '</small></div>' +
        '<label class="to-remind-sw"><span>站内通知</span><input type="checkbox" class="tgl" id="to-' + k + '" data-act="to-remind" data-k="' + k + '" aria-label="' + label + '站内通知"' + (c[k] ? ' checked' : '') + '></label></div>';
    };
    return '<div class="adm-body to-body">' +
      '<div class="agrid2 to-grid">' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('clock', 16) + ' 超时与扫描</h3>' +
      '<p class="muted small">超过阈值的未结问题单进入超时清单，按提醒周期扫描并通知责任人。</p></div></div>' +
      '<div class="frm-grid">' +
      '<label class="fld2 w3" for="toTimeout"><span class="fld2-lab"><code>QUESTION_TIMEOUT_MINUTES</code>问题单超时阈值（分钟）</span>' +
      '<input id="toTimeout" class="inp" type="number" min="1" max="10080" step="1" value="' + c.timeoutMinutes + '" aria-label="QUESTION_TIMEOUT_MINUTES"></label>' +
      '<label class="fld2 w3" for="toCron"><span class="fld2-lab"><code>REMINDER_CRON</code>提醒扫描周期</span>' +
      '<input id="toCron" class="inp" type="text" value="' + esc(c.cron) + '" aria-label="REMINDER_CRON" spellcheck="false"></label>' +
      '</div>' +
      '<p class="fld2-hint to-cron-hint">REMINDER_CRON 为 5 段 cron 表达式，例如 <code>*/10 * * * *</code> 表示每 10 分钟扫描一次。</p>' +
      '<div class="to-note" id="toNote">' + A.adminTimeoutNoteHTML() + '</div>' +
      '<div class="to-scan-row"><button class="btn primary" data-act="admin-scan">' + ic('refresh', 15) + ' 立即执行一次超时扫描</button><span class="muted small">仅预览提醒结果，不自动代发消息</span></div>' +
      '<div id="scanRes" class="to-scanres">' + A.adminScanHTML() + '</div></section>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('alert', 16) + ' 自动转待核 / 转人工规则</h3>' +
      '<p class="muted small">超时或重开后自动流转问题单状态；自动流转前只发送站内提醒，不代发群消息。</p></div></div>' +
      sw('autoPending', '超时自动转待核', '问题单超过超时阈值后，自动从「待回复 / 待办理」流转为「待核」') +
      sw('autoManual', '待核超时自动转人工', '进入待核后仍未处理，超过待核时限自动转交人工跟进') +
      sw('autoReopen', '重开 / 部分恢复自动转人工', '问题被重开或仅部分恢复时，自动转人工复核') +
      sw('autoNotify', '自动流转前提醒责任人', '自动流转前仅发送站内提醒，不代发群消息') +
      '<label class="fld2 to-rules" for="toRules"><span class="fld2-lab"><code>AUTO_TRANSFER_RULES</code>自动转人工关键词</span>' +
      '<input id="toRules" class="inp" type="text" value="' + esc(c.rules) + '" aria-label="AUTO_TRANSFER_RULES" spellcheck="false">' +
      '<small class="fld2-hint">命中关键词的问题单优先进入自动转人工规则；多个关键词用逗号分隔（如：超时, 待核, 转人工）。</small></label></section>' +
      '</div>' +
      '<section class="adm-card"><div class="adm-head"><div><h3>' + ic('bell', 16) + ' 定时提醒任务</h3>' +
      '<p class="muted small">通过站内通知提醒责任人处理未结问题；关闭开关后该任务不再提醒。</p></div><span class="tag muted">3 个任务</span></div>' +
      rem('remindDaily', 'flag', '每日待办提醒', '每天 09:00', '汇总未结问题并提醒责任人处理') +
      rem('remindOverdue', 'clock', '超时预警提醒', '每 30 分钟', '对接近或超过超时阈值的问题单提醒责任人') +
      rem('remindWeekly', 'doc', '每周回顾提醒', '每周五 17:30', '汇总本周新增与已解决情况，提醒业务负责人') +
      '<p class="muted small to-remind-note">提醒仅通过站内通知发送给责任人，不会以任何人的名义在群内发送消息。</p></section>' +
      '<div class="adm-foot"><button class="btn primary" data-act="admin-timeout-save">' + ic('check', 15) + ' 保存配置</button>' +
      '<span class="muted small">保存后立即按新的超时阈值、自动流转规则与提醒任务生效。</span></div>' +
      '</div>';
  };
  A.actions['admin-timeout-save'] = function () {
    const tEl = $('#toTimeout'), cEl = $('#toCron'), rEl = $('#toRules');
    const minutes = tEl ? parseFloat(tEl.value) : NaN;
    const cron = cEl ? String(cEl.value).trim() : '';
    const rules = rEl ? String(rEl.value).trim() : '';
    if (!(minutes >= 1 && minutes <= 10080 && Math.round(minutes) === minutes)) { A.toast('QUESTION_TIMEOUT_MINUTES 需为 1 ~ 10080 的整数（分钟）'); return; }
    if (cron.split(/\s+/).length !== 5) { A.toast('REMINDER_CRON 需为 5 段 cron 表达式，例如 */10 * * * *'); return; }
    if (!rules) { A.toast('AUTO_TRANSFER_RULES 关键词不能为空'); return; }
    const cfg = A.adminTimeoutCfg();
    cfg.timeoutMinutes = minutes; cfg.cron = cron; cfg.rules = rules;
    ['autoPending', 'autoManual', 'autoReopen', 'autoNotify'].forEach(function (k) {
      const el = $('#to-' + k); if (el) cfg[k] = !!el.checked;
    });
    ['remindDaily', 'remindOverdue', 'remindWeekly'].forEach(function (k) {
      const el = $('#to-' + k); if (el) cfg[k] = !!el.checked;
    });
    A.state.admin.timeoutCfg = cfg;
    A.audit('保存超时与提醒配置', '阈值 ' + minutes + ' 分钟 · cron ' + cron + ' · 自动转待核 ' + (cfg.autoPending ? '开' : '关') + ' · 自动转人工 ' + (cfg.autoManual ? '开' : '关'));
    A.save(); A.render();
    A.toast('超时与提醒配置已保存');
  };
  A.actions['admin-scan'] = function () {
    const cfg = A.adminTimeoutCfg();
    const rows = A.adminScanRows(cfg);
    const over = rows.filter(function (r) { return r.over; }).length;
    A.state.admin.timeoutCfg = Object.assign({}, cfg, { lastScan: A.nowStr() });
    A.audit('手动触发超时扫描', '阈值 ' + cfg.timeoutMinutes + ' 分钟 · 未结 ' + rows.length + ' 条 · 超时 ' + over + ' 条（仅预览提醒，不代发消息）');
    A.save();
    const box = $('#scanRes'); if (box) box.innerHTML = A.adminScanHTML();
    const note = $('#toNote'); if (note) note.innerHTML = A.adminTimeoutNoteHTML();
    A.toast('已按 ' + cfg.timeoutMinutes + ' 分钟阈值完成超时扫描：' + over + ' 条超时（仅预览提醒）');
  };

  /* ---------- 审计日志 / 运行监控（保持原样） ---------- */
  A.adminAuditTableHTML = function () {
    const q = (A.state.admin.logQuery || '').trim();
    const logs = A.state.audit.filter(function (l) { return !q || (l.act + l.detail + (l.req || '')).indexOf(q) >= 0; });
    return '<div class="tblwrap"><table class="tbl"><thead><tr><th>时间</th><th>操作人</th><th>动作</th><th>说明</th><th>请求号</th></tr></thead><tbody>' +
      (logs.length ? logs.slice(0, 60).map(function (l) {
        return '<tr><td class="small nowrap">' + esc(A.shortTime(l.at)) + '</td><td>' + esc(A.name(l.uid)) + '</td><td><span class="tag muted">' + esc(l.act) + '</span></td><td class="small">' + esc(l.detail) + '</td><td class="code">' + esc(l.req || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">没有匹配的审计记录</td></tr>') + '</tbody></table></div>' +
      '<p class="muted small">共 ' + logs.length + ' 条（最多显示最近 60 条）；审计日志只追加、不删除，保留不少于 180 天。</p>';
  };
  A.adminAuditHTML = function () {
    const q = A.state.admin.logQuery || '';
    return '<section class="card"><div class="tblbar"><span class="sfield grow">' + ic('search', 15) +
      '<input class="sel search" type="search" data-act="log-q" placeholder="按动作、说明或请求号筛选审计日志" value="' + esc(q) + '" aria-label="筛选审计日志"></span>' +
      '<span class="muted small">操作留痕 · 可追溯</span></div><div id="auditBody">' + A.adminAuditTableHTML() + '</div></section>';
  };
  A.adminMonitorHTML = function () {
    const trs = A.state.traces || [];
    const failed = trs.filter(function (t) { return t.failed; }).length;
    const avg = trs.length ? Math.round(trs.reduce(function (a, t) { return a + (t.ms || 0); }, 0) / trs.length) : 0;
    const toolN = trs.reduce(function (a, t) { return a + (t.tools || []).length; }, 0);
    const stats = [['请求总数', trs.length, 'msgs'], ['失败请求', failed, 'alert'], ['平均耗时', avg + ' ms', 'clock'], ['工具调用', toolN, 'cpu'], ['注入状态', A.state.sim.failNext ? '已注入' : '正常', 'shield']];
    return '<div class="astats five">' + stats.map(function (s) {
      return '<div class="astat"><span class="astat-ic">' + ic(s[2], 18) + '</span><div><b' + (String(s[1]).length > 4 ? ' class="sm"' : '') + '>' + esc(s[1]) + '</b><small>' + s[0] + '</small></div></div>';
    }).join('') + '</div>' +
      '<section class="card"><div class="tblbar"><div><b>请求运行记录</b><span class="muted small"> 系统管理员只看授权运行信息：请求号 / 时间 / 提问人 / 工具 / 步骤 / 耗时 / 结果 / 失败步骤；不显示问题原文、群消息正文、密钥与提示词原文。</span></div>' +
      '<span class="monitor-acts"><button class="btn sm" data-act="inject-fail">注入一次工具失败</button>' + (A.state.sim.failNext ? '<button class="btn sm ghost" data-act="inject-clear">清除注入</button>' : '') + '</span></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>请求号</th><th>时间</th><th>提问人</th><th>问题（脱敏摘要）</th><th>工具</th><th>步骤</th><th>耗时</th><th>结果</th><th></th></tr></thead><tbody>' +
      (trs.length ? trs.map(function (t) {
        const fs = (t.steps || []).filter(function (x) { return x.status === 'fail'; })[0] || {};
        return '<tr><td class="code nowrap">' + esc(t.id) + '</td><td class="small nowrap">' + esc(A.shortTime(t.at)) + '</td><td class="nowrap">' + esc(A.name(t.uid)) + '</td>' +
          '<td class="small brief">' + esc(A.briefOf(t)) + '</td><td class="small code">' + esc((t.tools || []).slice(0, 3).join(' ')) + ((t.tools || []).length > 3 ? ' …' : '') + '</td>' +
          '<td>' + (t.steps || []).length + '</td><td class="nowrap">' + (t.ms || 0) + ' ms</td>' +
          '<td><span class="tag ' + (t.failed ? 'danger' : 'ok') + '">' + (t.failed ? '失败' : '完成') + '</span>' + (t.failed ? '<div class="small muted">失败步骤：' + esc(fs.name || '') + '</div>' : '') + '</td>' +
          '<td><button class="link" data-act="show-trace" data-req="' + t.id + '">查看</button></td></tr>';
      }).join('') : '<tr><td colspan="9" class="muted">还没有请求记录。可在工作台或云网办公发起一次提问后查看。</td></tr>') + '</tbody></table></div></section>';
  };

  /* ---------- 后台外壳（v12：去掉顶部「系统管理」标题 + 全局搜索条） ---------- */
  A.viewAdmin = function () {
    const tab = A.state.admin.tab || 'data';
    const tabs = [
      ['data', '数据导入', 'db'], ['users', '用户与权限', 'users'], ['skill', 'Skill 管理', 'puzzle'], ['model', '模型与提示词', 'cpu'],
      ['timeout', '超时与提醒', 'clock'], ['audit', '审计日志', 'doc'], ['monitor', '运行监控', 'dash']
    ];
    const pendingSkills = A.state.skillList.filter(function (s) { return s.review !== '已通过'; }).length;
    let body = '', title = '', desc = '', actions = '', meta = '';
    if (tab === 'data') { title = '数据导入'; desc = '上传 Excel 四表工作簿，自动完成幂等校验、批次留痕与错误清单'; body = A.adminDataHTML(); }
    else if (tab === 'users') { title = '用户与权限'; desc = '账号状态、角色与直属关系管理'; body = A.adminUsersHTML(); }
    else if (tab === 'skill') {
      const sc = A.adminSkillCounts();
      title = 'Skill 管理'; desc = '统一维护 Skill 的模板、触发意图、Tool、分享范围与启停；普通用户在「云网办公」中新建个人 Skill 并在授权范围内调用';
      meta = '共 <b>' + sc.all + '</b> 个 Skill · 已发布 <b>' + sc.pub + '</b> · 已停用 <b>' + sc.off + '</b>';
      actions = '<button class="btn primary" data-act="skill-new">' + ic('plus', 15) + ' 新建 Skill</button>';
      body = A.adminSkillsHTML();
    }
    else if (tab === 'model') { title = '模型与 Prompt'; desc = '大模型服务（OpenAI 兼容）、检索参数与系统 Prompt 配置'; body = A.adminModelHTML(); }
    else if (tab === 'timeout') { title = '超时与提醒'; desc = '问题单超时阈值、自动转待核 / 转人工规则与定时提醒任务'; body = A.adminTimeoutHTML(); }
    else if (tab === 'audit') { title = '审计日志'; desc = '关键操作留痕与检索'; body = A.adminAuditHTML(); }
    else { title = '运行监控'; desc = 'AI 请求执行轨迹、失败注入与运行指标'; body = A.adminMonitorHTML(); }
    return '<div class="page adminpage">' +
      '<div class="adminwrap">' +
      '<aside class="adminnav card">' + tabs.map(function (t) {
        return '<button class="anav' + (t[0] === tab ? ' on' : '') + '" data-act="admin-tab" data-v="' + t[0] + '">' + ic(t[2], 17) + '<span>' + t[1] + '</span>' +
          (t[0] === 'skill' && pendingSkills ? '<span class="rbadge inline">' + pendingSkills + '</span>' : '') + '</button>';
      }).join('') +
      '<div class="adminnav-note muted small">' + ic('shield', 13) + ' 系统管理员仅查看脱敏运行信息与平台配置，不读取业务消息正文，也不能代发消息。</div></aside>' +
      '<section class="adminmain">' +
      '<div class="adminhead"><div><h2>' + esc(title) + '</h2><p class="muted small">' + esc(desc) + '</p>' + (meta ? '<p class="adminhead-meta">' + meta + '</p>' : '') + '</div><div class="adminhead-acts">' + actions + '</div></div>' +
      body +
      '</section></div></div>';
  };
  A.actions['admin-tab'] = function (el) { A.state.admin.tab = el.getAttribute('data-v'); A.save(); A.render(); };
  A.actions['acct-toggle'] = function (el) {
    const u = el.getAttribute('data-uid');
    if (u === 'SA01') { A.toast('系统管理员独立账号不能停用'); return; }
    const on = A.accountActive(u);
    A.state.accounts[u] = on ? 0 : 1;
    A.audit(on ? '停用账号' : '启用账号', A.name(u));
    A.save(); A.render();
    A.toast(on ? '已停用 ' + A.name(u) + '：不能登录与发送' : '已启用 ' + A.name(u));
  };
  A.actions['admin-check'] = function () {
    const R = RAW();
    const mids = {}; let dup = 0, badReply = 0, badMember = 0;
    R.messages.forEach(function (m) { if (mids[m[0]]) dup++; mids[m[0]] = 1; });
    R.messages.forEach(function (m) { if (m[6] && !mids[m[6]]) badReply++; });
    const mem = {}; R.members.forEach(function (m) { mem[m[0] + '|' + m[1]] = 1; });
    R.messages.forEach(function (m) { if (!mem[m[1] + '|' + m[2]]) badMember++; });
    const res = $('#checkRes');
    if (res) res.innerHTML = '<ul class="checklist">' +
      '<li><span class="tag ' + (dup ? 'danger' : 'ok') + '">' + (dup ? '重复 ' + dup + ' 条' : '通过') + '</span> 消息 mid 唯一</li>' +
      '<li><span class="tag ' + (badReply ? 'danger' : 'ok') + '">' + (badReply ? '缺失 ' + badReply + ' 条' : '通过') + '</span> 引用目标存在</li>' +
      '<li><span class="tag ' + (badMember ? 'danger' : 'ok') + '">' + (badMember ? '异常 ' + badMember + ' 条' : '通过') + '</span> 发言人是会话成员</li>' +
      '<li><span class="tag info">统计</span> 会话数 ' + R.conversations.length + '，成员关系 ' + R.members.length + '，消息 ' + R.messages.length.toLocaleString() + ' 条</li></ul>';
    A.audit('校验数据一致性', '重复 ' + dup + ' · 引用缺失 ' + badReply + ' · 成员异常 ' + badMember);
    A.toast(dup || badReply || badMember ? '校验完成：发现异常，请查看结果' : '校验完成：数据一致性检查全部通过');
  };
  A.actions['inject-fail'] = function () { A.state.sim.failNext = true; A.save(); A.render(); A.toast('已注入：下一次提问的工具调用会超时'); };
  A.actions['inject-clear'] = function () { A.state.sim.failNext = false; A.save(); A.render(); A.toast('已清除失败注入'); };
  A.actions['show-trace'] = function (el) {
    const t = A.state.traces.filter(function (x) { return x.id === el.getAttribute('data-req'); })[0];
    if (t) A.modal({ title: '请求 ' + t.id, wide: true, body: A.traceHTML(t, true) });
  };

  document.addEventListener('change', function (e) {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const a = el.getAttribute('data-act');
    if (a === 'dash-src') { A.state.dash.src = el.value; A.state.dash.from = ''; A.state.dash.to = ''; A.save(); A.render(); }
    if (a === 'skill-actor') { A.runSkillTest(el.getAttribute('data-s'), el.value); }
    if (a === 'dash-range') { A.state.dash.range = +el.value; A.state.dash.from = ''; A.state.dash.to = ''; A.state.dash.drill = null; A.save(); A.render(); }
    if (a === 'dash-scope') { A.state.dash.scope = el.value; A.state.dash.person = ''; A.state.dash.drill = null; A.save(); A.render(); }
    if (a === 'dash-person') { A.state.dash.person = el.value; A.state.dash.scope = el.value ? 'person' : 'team'; A.state.dash.drill = null; A.save(); A.render(); }
    if (a === 'imp-file') {
      const f = el.files && el.files[0];
      if (f) A.adminImportFile(f.name);
      el.value = '';
    }
  });
  document.addEventListener('input', function (e) {
    const el = e.target;
    if (!el || !el.getAttribute) return;
    const a = el.getAttribute('data-act');
    if (a === 'admin-user-q') {
      A.state.admin.userQ = el.value;
      A.save();
      const box = $('#adminUsersBody');
      if (box) box.innerHTML = A.adminUsersTableHTML();
    }
    if (a === 'log-q') {
      A.state.admin.logQuery = el.value;
      A.save();
      const box = $('#auditBody');
      if (box) box.innerHTML = A.adminAuditTableHTML();
    }
  });
  /* 数据导入：拖拽上传（与点击选择文件共用同一导入入口） */
  document.addEventListener('dragover', function (e) {
    const z = e.target && e.target.closest ? e.target.closest('.imp-drop') : null;
    if (!z) return;
    e.preventDefault();
    z.classList.add('drag');
  });
  document.addEventListener('dragleave', function (e) {
    const z = e.target && e.target.closest ? e.target.closest('.imp-drop') : null;
    if (z) z.classList.remove('drag');
  });
  document.addEventListener('drop', function (e) {
    const z = e.target && e.target.closest ? e.target.closest('.imp-drop') : null;
    if (!z) return;
    e.preventDefault();
    z.classList.remove('drag');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    A.adminImportFile(f ? f.name : '四表工作簿_20261225.xlsx');
  });
})();
