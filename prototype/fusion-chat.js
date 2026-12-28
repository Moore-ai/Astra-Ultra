/* Astra 融合版 · 工作台内原位会话弹窗
 * 阅读模式定位原话；回复模式在原窗切换渠道（原群 / @某人 / 私聊 / 另群会商 / 会商回原群）。
 * 草稿按 登录人|会话|事件|问题 隔离；发送前重验权限；失败保留草稿可重试；重复提交不重复发。
 */
(function () {
  'use strict';
  const A = window.A;
  const esc = A.esc;
  const $ = (s, r) => (r || document).querySelector(s);

  A.chatState = null;

  A.openChat = function (o) {
    const uid = A.state.uid;
    const t = o.threadId ? A.thread(o.threadId) : null;
    let cid = o.cid || (t ? t.cid : '') || 'C004';
    let mid = o.mid || (t ? t.anchorMid : '') || '';
    if (!A.canReadCid(cid, uid)) {
      A.toast('当前身份无权查看该会话：' + A.convTitle(cid));
      A.audit('拒绝访问会话', cid + ' 无权读取');
      return;
    }
    // 指定要定位的那条消息必须也在当前授权范围内（跨部门授权只覆盖批准的时间窗）
    if (mid && A.msg(mid) && A.msgVisibleTo && !A.msgVisibleTo(uid, mid)) {
      A.toast('该条消息不在当前授权范围内：' + mid);
      A.audit('拒绝访问消息', mid + ' 不在当前授权范围（' + cid + '）');
      return;
    }
    // 主管经下属读到的私聊：成功打开也留痕（只读、不可代发）
    if (A.managerOnly(cid, uid)) A.audit('查看下属私信（只读）', A.convTitle(cid) + ' · ' + cid);
    else if (!A.memberRec(cid, uid) && A.accessGrants(uid, cid).length) A.audit('查看跨部门授权私信（只读）', A.convTitle(cid) + ' · ' + cid);
    A.ui.focusBack = document.activeElement;
    A.ui.focusBackSel = A.focusSelOf(document.activeElement);
    const src = t ? ((t.sources && t.sources[0]) || { cid: t.cid, anchorMid: t.anchorMid }) : { cid: cid, anchorMid: mid };
    const ch = {
      open: true, threadId: t ? t.id : '', cid: cid, anchorMid: mid, mode: o.mode === 'reply' ? 'reply' : 'read',
      channel: 'group', targetCid: src.cid || cid, targetUid: '', atUid: '', consultCid: '',
      range: 12, quote: true, pending: null, error: '', ai: null, lastSent: '', focusText: false, formal: true
    };
    if (t) {
      const ex = A.state.localConvs['CNS-' + t.id];
      if (ex) ch.consultCid = ex.cid;
      // 明确责任人且仍在发往会话里 → 预填 @，可删改；未指派不点名，也不给所有人派任务
      if (t.assignee && t.assignee !== uid && A.isMemberAt(ch.targetCid, t.assignee) && A.accountActive(t.assignee)) ch.atUid = t.assignee;
    }
    A.state.chat = ch;
    A.renderChat();
    const box = $('#chatMsgs');
    const an = box ? box.querySelector('.cmsg.anchor') : null;
    if (box && an) box.scrollTop = Math.max(0, an.offsetTop - box.clientHeight / 2);
    try { window.history.pushState({ chat: 1 }, ''); } catch (e) { /* ignore */ }
  };

  A.closeChat = function (fromBack) {
    if (!A.state.chat) return;
    A.state.chat = null;
    const root = $('#modalRoot');
    root.classList.remove('open');
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    const fb = A.ui.focusBack;
    const sel = A.ui.focusBackSel || '';
    A.ui.focusBack = null;
    A.ui.focusBackSel = '';
    A.render();
    if (fb && fb.focus && document.contains(fb)) { try { fb.focus(); } catch (e) { /* ignore */ } }
    else if (sel) { const n = document.querySelector(sel); if (n) { try { n.focus(); } catch (e) { /* ignore */ } } }
    if (!fromBack && window.history.state && window.history.state.chat) { try { window.history.back(); } catch (e) { /* ignore */ } }
  };
  /* 关闭后回到触发按钮：主区会重绘，用选择器找回同一个按钮 */
  A.focusSelOf = function (el) {
    if (!el || !el.getAttribute) return '';
    const act = el.getAttribute('data-act');
    if (!act) return '';
    let s = '[data-act="' + act + '"]';
    ['data-mid', 'data-t', 'data-ev', 'data-cid', 'data-origin'].forEach(function (k) {
      const v = el.getAttribute(k);
      if (v) s += '[' + k + '="' + v + '"]';
    });
    return s;
  };
  window.addEventListener('popstate', function () { if (A.state.chat) A.closeChat(true); });

  /* ---------------- 渠道 ---------------- */
  A.channelsOf = function (ch) {
    const t = A.thread(ch.threadId);
    const uid = A.state.uid;
    const out = [];
    const srcCid = t ? (((t.sources || [])[0] || {}).cid || t.cid) : ch.cid;
    const isDM = !t && A.conv(ch.cid).type === 2;
    out.push({ k: 'group', label: isDM ? '私聊回复' : '原群回复', cid: srcCid, reason: isDM ? '只有你们两人可见' : '原话所在群，同会话一次点击即确认' });
    if (t && t.assignee && t.assignee !== uid) {
      out.push({ k: 'dm', label: '私聊 ' + A.name(t.assignee), cid: A.ensureDM(uid, t.assignee), reason: '先和责任人单独对齐，不打扰原群' });
    }
    if (t && t.askedBy !== uid) {
      out.push({ k: 'dm', label: '私聊 ' + A.name(t.askedBy), cid: A.ensureDM(uid, t.askedBy), reason: '只让提问人看到' });
    }
    if (t) {
      out.push({ k: 'consult', label: '另群会商', cid: ch.consultCid || ('CNS-' + t.id), reason: '需要多人判断时另开会商，原群不受打扰' });
      if (ch.consultCid) out.push({ k: 'back', label: '会商回原群', cid: srcCid, reason: '把会商结论带回原群' });
    }
    return out;
  };

  A.ensureConsultChat = function (ch) {
    const t = A.thread(ch.threadId);
    if (!t) return '';
    const uid = A.state.uid;
    const mem = [uid];
    [t.assignee, t.askedBy].forEach(function (u) { if (u && mem.indexOf(u) < 0) mem.push(u); });
    if (t.assignee && t.assignee !== uid) {
      // 把责任人的主管也拉进来，便于会商
      const ld = A.user(t.assignee).leader;
      if (ld && mem.indexOf(ld) < 0) mem.push(ld);
    }
    const cid = A.ensureConsult(t, mem);
    ch.consultCid = cid;
    return cid;
  };

  A.setChannel = function (k, cid) {
    const ch = A.state.chat;
    if (!ch) return;
    ch.channel = k;
    ch.targetCid = cid;
    if (k !== 'group') ch.atUid = '';
    ch.error = '';
    ch.pending = null;
    A.renderChat();
  };

  /* ---------------- 草稿 ---------------- */
  A.draftKey = function (ch) {
    const t = A.thread(ch.threadId);
    return [A.state.uid, ch.targetCid, ch.threadId || (t ? t.id : ''), 'msg'].join('|');
  };
  A.getDraft = function (ch) {
    return A.state.drafts[A.draftKey(ch)] || '';
  };
  A.setDraft = function (ch, text) {
    const k = A.draftKey(ch);
    if (text) A.state.drafts[k] = text; else delete A.state.drafts[k];
    A.save();
  };

  /* ---------------- 渲染 ---------------- */
  A.renderChat = function () {
    if (A.recheckAll) A.recheckAll();
    const ch = A.state.chat;
    const root = $('#modalRoot');
    if (!ch) { root.classList.remove('open'); root.innerHTML = ''; return; }
    const uid = A.state.uid;
    const t = A.thread(ch.threadId);
    const ev = t && t.eventId ? A.event(t.eventId) : null;
    const canWrite = A.canWriteCid(ch.targetCid, uid);
    const mgrView = A.managerOnly(ch.cid, uid);
    const chans = A.channelsOf(ch);
    const activeChan = chans.filter(function (c) { return c.k === ch.channel && c.cid === ch.targetCid; })[0] || chans[0];

    /* 消息窗口 */
    const canRead = A.canReadCid(ch.cid, uid);
    const list = canRead ? A.visibleMsgs(uid, ch.cid, { asOf: '' }) : [];
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].mid === ch.anchorMid) { idx = i; break; }
    let start, end;
    if (idx < 0) { end = list.length; start = Math.max(0, end - ch.range); }
    else { start = Math.max(0, idx - 6 - (ch.range - 12)); end = Math.min(list.length, idx + 7 + (ch.range - 12)); }
    const slice = list.slice(start, end);
    // 本人打开会话即视为已读对方发来的本地消息（仅演示，写本地状态）
    let marked = false;
    slice.forEach(function (m) {
      if (m.local && m.uid !== uid && !m.readAt) { m.readAt = A.nowStr(); marked = true; }
    });
    if (marked) A.save();

    const msgsHTML = !canRead
      ? '<div class="restricted"><b>受限正文已移除</b><p>当前身份已无权读取「' + esc(A.convTitle(ch.cid)) + '」。原来的正文、引用和来源都不再显示；本次不会发出任何消息。</p></div>'
      : slice.map(function (m) {
      const isMe = m.uid === uid;
      const u = A.user(m.uid);
      const anchor = m.mid === ch.anchorMid;
      const rm = m.reply ? list.find(function (other) { return other.mid === m.reply; }) : null;
      return '<div class="cmsg' + (anchor ? ' anchor' : '') + (isMe ? ' me' : '') + '" data-mid="' + m.mid + '">' +
        '<div class="cmeta">' + A.nameHTML(m.uid, u.name) + '<span class="muted small">' + esc(u.position) + '</span>' +
        '<span class="ctime">' + esc(A.shortTime(m.time)) + '</span>' + (anchor ? '<span class="tag primary">当前定位</span>' : '') + '</div>' +
        (rm ? '<button class="creply" data-act="chat-goto" data-mid="' + rm.mid + '">↪ 回复 ' + esc(A.name(rm.uid)) + '：' + esc(rm.text.slice(0, 40)) + (rm.text.length > 40 ? '…' : '') + '</button>' : '') +
        '<div class="ctext">' + esc(m.text) + '</div>' +
        '<div class="cfoot"><button class="link" data-act="chat-quote" data-mid="' + m.mid + '">引用这句</button>' +
        '<span class="muted small">' + m.mid + '</span>' +
        (isMe && m.local ? '<span class="tag ' + (m.readAt ? 'ok' : 'muted') + '">' + (m.readAt ? '对方已读' : '已送达（模拟）') + '</span>' +
          (m.kind === 'reply' ? '<span class="tag info">人工答复</span>' : '') : '') +
        '</div>' +
        '</div>';
    }).join('');

    /* 助手拟稿 */
    let aiHTML = '';
    if (ch.ai) {
      aiHTML = '<div class="cai"><div class="caihead"><b>助手建议（未发送）</b><span class="tag info">规则演示</span></div>' +
        '<p class="caitext">' + esc(ch.ai.text) + '</p>' +
        '<dl class="caidl"><dt>理由</dt><dd>' + esc(ch.ai.reason) + '</dd><dt>适用范围</dt><dd>' + esc(ch.ai.scope) + '</dd>' +
        '<dt>证据</dt><dd>' + ch.ai.ev.map(function (m) { return '<button class="src" data-act="chat-goto" data-mid="' + m + '">' + m + '</button>'; }).join('') + '</dd></dl>' +
        '<div class="caiacts"><button class="btn sm" data-act="ai-insert" data-v="append">插入草稿（保留我写的）</button>' +
        '<button class="btn sm" data-act="ai-insert" data-v="replace">替换草稿</button>' +
        '<button class="btn sm ghost" data-act="ai-ignore">忽略</button></div>' +
        '<p class="muted small">建议不会自动发出，发不发、怎么改由你决定。</p></div>';
    }

    root.classList.add('open');
    root.innerHTML = '<div class="chatmask"><div class="chatwin" role="dialog" aria-modal="true" aria-label="会话 ' + esc(A.convTitle(ch.cid)) + '">' +
      '<header class="chead"><div class="chinfo"><h3>' + esc(A.convTitle(ch.cid)) + '</h3>' +
      '<div class="chmeta"><span class="tag ' + (A.isGroup(ch.cid) ? 'info' : 'muted') + '">' + (A.isGroup(ch.cid) ? '群聊' : '单聊') + '</span>' +
      '<span>' + esc(A.name(uid)) + ' · ' + esc(A.ROLE_LABEL[A.roleKey(uid)]) + '</span>' +
      '<span class="' + (canRead ? 'ok' : 'warn') + '">' + (canRead ? '可读' : '无权读取') + '</span>' +
      (mgrView ? '<span class="tag warn">主管查看下属私聊 · 不可代发</span>' : '') +
      (t ? '<span class="muted">事件 ' + esc(t.eventId || '无') + ' · 问题 ' + t.id + '</span>' : '') +
      '</div></div>' +
      '<button class="iconbtn" data-act="chat-close" aria-label="关闭会话窗">✕</button></header>' +

      '<div class="cbody">' +
      '<div class="cmsgs" id="chatMsgs">' +
      '<div class="cmore"><button class="link" data-act="chat-more"' + (start <= 0 ? ' disabled' : '') + '>加载更早</button>' +
      '<span class="muted small">共 ' + list.length + ' 条，当前显示第 ' + (start + 1) + '–' + end + ' 条</span>' +
      (ch.anchorMid && A.isRecalled(ch.anchorMid) ? '<span class="tag warn">原话 ' + esc(ch.anchorMid) + ' 已被撤回，正文已移除</span>' : '') + '</div>' +
      msgsHTML +
      (idx >= 0 ? '<div class="canchorbar"><span class="muted small">已定位到 ' + ch.anchorMid + '</span></div>' : '') +
      '</div>' +

      (ch.mode === 'read'
        ? '<div class="creadfoot"><span class="muted small">阅读模式：只查看，不会发出任何消息</span>' +
          '<button class="btn" data-act="chat-mode" data-v="reply">去回复</button></div>'
        : '<div class="ccompose">' +
          '<div class="chans">' + chans.map(function (c) {
            const on = c.k === ch.channel && c.cid === ch.targetCid;
            return '<button class="chan' + (on ? ' on' : '') + '" data-act="chan" data-k="' + c.k + '" data-cid="' + c.cid + '">' + esc(c.label) + '</button>';
          }).join('') + '</div>' +
          '<div class="chanreason muted small">' + esc(activeChan.reason) + '</div>' +
          (t && t.askedBy && ch.channel === 'group' && !(A.isMemberAt(ch.targetCid, t.askedBy) && A.accountActive(t.askedBy)) ?
            '<div class="brnote"><span class="tag warn">提示</span> 提问人 ' + esc(A.name(t.askedBy)) + ' 已不在这个会话，发这里他看不到；建议改私聊或另群会商。发送前会再让你核对一次。</div>' : '') +
          (ch.channel === 'group' && A.isGroup(ch.targetCid) ? (function () {
            const cands = A.membersOf(ch.targetCid).map(function (m) { return m.uid; }).filter(function (u) {
              return u !== uid && A.accountActive(u) && A.isMemberAt(ch.targetCid, u);
            });
            return '<div class="atrow"><b>点名</b>' +
              '<button class="chip' + (!ch.atUid ? ' on' : '') + '" data-act="chat-at" data-uid="">不点名</button>' +
              cands.slice(0, 8).map(function (u) {
                return '<button class="chip' + (ch.atUid === u ? ' on' : '') + '" data-act="chat-at" data-uid="' + u + '">@' + esc(A.name(u)) +
                  (t && t.assignee === u ? '（责任人）' : '') + '</button>';
              }).join('') +
              (ch.atUid && cands.indexOf(ch.atUid) < 0 ? '<button class="chip on" data-act="chat-at" data-uid="' + ch.atUid + '">@' + esc(A.name(ch.atUid)) + '（已不在群）</button>' : '') +
              '<span class="muted small">只提醒被点名的人；不点名不会给所有人派任务</span></div>';
          })() : '') +
          '<div class="tosend"><b>发往</b> ' + esc(A.convTitle(ch.targetCid)) + (A.isGroup(ch.targetCid) ? '（群）' : '（单聊）') +
          ' · <span class="' + (canWrite ? 'ok' : 'danger') + '">' + (canWrite ? '当前身份可发送' : '当前身份不可发送') + '</span></div>' +
          (function () {
            if (!t) return '<div class="formalrow"><span class="muted small">这条消息没有绑定问题记录，只发消息，不改任何状态。</span></div>';
            const askerOk = !!(t.askedBy && A.accountActive(t.askedBy) && A.isMemberAt(ch.targetCid, t.askedBy));
            if (!askerOk) return '<div class="formalrow"><span class="tag warn">非正式答复</span><span class="muted small">这个发往对象看不到原提问人 ' + esc(A.name(t.askedBy || '')) + ' 当前可接收的消息；发出后只留消息，不会把问题标成已回复。</span></div>';
            return '<div class="formalrow"><button class="chip' + (ch.formal ? ' on' : '') + '" data-act="chat-formal">' + (ch.formal ? '正式答复：发出后推进问题状态' : '仅发消息：不推进问题状态') + '</button>' +
              '<span class="muted small">只有发到原提问人可接收的会话、并且勾了「正式答复」，才会把问题标为已回复。</span></div>';
          })() +
          (ch.quote && ch.anchorMid && canRead ? '<div class="quotechip">引用 <b>' + esc(A.name((A.msg(ch.anchorMid) || {}).uid || '')) + '</b>「' + esc(((A.msg(ch.anchorMid) || {}).text || '').slice(0, 42)) + '…」' +
            '<button class="link" data-act="chat-unquote">移除引用</button></div>' : '') +
          aiHTML +
          '<textarea id="chatText" class="chattext" rows="3" placeholder="写你要发的话…" aria-label="消息正文">' + esc(A.getDraft(ch)) + '</textarea>' +
          '<div class="cerr">' + (ch.error ? '<span class="tag danger">未能发送</span>' + esc(ch.error) : '') + '</div>' +
          (ch.pending ? '<div class="cpend"><b>请再核对一次</b>' +
            '<div class="pendline">发往：' + esc(A.convTitle(ch.pending.cid)) + '</div>' +
            '<div class="pendline">引用：' + esc(ch.pending.quote || '无') + '</div>' +
            '<div class="pendline">正文：' + esc(ch.pending.text) + '</div>' +
            '<div class="pendacts"><button class="btn primary" data-act="chat-confirm">确认发送</button><button class="btn ghost" data-act="chat-cancel">再改改</button></div></div>' : '') +
          '<div class="crow">' +
          '<button class="btn sm" data-act="ai-draft">帮我拟稿</button>' +
          '<button class="btn sm ghost" data-act="chat-quote-toggle">' + (ch.quote ? '不引用' : '引用原话') + '</button>' +
          '<select class="sel sm" data-act="sim-mode" aria-label="模拟发送异常">' +
          '<option value="">发送模拟：正常</option>' +
          '<option value="offline"' + (A.state.sim.sendMode === 'offline' ? ' selected' : '') + '>发送模拟：离线（失败）</option>' +
          '<option value="timeout"' + (A.state.sim.sendMode === 'timeout' ? ' selected' : '') + '>发送模拟：超时（未确认）</option>' +
          '</select>' +
          '<span class="spacer"></span>' +
          '<button class="btn ghost sm" data-act="chat-save">存草稿</button>' +
          '<button class="btn primary" data-act="chat-send"' + (canWrite ? '' : ' disabled') + '>发送</button>' +
          '</div>' +
          '<div class="cnote muted small">发送前会重新核对：是否仍在群内、引用哪句、发往哪个群或谁。换受众需再确认一次。</div>' +
          '</div>') +
      '<div class="simrow"><span class="muted small">模拟事件（仅演示）</span>' +
      '<button class="btn ghost sm" data-act="sim-ev" data-k="revoke">本人被撤权</button>' +
      '<button class="btn ghost sm" data-act="sim-ev" data-k="leave">本人退群</button>' +
      '<button class="btn ghost sm" data-act="sim-ev" data-k="recall">原文被撤回</button>' +
      '<button class="btn ghost sm" data-act="sim-ev" data-k="inactive">收件人账号停用</button>' +
      '<button class="link" data-act="sim-ev" data-k="clear">清除模拟</button></div>' +
      '</div></div></div>';

    if (ch.focusText) {
      const ta = $('#chatText');
      if (ta) { ta.focus(); }
      ch.focusText = false;
    }
    if (!root.contains(document.activeElement)) {
      const focus = ch.mode === 'reply' && !ch.pending && !ch.error ? $('#chatText') : null;
      (focus || root.querySelector('[data-act="chat-close"]')).focus({preventScroll:true});
    }
    if (ch.jump) {
      const box = $('#chatMsgs');
      const an = box ? box.querySelector('.cmsg.anchor') : null;
      if (box && an) box.scrollTop = Math.max(0, an.offsetTop - box.clientHeight / 2);
      ch.jump = false;
    }
  };

  /* ---------------- 发送 ---------------- */
  A.chatSend = function () {
    const ch = A.state.chat;
    if (!ch) return;
    const uid = A.state.uid;
    const ta = $('#chatText');
    const text = (ta ? ta.value : A.getDraft(ch)).trim();
    if (!text) { ch.error = '正文为空，未发送'; A.renderChat(); return; }
    A.setDraft(ch, text);
    const t = A.thread(ch.threadId);
    const quote = ch.quote && ch.anchorMid ? ch.anchorMid : '';
    // 预检
    if (!A.canWriteCid(ch.targetCid, uid)) {
      ch.error = '当前身份不能在「' + A.convTitle(ch.targetCid) + '」发送：不在会话中或已退出，草稿已保留';
      A.audit('发送被拒', ch.targetCid + ' 无发送权限');
      A.renderChat();
      return;
    }
    if (A.state.sim.sendMode === 'offline') {
      ch.error = '模拟：当前离线，消息未发出，草稿已保留，可重试';
      A.audit('发送失败', '模拟离线 · ' + ch.targetCid);
      A.renderChat();
      return;
    }
    const needConfirm = !(ch.channel === 'group') || (t && t.askedBy && !(A.isMemberAt(ch.targetCid, t.askedBy) && A.accountActive(t.askedBy)));
    /* 改了正文 / 引用 / 发往对象 / 渠道，旧预览一律作废，必须按新内容再确认一次 */
    const pQuote = quote ? quote + '（' + A.name((A.msg(quote) || {}).uid || '') + '）' : '';
    if (ch.pending && (ch.pending.text !== text || ch.pending.cid !== ch.targetCid || (ch.pending.quote || '') !== pQuote)) ch.pending = null;
    if (needConfirm && !ch.pending) {
      ch.pending = { text: text, cid: ch.targetCid, quote: quote ? quote + '（' + A.name((A.msg(quote) || {}).uid || '') + '）' : '' };
      ch.error = '';
      A.renderChat();
      return;
    }
    // 幂等键：同一草稿内容 + 同一目标 + 同一分钟
    if (ch.channel === 'group' && ch.atUid && !(A.isMemberAt(ch.targetCid, ch.atUid) && A.accountActive(ch.atUid)) || (ch.channel === 'group' && ch.atUid && A.state.sim.left[ch.targetCid + '|' + ch.atUid])) {
      ch.error = '被点名的 ' + A.name(ch.atUid) + ' 已不在该会话或账号停用，未发送；可改选对象或不点名，草稿已保留';
      A.renderChat();
      return;
    }
    const idem = [uid, ch.targetCid, quote, text].join('|');
    const dupKey = ['dup', uid, ch.targetCid, text].join('|');
    A.state.sentKeys = A.state.sentKeys || {};
    const prevSent = A.state.sentKeys[idem] || null;
    const prevDup = A.state.sentKeys[dupKey] || null;
    const sameMin = prevDup && String(prevDup.at).slice(0, 16) === A.nowStr().slice(0, 16);
    if (prevSent || sameMin) {
      const hit = prevSent || prevDup;
      ch.error = '重复提交已忽略：同一条消息已在 ' + A.shortTime(hit.at) + ' 发出（' + hit.mid + '），未重复发送；确需再发请先改一下内容';
      ch.pending = null;
      A.audit('重复提交忽略', ch.targetCid + ' · 原文 ' + hit.mid);
      A.renderChat();
      return;
    }
    let body = text;
    let atUid = '';
    if (ch.channel === 'group' && ch.atUid) { body = '@' + A.name(ch.atUid) + ' ' + text; atUid = ch.atUid; }
    if (ch.channel === 'back') body = '【会商结论】' + text;
    const m = A.addMsg({ cid: ch.targetCid, uid: uid, text: body, at: atUid, reply: quote, kind: 'reply', threadId: ch.threadId, status: 'sent' });
    A.state.sentKeys[idem] = { at: m.time, mid: m.mid };
    A.state.sentKeys[dupKey] = { at: m.time, mid: m.mid };
    if (t) {
      t.replies.push({ mid: m.mid, uid: uid, time: m.time, text: body });
      /* A2：只有「发往原提问人当前可接收的会话」+「明确勾选正式答复」才推进问题状态；
         其余情况只留下消息本身，不改问题状态。 */
      const asker = t.askedBy || '';
      const reachable = !!(asker && A.accountActive(asker) && A.isMemberAt(ch.targetCid, asker));
      const isFormal = !!(ch.formal && reachable && uid !== asker);
      if (uid === asker && ch.channel === 'group' && reachable) {
        if (t.status === 'replied' || t.status === 'confirmed' || t.status === 'partial' || t.status === 'resolved') {
          t.status = 'open';
          t.resolvedAt = '';
          t.notes.push({ at: A.nowStr(), uid: uid, text: '提问人继续追问，回到待回复：' + body.slice(0, 30), kind: 'followup' });
          A.audit('继续追问', t.id + ' → 待回复');
        }
      } else if (isFormal) {
        if (t.status === 'unclaimed') { t.assignee = uid; t.status = 'replied'; }
        else if (t.assignee === uid && (t.status === 'open' || t.status === 'reopened')) t.status = 'replied';
        else if (!t.assignee && t.status === 'open') { t.assignee = uid; t.status = 'replied'; }
      } else {
        A.audit('仅发消息不改状态', t.id + ' · ' + m.mid + (reachable ? '（未勾选正式答复）' : '（发往对象不是原提问人可接收的会话）'));
      }
    }
    ch.pending = null;
    ch.error = '';
    ch.lastSent = m.mid;
    ch.anchorMid = m.mid;
    ch.quote = false;
    A.setDraft(ch, '');
    A.audit('发送消息', A.convTitle(ch.targetCid) + ' · ' + m.mid + ' · ' + body.slice(0, 30), { req: '' });
    if (A.state.sim.sendMode === 'timeout') {
      ch.error = '模拟：发送结果超时未确认。消息 ' + m.mid + ' 可能已送达，未自动重发；可到会话里核对。';
    }
    A.state.sim.sendMode = '';
    A.save();
    ch.jump = true;
    A.renderChat();
    A.toast('已发送到 ' + A.convTitle(ch.targetCid) + '（' + m.mid + '）');
  };

  /* ---------------- 助手拟稿 ---------------- */
  A.aiDraft = function () {
    const ch = A.state.chat;
    const t = A.thread(ch.threadId);
    const uid = A.state.uid;
    let text, reason, scope, ev = [];
    if (!t) {
      text = '收到，我这边看一下再回复。';
      reason = '没有绑定问题记录，只生成通用应答。';
      scope = '仅当前会话';
      ev = ch.anchorMid ? [ch.anchorMid] : [];
    } else if (ch.channel === 'group') {
      const e = t.eventId ? A.event(t.eventId) : null;
      text = e ? ('收到，' + e.id + ' 这边同步一下：' + e.conclusion + ' 有进一步结果我马上在群里回。')
               : ('收到，「' + t.title + '」我这边跟进，有结论我回群里。');
      reason = '沿用事件已有结论的措辞，不承诺未经确认的时间；带引用让对方知道在回哪一句。';
      scope = '发到原群，所有人可见';
      ev = (t.sources || []).map(function (s) { return s.anchorMid; }).filter(Boolean);
    } else if (ch.channel === 'dm') {
      text = '想跟你确认一下「' + t.title + '」现在到哪一步了，需要我这边配合的话直接说。';
      reason = '私聊只问一件事，减少群内往返。';
      scope = '只发给对方，不进入群聊';
      ev = [t.anchorMid].filter(Boolean);
    } else if (ch.channel === 'consult') {
      text = '关于「' + t.title + '」，想请一起判断：现有结论是 ' + (t.eventId ? A.event(t.eventId).conclusion : t.question) + ' 下一步谁跟、什么时候给结果？';
      reason = '会商只讲问题与结论，不重复贴大段原文。';
      scope = '发到会商群，成员限于相关人';
      ev = [t.anchorMid].filter(Boolean);
    } else {
      text = '会商后同步：' + t.title + '，结论如下，' + (t.notes.length ? t.notes[t.notes.length - 1].text : '待补充') + '。';
      reason = '把会商结论带回原群，避免原群只看到结论看不到过程。';
      scope = '发回原群';
      ev = [t.anchorMid].filter(Boolean);
    }
    ch.ai = { text: text, reason: reason, scope: scope, ev: ev.filter(function (x) { return !!x; }) };
    A.renderChat();
  };

  /* ---------------- 动作 ---------------- */
  A.actions = A.actions || {};
  A.actions['open-chat'] = function (el) {
    A.openChat({ threadId: el.getAttribute('data-t') || '', cid: el.getAttribute('data-cid') || '', mid: el.getAttribute('data-mid') || '', mode: 'read' });
  };
;
  A.actions['chat-close'] = function () { A.closeChat(false); };
  A.actions['chat-mode'] = function (el) {
    A.state.chat.mode = el.getAttribute('data-v');
    A.state.chat.focusText = true;
    A.renderChat();
  };
  A.actions['chan'] = function (el) {
    const ch = A.state.chat;
    const k = el.getAttribute('data-k');
    let cid = el.getAttribute('data-cid');
    if (k === 'consult') cid = A.ensureConsultChat(ch);
    if (k === 'back' && !ch.consultCid) cid = ch.targetCid;
    A.setChannel(k, cid);
  };
  A.actions['chat-more'] = function () {
    A.state.chat.range += 10;
    A.renderChat();
  };
  A.actions['chat-goto'] = function (el) {
    const mid = el.getAttribute('data-mid');
    const m = A.msg(mid);
    if (!m) { A.toast('原消息不存在'); return; }
    const ch = A.state.chat;
    if (m.cid !== ch.cid) {
      if (!A.canReadCid(m.cid, A.state.uid)) { A.toast('无权查看该消息所在会话'); return; }
      ch.cid = m.cid;
    }
    ch.anchorMid = mid;
    ch.jump = true;
    A.renderChat();
    const node = document.querySelector('.cmsg[data-mid="' + mid + '"]');
    if (node) node.scrollIntoView({ block: 'center' });
  };
  A.actions['chat-quote'] = function (el) {
    const ch = A.state.chat;
    ch.anchorMid = el.getAttribute('data-mid');
    ch.quote = true;
    ch.mode = 'reply';
    ch.focusText = true;
    ch.pending = null;
    A.renderChat();
  };
  A.actions['chat-quote-toggle'] = function () {
    const ch = A.state.chat;
    ch.quote = !ch.quote;
    ch.pending = null;
    A.renderChat();
  };
  A.actions['chat-at'] = function (el) {
    A.state.chat.atUid = el.getAttribute('data-uid') || '';
    A.state.chat.pending = null;
    A.renderChat();
  };
  A.actions['chat-unquote'] = function () {
    A.state.chat.quote = false;
    A.state.chat.pending = null;
    A.renderChat();
  };
  A.actions['chat-save'] = function () {
    const ch = A.state.chat;
    const ta = $('#chatText');
    A.setDraft(ch, ta ? ta.value : '');
    A.toast('草稿已保存（仅当前身份可见）');
  };
  A.actions['chat-send'] = function () { A.chatSend(); };
  A.actions['chat-formal'] = function () {
    if (!A.state.chat) return;
    A.state.chat.formal = !A.state.chat.formal;
    A.state.chat.pending = null;
    A.renderChat();
  };
  /* 模拟事件：撤权 / 退群 / 原文撤回 / 收件人停用 —— 只改本机状态，不改种子数据 */
  A.actions['sim-ev'] = function (el) {
    const ch = A.state.chat;
    if (!ch) return;
    const uid = A.state.uid;
    const k = el.getAttribute('data-k');
    const sim = A.state.sim;
    const t = A.thread(ch.threadId);
    const other = t ? ((t.assignee && t.assignee !== uid) ? t.assignee : t.askedBy) : '';
    if (k === 'revoke') { sim.revoked[uid + '|' + ch.cid] = true; sim.revoked[uid + '|' + ch.targetCid] = true; A.audit('模拟撤权', uid + ' 被移出 ' + ch.cid); }
    else if (k === 'leave') { sim.left[ch.targetCid + '|' + uid] = true; A.audit('模拟退群', uid + ' 退出 ' + ch.targetCid); }
    else if (k === 'recall') { if (ch.anchorMid) { sim.recalled[ch.anchorMid] = true; A.audit('模拟撤回', ch.anchorMid + ' 原文撤回'); } }
    else if (k === 'inactive') { if (other) { A.state.accounts[other] = false; A.audit('模拟账号停用', other); } }
    else if (k === 'clear') {
      delete sim.revoked[uid + '|' + ch.cid];
      delete sim.revoked[uid + '|' + ch.targetCid];
      delete sim.left[ch.targetCid + '|' + uid];
      if (ch.anchorMid) delete sim.recalled[ch.anchorMid];
      if (other) delete A.state.accounts[other];
      A.audit('清除模拟', '会话 ' + ch.cid);
    }
    ch.error = '';
    ch.pending = null;
    A.save();
    A.renderChat();
    A.render();
    A.toast('模拟事件已生效，只改本机演示状态');
  };
  A.actions['chat-confirm'] = function () { A.chatSend(); };
  A.actions['chat-cancel'] = function () { A.state.chat.pending = null; A.renderChat(); };
  A.actions['ai-draft'] = function () { A.aiDraft(); };
  A.actions['ai-ignore'] = function () { A.state.chat.ai = null; A.renderChat(); };
  A.actions['ai-insert'] = function (el) {
    const ch = A.state.chat;
    const ta = $('#chatText');
    const cur = ta ? ta.value : A.getDraft(ch);
    const v = el.getAttribute('data-v');
    const next = v === 'replace' ? ch.ai.text : (cur ? cur + '\n' + ch.ai.text : ch.ai.text);
    if (ta) ta.value = next;
    A.setDraft(ch, next);
    ch.ai = null;
    A.renderChat();
    const ta2 = $('#chatText');
    if (ta2) ta2.focus();
  };
  document.addEventListener('change', function (e) {
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'sim-mode') {
      A.state.sim.sendMode = e.target.value;
      A.save();
    }
  });
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'chatText') {
      const ch = A.state.chat;
      if (ch) {
        if (ch.pending && ch.pending.text !== e.target.value) { ch.pending = null; const p = document.querySelector('.cpend'); if (p) p.remove(); }
        A.setDraft(ch, e.target.value);
      }
    }
  });
})();
