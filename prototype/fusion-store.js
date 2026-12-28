/* Astra 融合版 · 数据、权限与状态层
 * 读取 数据/chat-data.js 的教学快照（20 人 / 16 会话 / 86 成员关系 / 10000 条消息），
 * 叠加浏览器本地的新消息、问题记录、草稿、技能、审计与模拟状态。
 * 所有权限判断集中在 cids()/canRead()/canWrite()，检索、展开原文、发送前均重新调用。
 */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const RAW = window.CHATDATA || { users: [], conversations: [], members: [], messages: [] };

  /* ---------------- 基础工具 ---------------- */
  A.esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  const pad = (n) => String(n).padStart(2, '0');
  A.nowStr = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  };
  A.today = function () { return A.nowStr().slice(0, 10); };
  A.daysAgo = function (n) {
    const d = new Date();
    d.setDate(d.getDate() - n);
    return A.nowStr(d).slice(0, 10);
  };
  A.shortTime = function (t) {
    if (!t) return '';
    return t.slice(5, 16);
  };
  A.dateOf = function (t) { return String(t || '').slice(0, 10); };
;

  /* ---------------- 静态数据 ---------------- */
  A.users = {};
  RAW.users.forEach(function (u) {
    A.users[u[0]] = { uid: u[0], name: u[1], dept: u[2], position: u[3], role: u[4], status: u[5], leader: u[6] || '' };
  });
  // 独立演示身份：系统管理员，不占用原始 20 个业务账号
  A.users.SA01 = { uid: 'SA01', name: '系统管理员', dept: '平台运维', position: '平台运维', role: '系统管理员', status: 1, leader: '' };

  A.convs = {};
  RAW.conversations.forEach(function (c) {
    A.convs[c[0]] = { cid: c[0], name: c[1] || '', type: c[2] };
  });
  A.seedMembers = RAW.members.map(function (m) {
    return { cid: m[0], uid: m[1], nick: m[2] || '', joined: m[3], left: m[4] || '' };
  });

  A.seedMsgs = RAW.messages.map(function (m) {
    return { mid: m[0], cid: m[1], uid: m[2], time: m[3], text: m[4], at: m[5] || '', reply: m[6] || '' };
  });
  A.seedMsgs.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : a.mid < b.mid ? -1 : 1; });
  A.seedByCid = {};
  A.seedMsgs.forEach(function (m) {
    (A.seedByCid[m.cid] = A.seedByCid[m.cid] || []).push(m);
  });
  A.seedByMid = {};
  A.seedMsgs.forEach(function (m) { A.seedByMid[m.mid] = m; });

  A.roleKey = function (uid) {
    const u = A.users[uid];
    if (!u) return 'frontline';
    if (u.role === '系统管理员') return 'admin';
    if (u.role === '管理人员') return 'manager';
    if (u.role === '运维人员') return 'ops';
    return 'frontline';
  };
  A.ROLE_LABEL = { frontline: '一线员工', ops: '运维人员', manager: '业务管理人员', admin: '系统管理员' };
  A.ROLE_DESC = {
    frontline: '看客户问题与待反馈，查进度、找人、拟客户说明、确认或继续追问',
    ops: '待认领、待回复、待核、待复测；能会商、改稿、正式答复',
    manager: '团队总览 → 工作台 → 消息；看排行、趋势、解决率，可下钻',
    admin: '系统概览、账号与授权、数据源、技能与工具、运行记录；不读业务原文'
  };

  // 演示可切换身份
  // 演示可切换身份（末尾追加 T24 需要的三个：政企客户部负责人陈强、信息化部一线王芳/李阳；原顺序不动）
  A.IDENTITIES = ['U011', 'U017', 'U008', 'U002', 'U012', 'U005', 'U001', 'U016', 'U019', 'SA01', 'U020', 'U015', 'U014', 'U013', 'U006'];

  A.user = function (uid) { return A.users[uid] || { uid: uid, name: uid, dept: '', position: '', role: '', status: 0, leader: '' }; };
  A.name = function (uid) { return A.user(uid).name; };
  A.isAdmin = function (uid) { return uid === 'SA01'; };

  /* ---------------- 状态与持久化 ---------------- */
  const KEY = 'astra.fusion.v2';
  A.state = null;

  A.nextId = function (prefix, list) {
    let max = 0;
    (list || []).forEach(function (x) {
      const m = /(\d+)$/.exec(x.id || '');
      if (m) max = Math.max(max, +m[1]);
    });
    return prefix + (max + 1);
  };

  A.boot = function () {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    const base = {
      v: 2,
      uid: 'U011',
      route: 'work',
      work: { tab: 'following', filter: 'all', collapsed: {}, q: '', scope: '', scopeList: [], from: '', to: '' },
      asOf: '',
      chat: null,
      dash: { range: 14, scope: 'team', person: '', drill: null, from: '', to: '' },
      admin: { tab: 'data', logQuery: '', userQ: '', prompt: '' },
      review: { eventId: 'YS-1102', range: 'all' },
      msgs: { cid: 'C004', q: '', filter: 'all', mobileOpen: false, selMid: '', ai: null },
      skills: { q: '', editing: null },
      ai: { prefs: {}, chats: [], active: '', scope: { cid: '', asOf: '', from: '', to: '' } },
      reviewNotes: {},
      dir: { dept: '', q: '', tab: 'people' },
      sim: { left: {}, recalled: {}, revoked: {}, failNext: false, offline: false, autoRead: false, sendMode: '' },
      localConvs: {},
      localMsgs: [],
      threads: [],
      drafts: {},
      todos: [],
      audit: [],
      reports: [],
      skillList: [],
      accounts: {},
      traces: [],
      reads: {},
      counters: { thread: 200, msg: 10000, req: 0 },
      branches: {},
      accessReqs: [],
      orders: []
    };
    A.state = Object.assign(base, saved || {});
    if (!A.state.ai) A.state.ai = base.ai;
    if (!A.state.ai.scope) A.state.ai.scope = { cid: '', asOf: '', from: '', to: '' };
    if (!Array.isArray(A.state.ai.chats)) A.state.ai.chats = [];
    if (!A.state.ai.prefs) A.state.ai.prefs = {};
    if (!A.state.reviewNotes) A.state.reviewNotes = {};
    if (!A.state.dir) A.state.dir = base.dir;
    if (!A.state.orders || !A.state.orders.length) A.state.orders = A.seedOrders();
    if (!A.state.threads || !A.state.threads.length) A.state.threads = A.seedThreads();
    if (!A.state.skillList || !A.state.skillList.length) A.state.skillList = A.seedSkills();
    if (!A.state.audit || !A.state.audit.length) A.state.audit = A.seedAudit();
    A.state.chat = null; // 弹窗不跨刷新保留
    A.save();
  };

  let saveTimer = null;
  A.save = function () {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        const s = A.state;
        const slim = {
          v: 2, uid: s.uid, route: s.route, work: s.work, asOf: s.asOf, dash: s.dash, admin: s.admin,
          review: s.review, msgs: s.msgs, skills: s.skills, sim: s.sim, localConvs: s.localConvs,
          localMsgs: s.localMsgs, threads: s.threads, drafts: s.drafts, todos: s.todos, audit: s.audit,
          reports: s.reports, skillList: s.skillList, accounts: s.accounts, traces: s.traces,
          reads: s.reads, counters: s.counters, branches: s.branches, sentKeys: s.sentKeys,
          accessReqs: s.accessReqs || [], orders: s.orders || [],
          ai: s.ai || {}, reviewNotes: s.reviewNotes || {}, dir: s.dir || {}
        };
        localStorage.setItem(KEY, JSON.stringify(slim));
      } catch (e) { /* 本地存储不可用时保持内存态 */ }
    }, 120);
  };
;

  /* ---------------- 成员、会话与权限 ---------------- */
  A.memberRec = function (cid, uid) {
    if (A.state.localConvs[cid]) {
      const c = A.state.localConvs[cid];
      return c.members.indexOf(uid) >= 0 ? { cid: cid, uid: uid, joined: c.createdAt, left: '', nick: '' } : null;
    }
    for (let i = 0; i < A.seedMembers.length; i++) {
      const m = A.seedMembers[i];
      if (m.cid === cid && m.uid === uid) return m;
    }
    return null;
  };
  A.conv = function (cid) {
    if (A.state.localConvs[cid]) return A.state.localConvs[cid];
    if (A.convs[cid]) return A.convs[cid];
    return { cid: cid, name: cid, type: 2 };
  };
  A.membersOf = function (cid) {
    if (A.state.localConvs[cid]) {
      return A.state.localConvs[cid].members.map(function (u) {
        return { cid: cid, uid: u, nick: '', joined: A.state.localConvs[cid].createdAt, left: '' };
      });
    }
    return A.seedMembers.filter(function (m) { return m.cid === cid; });
  };
  A.isGroup = function (cid) { return A.conv(cid).type === 3; };
  A.convName = function (cid) {
    const c = A.conv(cid);
    if (c.name) return c.name;
    const ms = A.membersOf(cid).map(function (m) { return A.name(m.uid); });
    return ms.join(' / ') + ' · 单聊';
  };
  A.convTitle = function (cid) {
    const c = A.conv(cid);
    if (c.name) return c.name;
    return A.membersOf(cid).map(function (m) { return A.name(m.uid); }).join(' / ');
  };

  // 成员时段：joined <= at < left
  A.isMemberAt = function (cid, uid, at) {
    const rec = A.memberRec(cid, uid);
    if (!rec) return false;
    at = at || A.nowStr();
    if (rec.joined && rec.joined > at) return false;
    if (rec.left && rec.left <= at) return false;
    return true;
  };
  A.accountActive = function (uid) {
    if (A.state.accounts[uid] != null) return !!A.state.accounts[uid];
    return A.user(uid).status === 1;
  };
  A.leaders = function (uid) {
    const out = [];
    Object.keys(A.users).forEach(function (k) {
      if (A.users[k].leader === uid) out.push(k);
    });
    return out;
  };
  A.descendants = function (uid) {
    const out = [], seen = {};
    (function walk(u) {
      A.leaders(u).forEach(function (c) {
        if (seen[c]) return;
        seen[c] = 1; out.push(c); walk(c);
      });
    })(uid);
    return out;
  };

  /* 读取范围：本人会话 + 主管递归下属参与的整段私信 */
  A.cids = function (uid) {
    const read = new Set(), write = new Set();
    const now = A.nowStr();
    const sim = A.state.sim || {};
    // 停用账号一律没有读取与写入权限：拒绝优先于任何授权（含主管递归授权）
    if (!A.accountActive(uid)) return { read: read, write: write };
    const convIds = Object.keys(A.convs).concat(Object.keys(A.state.localConvs));
    convIds.forEach(function (cid) {
      const rec = A.memberRec(cid, uid);
      if (sim.revoked && sim.revoked[uid + '|' + cid]) return;
      if (rec) {
        read.add(cid);
        if (A.isMemberAt(cid, uid, now) && !(sim.left && sim.left[cid + '|' + uid])) write.add(cid);
      }
    });
    if (A.roleKey(uid) === 'manager') {
      // 递归授权只覆盖：下属账号仍启用 + 未退群 + 未被撤销 + 当时确在会话中
      const scope = [uid].concat(A.descendants(uid)).filter(function (u) { return A.accountActive(u); });
      convIds.forEach(function (cid) {
        if (read.has(cid)) return;
        if (A.isGroup(cid)) return; // 群聊不因下属参与而整群开放
        if (!A.deptScopeOK(cid, uid)) return; // 跨部门私信不默认开放：先申请，获批后只在时间窗内只读
        const ms = A.membersOf(cid).filter(function (m) {
          if (scope.indexOf(m.uid) < 0) return false;
          if (sim.revoked && sim.revoked[m.uid + '|' + cid]) return false;
          if (sim.left && sim.left[cid + '|' + m.uid]) return false;
          return A.isMemberAt(cid, m.uid, now);
        });
        if (ms.length) read.add(cid);
      });
    }
    // 跨部门查阅授权：只认「本人申请 + 已批准 + 未撤销 + 未到期」，只给读、不给写（不能代发）
    A.accessReqs().forEach(function (r) {
      if (r.by !== uid || read.has(r.cid)) return;
      if (A.accessState(r) !== 'approved') return;
      if (sim.revoked && sim.revoked[uid + '|' + r.cid]) return;
      read.add(r.cid);
    });
    return { read: read, write: write };
  };
  A.canReadCid = function (cid, uid) { return A.cids(uid).read.has(cid); };
  A.canWriteCid = function (cid, uid) { return A.cids(uid).write.has(cid); };
  /* 同部门主管：默认只读查看「全部参与者都在本部门」的下属私聊；跨部门须先申请并获批（T24） */
  A.deptScopeOK = function (cid, uid) {
    if (A.roleKey(uid) !== 'manager') return false;
    if (A.isGroup(cid)) return false;
    if (A.memberRec(cid, uid)) return false;
    const me = A.user(uid) || {};
    const ms = A.membersOf(cid);
    if (!ms.length) return false;
    // 只要有一名参与者不在本部门，就是跨部门私信，不走默认查阅
    for (let i = 0; i < ms.length; i++) {
      if ((A.user(ms[i].uid) || {}).dept !== me.dept) return false;
    }
    const desc = A.descendants(uid);
    const sim = A.state.sim || {};
    const now = A.nowStr();
    return ms.some(function (m) {
      if (desc.indexOf(m.uid) < 0) return false;
      if (!A.accountActive(m.uid)) return false;
      if (sim.revoked && sim.revoked[m.uid + '|' + cid]) return false;
      if (sim.left && sim.left[cid + '|' + m.uid]) return false;
      return A.isMemberAt(cid, m.uid, now);
    });
  };
  A.managerOnly = function (cid, uid) {
    // 主管通过下属参与的私信读到，本人并不在会话中（只限同部门默认范围）
    return A.roleKey(uid) === 'manager' && !A.memberRec(cid, uid) && A.deptScopeOK(cid, uid);
  };

  /* ---------------- 跨部门查阅申请：先申请 → 审批 → 按时间窗只读 → 可撤销/到期 ---------------- */
  A.accessReqs = function () {
    if (!A.state.accessReqs) A.state.accessReqs = [];
    return A.state.accessReqs;
  };
  A.accessNormTime = function (v) {
    let s = String(v || '').trim().replace('T', ' ');
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) s += ':00';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += ' 00:00:00';
    return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s : '';
  };
  /* 可申请对象：主管本人不在会话内、默认范围够不着（跨部门）、会话里有本部门下属参与的非群聊 */
  A.accessEligible = function (cid, uid) {
    if (A.roleKey(uid) !== 'manager') return false;
    if (A.isGroup(cid)) return false;
    if (A.memberRec(cid, uid)) return false;
    if (A.deptScopeOK(cid, uid)) return false;
    const me = A.user(uid) || {};
    const desc = A.descendants(uid);
    const ms = A.membersOf(cid);
    const mine = ms.some(function (m) { return desc.indexOf(m.uid) >= 0 && (A.user(m.uid) || {}).dept === me.dept; });
    const other = ms.some(function (m) { return (A.user(m.uid) || {}).dept !== me.dept; });
    if (!(mine && other)) return false;
    return !!A.accessApprover(cid, uid); // 没有可受理的对方部门负责人 → 不列入可申请候选
  };
  /* 审批人：会话里「非申请人部门」参与者所在部门的负责人（管理人员且没有上级）；按组织数据推导，不写死账号 */
  A.accessApprover = function (cid, uid) {
    const me = A.user(uid) || {};
    const otherDepts = {};
    A.membersOf(cid).forEach(function (m) {
      const d = (A.user(m.uid) || {}).dept;
      if (d && d !== me.dept) otherDepts[d] = 1;
    });
    const cands = Object.keys(A.users).filter(function (k) {
      const u = A.users[k];
      return k !== uid && u.role === '管理人员' && !u.leader && otherDepts[u.dept] && A.accountActive(k);
    }).sort();
    return cands[0] || '';
  };
  /* 生效状态：approved 还要看有没有被撤销、有没有到期 */
  A.accessState = function (r) {
    if (!r) return '';
    if (r.status === 'approved') {
      if (r.revokedAt) return 'revoked';
      if (r.expiredAt) return 'expired';
      if (r.expiresAt && r.expiresAt <= A.nowStr()) return 'expired';
    }
    return r.status;
  };
  /* 当前生效的授权窗口（只读，且只在窗口内） */
  A.accessGrants = function (uid, cid) {
    return A.accessReqs().filter(function (r) {
      return r.by === uid && r.cid === cid && A.accessState(r) === 'approved';
    }).map(function (r) { return { id: r.id, from: r.from || '', to: r.to || '' }; });
  };
  A.accessSubmit = function (o) {
    o = o || {};
    const uid = o.uid || A.state.uid;
    const cid = o.cid || '';
    const from = A.accessNormTime(o.from), to = A.accessNormTime(o.to);
    const purpose = String(o.purpose || '').trim();
    if (!A.accessEligible(cid, uid)) return { ok: false, msg: '该会话不在可申请范围：只能是跨部门、且有本部门下属参与的私聊' };
    if (!purpose) return { ok: false, msg: '先写清查阅用途' };
    if (!from || !to) return { ok: false, msg: '时间窗起止要写成 2026-11-03 11:05 这样的格式' };
    if (to < from) return { ok: false, msg: '时间窗结束不能早于开始' };
    const approver = A.accessApprover(cid, uid);
    if (!approver) return { ok: false, msg: '找不到该部门的审批负责人，不能提交' };
    const list = A.accessReqs();
    const dup = list.filter(function (r) {
      return r.by === uid && r.cid === cid && r.from === from && r.to === to && (r.status === 'pending' || A.accessState(r) === 'approved');
    })[0];
    if (dup) return { ok: false, msg: '同样的申请已在处理中：' + dup.id };
    const r = {
      id: A.nextId('AR-', list), cid: cid, by: uid, purpose: purpose, from: from, to: to,
      approver: approver, status: 'pending', createdAt: A.nowStr(), decidedAt: '', note: '',
      revokedAt: '', expiredAt: '', expiresAt: ''
    };
    list.push(r);
    A.audit('申请跨部门查阅', A.convTitle(cid) + ' · 窗口 ' + from + ' ~ ' + to + ' · 用途：' + purpose + ' → 审批人 ' + A.name(approver));
    return { ok: true, req: r };
  };
  A.accessDecide = function (id, ok, note) {
    const uid = A.state.uid;
    const r = A.accessReqs().filter(function (x) { return x.id === id; })[0];
    if (!r) return { ok: false, msg: '申请不存在' };
    if (r.approver !== uid) return { ok: false, msg: '只有指定审批人（' + A.name(r.approver) + '）能处理这条申请' };
    if (A.accessState(r) !== 'pending') return { ok: false, msg: '这条申请已处理过，不能重复处理' };
    r.status = ok ? 'approved' : 'rejected';
    r.decidedAt = A.nowStr();
    r.decidedBy = uid;
    r.note = String(note || '');
    A.audit(ok ? '批准跨部门查阅' : '拒绝跨部门查阅', r.id + ' · ' + A.convTitle(r.cid) + ' · 窗口 ' + r.from + ' ~ ' + r.to + ' · 申请人 ' + A.name(r.by));
    return { ok: true, req: r };
  };
  A.accessRevoke = function (id) {
    const uid = A.state.uid;
    const r = A.accessReqs().filter(function (x) { return x.id === id; })[0];
    if (!r) return { ok: false, msg: '申请不存在' };
    if (r.by !== uid && r.approver !== uid) return { ok: false, msg: '只有申请人或审批人能撤销' };
    const st = A.accessState(r);
    if (st !== 'approved' && st !== 'pending') return { ok: false, msg: '当前状态不能撤销：' + st };
    r.status = 'revoked';
    r.revokedAt = A.nowStr();
    A.audit('撤销跨部门查阅', r.id + ' · ' + A.convTitle(r.cid) + ' · 原窗口 ' + r.from + ' ~ ' + r.to);
    return { ok: true, req: r };
  };
  A.accessExpire = function (id) {
    // 模拟到期：不等真实时间到点，直接把这条授权标成到期
    const r = A.accessReqs().filter(function (x) { return x.id === id; })[0];
    if (!r) return { ok: false, msg: '申请不存在' };
    if (A.accessState(r) !== 'approved') return { ok: false, msg: '只有生效中的授权能模拟到期' };
    r.status = 'approved';
    r.expiredAt = A.nowStr();
    r.expiresAt = A.nowStr();
    A.audit('模拟授权到期', r.id + ' · ' + A.convTitle(r.cid));
    return { ok: true, req: r };
  };
  A.accessStatusLabel = function (st) {
    return ({ pending: '待审批', approved: '已批准 · 生效中', rejected: '已拒绝', revoked: '已撤销', expired: '已到期' })[st] || st;
  };

  /* ---------------- 消息读写 ---------------- */
  const msgCache = {};
  A.msgs = function (cid) {
    if (msgCache[cid]) return msgCache[cid];
    const list = (A.seedByCid[cid] || []).slice();
    A.state.localMsgs.forEach(function (m) { if (m.cid === cid) list.push(m); });
    list.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : (a.mid < b.mid ? -1 : 1); });
    msgCache[cid] = list;
    return list;
  };
  A.msg = function (mid) {
    if (A.seedByMid[mid]) return A.seedByMid[mid];
    for (let i = 0; i < A.state.localMsgs.length; i++) if (A.state.localMsgs[i].mid === mid) return A.state.localMsgs[i];
    return null;
  };
  A.isRecalled = function (mid) { return !!A.state.sim.recalled[mid]; };

  /* 按当前身份过滤可读消息（成员时段 + 时点 + 撤回） */
  A.visibleMsgs = function (uid, cid, opts) {
    opts = opts || {};
    const asOf = opts.asOf || '';
    const rec = A.memberRec(cid, uid);
    const mgr = A.managerOnly(cid, uid);
    const grants = (!mgr && !rec) ? A.accessGrants(uid, cid) : null;
    const sim = A.state.sim || {};
    let scope = [];
    if (mgr) {
      const desc = A.descendants(uid);
      scope = A.membersOf(cid).filter(function (m) {
        if (m.uid !== uid && desc.indexOf(m.uid) < 0) return false;
        if (!A.accountActive(m.uid)) return false;
        if (sim.revoked && sim.revoked[m.uid + '|' + cid]) return false;
        if (sim.left && sim.left[cid + '|' + m.uid]) return false;
        return true;
      });
    }
    const out = [];
    A.msgs(cid).forEach(function (m) {
      if (asOf && m.time > asOf) return;
      if (mgr) {
        // 主管读到的是「下属在群时段内」的消息，不因授权而多看他退群/入群前后的内容
        if (!scope.some(function (x) { return A.isMemberAt(cid, x.uid, m.time); })) return;
      } else if (rec) {
        if (rec.joined && m.time < rec.joined) return;
        if (rec.left && m.time >= rec.left) return;
      } else if (grants && grants.length) {
        // 跨部门授权只覆盖批准的窗口：窗口外一条都不返回
        if (!grants.some(function (g) { return (!g.from || m.time >= g.from) && (!g.to || m.time <= g.to); })) return;
      } else {
        return; // 没有任何授权（含撤销、到期之后）→ 一条都不返回
      }
      if (A.isRecalled(m.mid)) return;
      out.push(m);
    });
    return out;
  };

  /* 权限变化后逐条重新核权：旧答案、报告快照里的受限内容不再保留 */
  A.msgVisibleTo = function (uid, mid) {
    const m = A.msg(mid);
    if (!m) return false;
    if (!A.canReadCid(m.cid, uid)) return false;
    return A.visibleMsgs(uid, m.cid).some(function (x) { return x.mid === mid; });
  };
  A.reportMids = function (r) {
    if (r && r.mids) return r.mids;
    return (String((r && r.md) || '').match(/MA\d{6}/g) || []);
  };
  A.recheckAll = function () {
    const s = A.state;
    if (!s) return 0;
    const cache = {};
    const vis = function (uid, cid) {
      const k = uid + '|' + cid;
      if (!cache[k]) cache[k] = new Set(A.visibleMsgs(uid, cid).map(function (m) { return m.mid; }));
      return cache[k];
    };
    const gone = function (uid, mid) {
      const m = A.msg(mid);
      if (!m) return true;
      if (!A.canReadCid(m.cid, uid)) return true;
      return !vis(uid, m.cid).has(mid);
    };
    let k = 0;
    (s.traces || []).forEach(function (tr) {
      if (tr.redacted) return;
      const bad = (tr.refs || []).filter(function (mid) { return gone(tr.uid, mid); });
      if (!bad.length) return;
      tr.redacted = true; tr.redactedAt = A.nowStr();
      tr.answer = '受限内容已移除：原回答依据的 ' + bad.join('、') + ' 已不在当前授权范围（撤销、到期或换号后逐条重新核权）。请重新提问。';
      tr.refs = []; tr.missing = []; tr.tools = [];
      tr.steps = [{ name: '权限复核', status: 'fail', result: '证据已不在授权范围', detail: '撤销/到期后重新核权，旧答案不再展示', ms: 0 }];
      k++;
    });
    (s.reports || []).forEach(function (r) {
      if (r.redacted) return;
      const bad = A.reportMids(r).filter(function (mid) { return gone(r.uid, mid); });
      if (!bad.length) return;
      r.redacted = true; r.redactedAt = A.nowStr(); r.mids = []; r.md = '';
      k++;
    });
    return k;
  };

  A.addMsg = function (o) {
    A.state.counters.msg = (A.state.counters.msg || 10000) + 1;
    const mid = o.mid || ('MA' + String(A.state.counters.msg).padStart(6, '0'));
    const m = {
      mid: mid, cid: o.cid, uid: o.uid, time: o.time || A.nowStr(), text: o.text,
      at: o.at || '', reply: o.reply || '', local: true,
      kind: o.kind || 'chat', threadId: o.threadId || '', status: o.status || 'sent'
    };
    A.state.localMsgs.push(m);
    delete msgCache[o.cid];
    return m;
  };

  /* ---------------- 问题记录（thread） ---------------- */
  A.thread = function (id) {
    for (let i = 0; i < A.state.threads.length; i++) if (A.state.threads[i].id === id) return A.state.threads[i];
    return null;
  };
  A.threadsOf = function (eventId) {
    return A.state.threads.filter(function (t) { return t.eventId === eventId; });
  };
  A.STATUS_LABEL = {
    unclaimed: '待认领', open: '待回复', replied: '已回复 · 待确认', confirmed: '已确认收到',
    resolved: '已解决', reopened: '重新处理中', partial: '部分恢复 · 待验证'
  };
  A.STATUS_TONE = {
    unclaimed: 'warn', open: 'info', replied: 'primary', confirmed: 'info',
    resolved: 'ok', reopened: 'danger', partial: 'warn'
  };
  A.addThread = function (o) {
    A.state.counters.thread = (A.state.counters.thread || 200) + 1;
    const t = Object.assign({
      id: 'Q-' + A.state.counters.thread, eventId: '', title: '', question: '', askedBy: '', askedAt: A.nowStr(),
      cid: '', anchorMid: '', assignee: '', status: 'open', kind: '咨询', dept: '', topic: '', resolvedAt: '',
      replies: [], sources: [], notes: [], reopen: 0, verify: '', seeded: false
    }, o);
    A.state.threads.push(t);
    return t;
  };

  /* ---------------- 审计 ---------------- */
  A.audit = function (act, detail, extra) {
    A.state.audit.unshift(Object.assign({ at: A.nowStr(), uid: A.state.uid, act: act, detail: detail || '', req: '' }, extra || {}));
    if (A.state.audit.length > 400) A.state.audit.length = 400;
    A.save();
  };

  /* ---------------- 事件定义（教学切片） ---------------- */
  A.EVENTS = [
    {
      id: 'YS-1102', title: '高新区产业园三条专线中断', state: '待复测', dept: '传输维护中心',
      background: '高新区产业园三条专线同时中断，园区三家企业先后反馈。09:33 赵强安排黄博到现场核查。',
      impact: '园区三家企业访问总部业务中断；故障实际起始时间无依据，留空。',
      conclusion: '现场 11:19 反馈接续完成并交监控侧验证。截至 11:19，尚无三条专线逐条复测结论。',
      next: '收集三条专线各自的复测结果，再逐家确认客户能否访问总部。',
      update: {
        need: 'MA000814', state: '已复测·待回访',
        conclusion: '11:19 现场接续完成并交监控验证；11:28 监控侧确认三条专线均通过复测（跨群 C001）；11:35 客户经理分头回访（跨群 C006）；11-05 13:09 两家已确认，最后一家联系人出差待联络。',
        next: '跟进最后一家客户回访，确认能否访问总部；回访完成后由提问人确认关闭。'
      },
      sims: [{ k: 'all-ok', label: '模拟：三条均正常' }, { k: 'two-ok-one-bad', label: '模拟：两条正常、一条仍异常' }],
      points: [
        { mid: 'MA000586', time: '11-03 09:33', who: '赵强', act: '派黄博到产业园核查三条专线共同段', kind: '安排' },
        { mid: 'MA000593', time: '11-03 09:36', who: '张涛', act: '三条同时断，先查共用线路段，避免分头重复排查', kind: '判断' },
        { mid: 'MA000660', time: '11-03 10:08', who: '黄博', act: '接续盒进水、共同段受损，需要重新接续', kind: '发现' },
        { mid: 'MA000718', time: '11-03 10:33', who: '陈晨', act: '结合园区路由与竣工图核对共用纤芯（建议，未执行）', kind: '建议' },
        { mid: 'MA000803', time: '11-03 11:19', who: '黄博', act: '接续完成，交监控侧逐条验证', kind: '交接' },
        { mid: 'MA000814', time: '11-03 11:28', who: '王磊', act: '监控侧确认三条专线均通过复测（跨群 C001）', kind: '证据' },
        { mid: 'MA000819', time: '11-03 11:35', who: '李敏', act: '安排客户经理分头回访（跨群 C006）', kind: '安排' },
        { mid: 'MA001751', time: '11-05 13:09', who: '赵敏', act: '两家已确认，最后一家联系人出差待联络', kind: '结果' }
      ]
    },
    {
      id: 'YS-1105', title: '新城两所高校晚高峰视频卡顿', state: '待复测', dept: '网络监控中心',
      background: '新城两所高校晚高峰视频卡顿，涉及六个小区扇区。',
      impact: '两所高校 19:00–21:00 晚高峰体验下降。',
      conclusion: '11-13 17:00 王磊反馈已调整六个扇区负载分配，计划当晚复测。',
      next: '分别收集两所高校晚高峰复测结果，反馈到原群。',
      sims: [{ k: 'one-ok-one-bad', label: '模拟：甲校正常、乙校仍卡顿' }],
      points: [
        { mid: 'MA003945', time: '11-11 10:15', who: '张涛', act: '记录两所高校晚高峰视频卡顿，涉及六个小区扇区', kind: '发现' },
        { mid: 'MA004021', time: '11-11 12:58', who: '黄博', act: '最担心校园流量', kind: '判断' },
        { mid: 'MA004023', time: '11-11 12:59', who: '张涛', act: '建议先比较晚自习前后', kind: '建议' },
        { mid: 'MA004401', time: '11-12 11:00', who: '陈晨', act: '对照近七天数据，异常集中在 19 至 21 点', kind: '证据' },
        { mid: 'MA004838', time: '11-13 17:00', who: '王磊', act: '调整六个扇区负载分配，今晚复测', kind: '处理' }
      ]
    },
    {
      id: 'RW-1130', title: '光模块及备件库存盘点差异', state: '待核对', dept: '传输维护中心',
      background: '光模块及备件盘点：台账 48 只，库内实点 45 只。',
      impact: '账实差异 3 只，涉及备件领用与台账准确性。',
      conclusion: '11-13 16:24 徐杰要求先核实车载箱实际情况再动台账。11-14 周明上传签收单与送检凭证，11-15 14:45 核对完成。',
      next: '按核对结果更新台账，保留签收单与送检凭证。',
      update: {
        need: 'MA005289', state: '已核对',
        conclusion: '11-11 账面 48 只、库内 45 只；黄博说明两只随抢修车、一只送检（MA004493）；11-14 10:25 周明上传签收单与送检凭证（MA004955）；11-15 14:45 徐杰确认核对完成：总量 48 只，可直接领用 45 只。',
        next: '按「总量 48、可直接领用 45」口径更新台账，保留签收单与送检凭证。'
      },
      points: [
        { mid: 'MA003951', time: '11-11 10:30', who: '徐杰', act: '台账 48 只，库内实点 45 只', kind: '发现' },
        { mid: 'MA004110', time: '11-11 16:26', who: '黄博', act: '准备先翻借用记录', kind: '判断' },
        { mid: 'MA004493', time: '11-12 15:10', who: '黄博', act: '两只在抢修车上，另有一只送检', kind: '证据' },
        { mid: 'MA004820', time: '11-13 16:22', who: '黄博', act: '车载箱出入库凭证要不要跟资源同步', kind: '提问' },
        { mid: 'MA004821', time: '11-13 16:24', who: '徐杰', act: '先核实车载箱实际情况再动台账', kind: '交接' },
        { mid: 'MA004955', time: '11-14 10:25', who: '周明', act: '上传车载备件签收单和送检凭证', kind: '证据' },
        { mid: 'MA005289', time: '11-15 14:45', who: '徐杰', act: '核对完成：账面总量 48 只，可直接领用 45 只', kind: '结果' }
      ]
    }
  ];
  A.event = function (id) {
    for (let i = 0; i < A.EVENTS.length; i++) if (A.EVENTS[i].id === id) return A.EVENTS[i];
    return null;
  };

  /* 事件卡按「当前身份可读 + 当前时点」重算：跨群证据并入后，状态与结论跟着更新 */
;
  /* 模拟分支：只存在本机，不写回种子样本；可一键还原 */
  A.branchText = function (evId) {
    const b = (A.state.branches || {})[evId];
    if (!b) return '';
    if (b === 'all-ok') return '三条专线复测全部通过，客户回访已完成两家。';
    if (b === 'two-ok-one-bad') return '两条专线复测通过，第三条仍有丢包未通过，需继续排查。';
    if (b === 'one-ok-one-bad') return '甲校晚高峰恢复正常，乙校 19–21 点仍卡顿。';
    return '';
  };

  /* ---------------- 教学种子：问题记录 ---------------- */
  A.seedThreads = function () {
    const T = [
      { id: 'Q-101', eventId: 'YS-1102', title: '三条专线复测是否完成', question: '客户在等，三条都复测了吗？', askedBy: 'U011', askedAt: '2026-11-03 11:19:00', cid: 'C004', anchorMid: 'MA000803', assignee: 'U008', status: 'open', kind: '故障', dept: '传输维护中心', topic: '复测结果确认', replies: [], notes: [], sources: [{ cid: 'C004', anchorMid: 'MA000803', label: '原群 · 传输维护协同群' }, { cid: 'C001', anchorMid: 'MA000814', label: '监控侧 · 网络故障应急处置群' }, { cid: 'C006', anchorMid: 'MA000819', label: '回访 · 政企客户服务保障群' }] },
      { id: 'Q-102', eventId: 'YS-1105', title: '两所高校晚高峰复测结果', question: '两所高校晚高峰复测结果出来了吗？', askedBy: 'U011', askedAt: '2026-11-13 17:10:00', cid: 'C001', anchorMid: 'MA004838', assignee: 'U005', status: 'resolved', kind: '故障', dept: '网络监控中心', topic: '复测结果确认', resolvedAt: '2026-12-22 10:00:00', replies: [{ mid: 'MA004838', uid: 'U005', time: '2026-11-13 17:00:00', text: '已调整六个扇区负载分配，今晚复测' }], notes: [{ at: '2026-12-22 10:00:00', uid: 'U008', text: '两校晚高峰复测通过，已反馈原群', kind: 'result' }], verify: '12-22 复测记录：两校 19–21 点视频卡顿消失', sources: [{ cid: 'C001', anchorMid: 'MA004838', label: '原群 · 网络故障应急处置群' }] },
      { id: 'Q-103', eventId: 'RW-1130', title: '车载备件凭证与台账能否更新', question: '车载箱凭证核实了吗，现在能改台账吗？', askedBy: 'U012', askedAt: '2026-11-13 16:25:00', cid: 'C004', anchorMid: 'MA004821', assignee: 'U011', status: 'replied', kind: '资源', dept: '传输维护中心', topic: '台账与凭证核对', replies: [{ mid: 'MA004955', uid: 'U010', time: '2026-11-14 10:25:00', text: 'RW-1130，已上传车载备件签收单和送检凭证' }], notes: [], sources: [{ cid: 'C004', anchorMid: 'MA004821', label: '原群 · 传输维护协同群' }, { cid: 'C004', anchorMid: 'MA004955', label: '凭证 · 传输维护协同群' }] },
      { id: 'Q-104', eventId: '', title: '客户联系人谁方便联系', question: '客户服务，客户联系人那边谁方便联系，想再问一下沟通顺序', askedBy: 'U007', askedAt: '2026-11-01 14:32:55', cid: 'C006', anchorMid: 'MA000189', assignee: '', status: 'unclaimed', kind: '咨询', dept: '政企客户部', topic: '客户回访安排', replies: [], notes: [], sources: [{ cid: 'C006', anchorMid: 'MA000189', label: '原群 · 政企客户服务保障群' }] },
      { id: 'Q-105', eventId: '', title: '监控日报与明细条数不一致', question: '监控日报汇总和明细差了十几条，是不是刷新时点不同？', askedBy: 'U011', askedAt: '2026-12-18 09:12:00', cid: 'C004', anchorMid: 'MA000803', assignee: 'U008', status: 'replied', kind: '咨询', dept: '传输维护中心', topic: '日报口径核对', replies: [{ mid: '', uid: 'U008', time: '2026-12-18 09:40:00', text: '先比对截止时刻，可能是刷新造成的偏差，还没同一时点复核' }], notes: [], sources: [{ cid: 'C004', anchorMid: 'MA000803', label: '原群 · 传输维护协同群' }] },
      { id: 'Q-106', eventId: '', title: '政企专线开通进度', question: '临港那三条政企专线开通到哪一步了？', askedBy: 'U017', askedAt: '2026-12-18 14:20:00', cid: 'C006', anchorMid: 'MA000819', assignee: 'U018', status: 'resolved', kind: '咨询', dept: '政企客户部', topic: '开通进度查询', resolvedAt: '2026-12-19 11:05:00', replies: [{ mid: '', uid: 'U018', time: '2026-12-18 15:00:00', text: '三条已开通两条，第三条等客户机房具备条件' }], notes: [{ at: '2026-12-19 11:05:00', uid: 'U017', text: '客户确认收到，已结案', kind: 'result' }], verify: '客户确认', sources: [{ cid: 'C006', anchorMid: 'MA000819', label: '原群 · 政企客户服务保障群' }] },
      { id: 'Q-107', eventId: '', title: '光缆割接窗口确认', question: '本周割接窗口定在几点，需要通知客户吗？', askedBy: 'U010', askedAt: '2026-12-19 08:40:00', cid: 'C004', anchorMid: 'MA000660', assignee: 'U010', status: 'resolved', kind: '故障', dept: '传输维护中心', topic: '割接窗口确认', resolvedAt: '2026-12-20 09:30:00', replies: [{ mid: '', uid: 'U010', time: '2026-12-19 09:20:00', text: '窗口定在 12-20 00:30–04:00，已通知客户经理' }], notes: [{ at: '2026-12-20 09:30:00', uid: 'U010', text: '割接完成，业务正常', kind: 'result' }], verify: '割接后业务正常', sources: [{ cid: 'C004', anchorMid: 'MA000660', label: '原群 · 传输维护协同群' }] },
      { id: 'Q-108', eventId: '', title: '滨江小区掉线是否同一光猫', question: '滨江三个小区掉线，是不是同一批光猫反复拨号？', askedBy: 'U006', askedAt: '2026-12-20 08:15:00', cid: 'C001', anchorMid: 'MA000001', assignee: 'U006', status: 'resolved', kind: '故障', dept: '网络监控中心', topic: '掉线原因核实', resolvedAt: '2026-12-21 16:20:00', replies: [{ mid: '', uid: 'U006', time: '2026-12-20 09:00:00', text: '是同一户光猫反复拨号被重复计数，去重后约 300 户' }], notes: [{ at: '2026-12-21 16:20:00', uid: 'U006', text: '光猫复位后不再反复拨号', kind: 'result' }], verify: '复位后 24 小时无重复拨号', sources: [{ cid: 'C001', anchorMid: 'MA000001', label: '原群 · 网络故障应急处置群' }] },
      { id: 'Q-109', eventId: '', title: '备件盘点差异（12月）', question: '12 月备件盘点又差了两只，随车还是送检？', askedBy: 'U011', askedAt: '2026-12-22 15:30:00', cid: 'C004', anchorMid: 'MA004821', assignee: 'U012', status: 'open', kind: '资源', dept: '传输维护中心', topic: '台账与凭证核对', replies: [], notes: [], sources: [{ cid: 'C004', anchorMid: 'MA004821', label: '原群 · 传输维护协同群' }] },
      { id: 'Q-110', eventId: '', title: '客户回访未接通', question: '第三家客户回访一直没接通，先记待联络吗？', askedBy: 'U018', askedAt: '2026-12-23 10:05:00', cid: 'C006', anchorMid: 'MA001751', assignee: 'U017', status: 'replied', kind: '咨询', dept: '政企客户部', topic: '客户回访安排', replies: [{ mid: '', uid: 'U017', time: '2026-12-23 10:30:00', text: '先记待联络，不能用另外两家的结果代替' }], notes: [], sources: [{ cid: 'C006', anchorMid: 'MA001751', label: '原群 · 政企客户服务保障群' }] },
      { id: 'Q-111', eventId: 'YS-1105', title: '晚高峰复测结果', question: '今晚复测有结果了吗？', askedBy: 'U008', askedAt: '2026-12-24 20:10:00', cid: 'C001', anchorMid: 'MA004838', assignee: 'U008', status: 'open', kind: '故障', dept: '网络监控中心', topic: '复测结果确认', replies: [], notes: [], sources: [{ cid: 'C001', anchorMid: 'MA004838', label: '原群 · 网络故障应急处置群' }] },
      { id: 'Q-112', eventId: '', title: '政企专线二次中断', question: '临港专线又断了，是不是上次割接没做好？', askedBy: 'U017', askedAt: '2026-12-21 09:10:00', cid: 'C006', anchorMid: 'MA000819', assignee: 'U011', status: 'reopened', kind: '故障', dept: '政企客户部', topic: '开通进度查询', reopen: 1, replies: [{ mid: '', uid: 'U011', time: '2026-12-21 10:00:00', text: '已到现场，先查光功率' }], notes: [], sources: [{ cid: 'C006', anchorMid: 'MA000819', label: '原群 · 政企客户服务保障群' }] },
      { id: 'Q-113', eventId: '', title: '视频会议专线抖动', question: '视频会议专线晚间抖动，是链路还是终端？', askedBy: 'U006', askedAt: '2026-12-15 09:00:00', cid: 'C001', anchorMid: 'MA000814', assignee: 'U008', status: 'resolved', kind: '故障', dept: '网络监控中心', topic: '复测结果确认', resolvedAt: '2026-12-16 15:10:00', replies: [{ mid: '', uid: 'U008', time: '2026-12-15 10:20:00', text: '先看链路时延，终端侧让客户换有线再试一次' }], notes: [{ at: '2026-12-16 15:10:00', uid: 'U006', text: '换有线后抖动消失，链路正常', kind: 'result' }], verify: '有线复测 30 分钟无抖动', sources: [{ cid: 'C001', anchorMid: 'MA000814', label: '原群 · 网络故障应急处置群' }] },
      { id: 'Q-114', eventId: '', title: '监控大屏数据延迟', question: '大屏上的告警比实际晚了十分钟，取数是哪个时点？', askedBy: 'U007', askedAt: '2026-12-17 14:00:00', cid: 'C001', anchorMid: 'MA004401', assignee: 'U008', status: 'reopened', kind: '故障', dept: '网络监控中心', topic: '日报口径核对', reopen: 1, replies: [{ mid: '', uid: 'U008', time: '2026-12-17 15:00:00', text: '大屏取的是 5 分钟前的快照，不是实时值' }], notes: [{ at: '2026-12-18 09:00:00', uid: 'U007', text: '改口径后仍有延迟，重新打开', kind: 'reopen' }], sources: [{ cid: 'C001', anchorMid: 'MA004401', label: '原群 · 网络故障应急处置群' }] }
    ];
    return T;
  };

  /* ---------------- 教学种子：技能、审计 ---------------- */
  A.seedSkills = function () {
    return [
      { id: 'SK-1', name: '生成交接摘要', owner: 'U008', scope: 'dept', scopeDept: '网络监控中心', status: 'on', review: '已通过', uses: 6, at: '2026-12-15 10:00:00', desc: '按事件汇总已做事项、未决问题、下一步和应反馈给谁，只引用调用者有权查看的消息。', tpl: '按事件 {event} 汇总：已做事项、未决问题、下一步、应反馈给谁' },
      { id: 'SK-2', name: '客户回访说明', owner: 'U017', scope: 'dept', scopeDept: '政企客户部', status: 'on', review: '已通过', uses: 4, at: '2026-12-16 15:20:00', desc: '把内部进展改写成可以对客户说明的一句话，不承诺恢复时间。', tpl: '把 {event} 的进展改写成一句可对客户说明的话，不承诺时间' },
      { id: 'SK-3', name: '复测缺口检查', owner: 'U002', scope: 'all', scopeDept: '', status: 'on', review: '待审核', uses: 2, at: '2026-12-18 09:00:00', desc: '逐条列出事件中仍缺的验证结果与对应责任人。', tpl: '列出 {event} 仍缺的验证结果和责任人' }
    ];
  };
  A.seedAudit = function () {
    return [
      { at: '2026-12-22 10:00:00', uid: 'U008', act: '确认解决', detail: 'Q-102 两所高校晚高峰复测通过', req: '' },
      { at: '2026-12-21 16:20:00', uid: 'U006', act: '确认解决', detail: 'Q-108 滨江小区掉线已复位', req: '' },
      { at: '2026-12-20 09:30:00', uid: 'U010', act: '确认解决', detail: 'Q-107 光缆割接完成', req: '' },
      { at: '2026-12-19 11:05:00', uid: 'U017', act: '确认解决', detail: 'Q-106 政企专线开通进度已确认', req: '' },
      { at: '2026-12-18 09:40:00', uid: 'U008', act: '回复', detail: 'Q-105 监控日报口径：先比对截止时刻', req: '' }
    ];
  };

  /* ---------------- 请求号（检索 / 助手 / 看板 引擎见 fusion-engine.js） ---------------- */
  A.nextReq = function () {
    A.state.counters.req = (A.state.counters.req || 0) + 1;
    return 'RQ-' + A.today().replace(/-/g, '') + '-' + String(A.state.counters.req).padStart(3, '0');
  };

  /* ---------------- 会话创建（私聊 / 会商） ---------------- */
  A.ensureDM = function (a, b) {
    const cid = 'DM-' + [a, b].sort().join('-');
    if (!A.state.localConvs[cid] && !A.convs[cid]) {
      A.state.localConvs[cid] = { cid: cid, name: '', type: 2, members: [a, b], local: true, createdAt: A.nowStr() };
      A.save();
    }
    return cid;
  };
  A.ensureConsult = function (thread, members) {
    const cid = 'CNS-' + thread.id;
    if (!A.state.localConvs[cid]) {
      A.state.localConvs[cid] = {
        cid: cid, name: '会商 · ' + thread.title, type: 3, members: members, local: true,
        createdAt: A.nowStr(), consultOf: thread.id
      };
      A.save();
    }
    return cid;
  };

  /* ---------------- 我的待处理工单（模拟种子，个人清单；不是完整工单系统） ----------------
   * 只有一张「个人待处理清单」：不做新建工单、不做审批流、不做关闭工单。
   * 字段：assignee 责任人 / status open=待处理、done=已办结 / srcMids 来源消息（须当前身份可读）
   * 判定一律走通用规则（责任人 + 状态 + 可读性），不针对问句或消息编号写死答案。
   * 工单只影响这张清单，不改事件状态与结论（A.eventView 只读 A.EVENTS 与消息，不读 orders）。
   */
  A.ORDERS_NOTE = '模拟工单（种子数据，仅本机演示）：只用于演示「我还有哪些工单要处理」，不代表真实派单或考核。';
  A.seedOrders = function () {
    return [
      /* ① 张涛（U008 · 网络监控中心）待处理：YS-1102 复测反馈，来源 MA000803 / MA000814（他都能读） */
      {
        id: 'ORD-1102-01', eventId: 'YS-1102', title: '三条专线复测反馈：逐条复测结论',
        assignee: 'U008', status: 'open',
        doneWhat: '现场已接续完成，并交监控侧验证（MA000803）',
        owed: '三条专线逐条复测结论（缺一条都不算办完）',
        srcMids: ['MA000803', 'MA000814'],
        updatedAt: '2026-11-03 11:28:00', sim: true
      },
      /* ② 张涛（U008）已办结：晚高峰复测结果回填，来源 MA004838 */
      {
        id: 'ORD-1105-01', eventId: 'YS-1105', title: '两所高校晚高峰复测结果回填',
        assignee: 'U008', status: 'done',
        doneWhat: '已在原群回填两校晚高峰复测结果',
        owed: '',
        srcMids: ['MA004838'],
        updatedAt: '2026-12-22 10:00:00', doneAt: '2026-12-22 10:00:00', doneBy: 'U008', sim: true
      },
      /* ③ 黄博（U011 · 传输维护中心）待处理：备件盘点差异按核对结果更新台账，来源 MA004493 / MA004955 */
      {
        id: 'ORD-1130-01', eventId: 'RW-1130', title: '备件盘点差异：按核对结果更新台账',
        assignee: 'U011', status: 'open',
        doneWhat: '已说明两只随抢修车、一只送检（MA004493）',
        owed: '按「总量 48、可直接领用 45」口径更新台账，并留存签收单与送检凭证',
        srcMids: ['MA004493', 'MA004955'],
        updatedAt: '2026-11-14 10:25:00', sim: true
      },
      /* ④ 只在消息里被 @ 过一次、但责任人不是张涛：MA001416 由徐杰（U012）@张涛 问进场条件 */
      {
        id: 'ORD-1102-02', eventId: 'YS-1102', title: '共同段起点进场条件同步口径',
        assignee: 'U012', status: 'open',
        doneWhat: '已在传输维护协同群问过共同段起点进场条件（MA001416）',
        owed: '把进场条件与资源侧的同步口径确认下来',
        srcMids: ['MA001416'],
        updatedAt: '2026-11-04 14:41:27', sim: true
      },
      /* ⑤ 责任人是张涛、状态待处理，但来源 MA001751 在 C006（张涛读不到）→ 当前身份无权，不列入清单 */
      {
        id: 'ORD-1102-03', eventId: 'YS-1102', title: '客户回访：最后一家联系人待联络跟进',
        assignee: 'U008', status: 'open',
        doneWhat: '已按群里的说法记录为「待联络」',
        owed: '最后一家客户回访确认能否访问总部',
        srcMids: ['MA001751'],
        updatedAt: '2026-11-05 13:09:20', sim: true
      }
    ];
  };

  /* 取一条工单（含已办结） */
  A.order = function (id) {
    const hit = (A.state.orders || []).filter(function (o) { return o.id === id; });
    return hit.length ? hit[0] : null;
  };

  /* 工单来源消息里「当前身份真的读得到」的那些（读不到的消息不列出来，也不拿它当依据） */
  A.orderSrc = function (o, uid) {
    uid = uid || A.state.uid;
    const out = [];
    ((o && o.srcMids) || []).forEach(function (mid) {
      const m = A.msg(mid);
      if (!m) return;
      if (!A.canReadCid(m.cid, uid)) return;
      if (A.msgVisibleTo && !A.msgVisibleTo(uid, mid)) return;
      if (out.indexOf(mid) < 0) out.push(mid);
    });
    return out;
  };

  /* 我的待处理工单：责任人＝本人 且 状态＝待处理 且 来源在当前身份可读范围内。
   * 不含 A.state.todos 里个人勾选的日常待办（那是另一回事，仍留在工作台问题卡片的「加入我的待办」）。 */
  A.myOrders = function (uid) {
    uid = uid || A.state.uid;
    const out = [];
    (A.state.orders || []).forEach(function (o) {
      if (o.assignee !== uid) return;
      if (o.status !== 'open') return;
      const srcs = A.orderSrc(o, uid);
      if (!srcs.length) return;
      const m0 = A.msg(srcs[0]);
      const ev = o.eventId ? A.event(o.eventId) : null;
      out.push({
        id: o.id, eventId: o.eventId || '', eventTitle: ev ? ev.title : '',
        title: o.title, status: o.status, assignee: o.assignee,
        doneWhat: o.doneWhat || '', owed: o.owed || '',
        updatedAt: o.updatedAt || (m0 ? m0.time : ''),
        srcs: srcs, cid: m0 ? m0.cid : '', mid: srcs[0] || '', sim: !!o.sim
      });
    });
    out.sort(function (a, b) { return a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : (a.id < b.id ? -1 : 1); });
    return out;
  };

  /* 无结果时要说清「当前范围」，不能说「没有问题」 */
  A.ordersScope = function (uid) {
    uid = uid || A.state.uid;
    const u = A.user(uid);
    return A.name(uid) + ' · ' + (u.dept || '');
  };
  A.ordersEmptyText = function (uid) {
    return '当前身份（' + A.ordersScope(uid) + '）范围内没有待你处理的工单。';
  };
  A.ordersRuleText = function (uid) {
    return '统计口径：责任人＝' + A.name(uid) + '（本人）· 状态＝待处理 · 来源消息在当前身份可读范围内（模拟工单种子数据）。';
  };

  /* 清单文案（工作台区块与助手「工单清单」共用同一个 A.myOrders(uid)，条目/状态/欠办项天然一致） */
  A.myOrdersAnswer = function (uid, list) {
    uid = uid || A.state.uid;
    const ords = list || A.myOrders(uid);
    let t = A.ordersRuleText(uid) + '\n';
    if (!ords.length) {
      return t + A.ordersEmptyText(uid) + '\n' +
        '说明：个人勾选的日常待办（加入我的待办）不计入工单清单，仍在工作台问题卡片里；已办结、别人负责、当前身份读不到来源的工单也不列。';
    }
    t += '待你处理的工单 ' + ords.length + ' 条：\n';
    t += ords.map(function (o) {
      return '· ' + o.id + ' ｜ ' + o.eventId + ' ' + o.eventTitle + ' ｜ ' + o.title + '\n' +
        '  状态：待处理 ｜ 责任人：' + A.name(o.assignee) + '\n' +
        '  已做什么：' + o.doneWhat + '\n' +
        '  本人还欠：' + o.owed + '\n' +
        '  何时更新：' + (o.updatedAt || '—') + '（来源 ' + o.srcs.join(' / ') + '）\n' +
        '  定位原文：' + o.cid + ' / ' + o.mid;
    }).join('\n');
    t += '\n说明：这是个人待处理清单（模拟工单），不含个人勾选的日常待办；已办结、别人负责、当前身份读不到来源的工单不列。';
    return t;
  };

  /* 模拟动作 1：变更责任人（写审计 + 落盘 + 重渲染） */
  A.orderAssign = function (id, uid) {
    const o = A.order(id);
    if (!o) return { ok: false, msg: '没有这条工单：' + id };
    const to = uid || '';
    if (!A.users[to]) return { ok: false, msg: '找不到账号：' + to };
    if (o.assignee === to) return { ok: true, msg: '责任人本来就是 ' + A.name(to) + '（模拟）', order: o };
    const from = o.assignee;
    o.assignee = to;
    o.assignAt = A.nowStr();
    o.assignBy = A.state.uid;
    A.audit('变更工单责任人（模拟）', o.id + ' ' + o.title + '：' + A.name(from) + ' → ' + A.name(to));
    A.save();
    if (A.render) A.render();
    return { ok: true, msg: o.id + ' 责任人已改为 ' + A.name(to) + '（模拟）', order: o };
  };

  /* 模拟动作 2：责任人本人完成自己的动作（只把这条工单置为已办结，不动事件状态与结论） */
  A.orderComplete = function (id, uid) {
    const o = A.order(id);
    if (!o) return { ok: false, msg: '没有这条工单：' + id };
    const who = uid || A.state.uid;
    if (o.status === 'done') return { ok: false, msg: o.id + ' 已办结，不重复办' };
    if (o.assignee !== who) return { ok: false, msg: '只有责任人本人能完成本人动作：' + o.id + ' 的责任人是 ' + A.name(o.assignee) };
    o.status = 'done';
    o.doneBy = who;
    o.doneAt = A.nowStr();
    A.audit('完成工单本人动作（模拟）', o.id + ' ' + o.title);
    A.save();
    if (A.render) A.render();
    return { ok: true, msg: o.id + ' 已由 ' + A.name(who) + ' 办结（模拟）', order: o };
  };

  /* 模拟动作可转给的候选人：能读来源的在岗业务人员（同部门优先） */
  A.orderAssignCands = function (o, uid) {
    uid = uid || A.state.uid;
    const out = [];
    Object.keys(A.users).forEach(function (k) {
      if (k === uid) return;
      const rk = A.roleKey(k);
      if (rk !== 'ops' && rk !== 'frontline') return;
      if (!A.orderSrc(o, k).length) return;
      out.push(k);
    });
    out.sort(function (a, b) {
      const da = A.users[a].dept === A.users[uid].dept ? 0 : 1;
      const db = A.users[b].dept === A.users[uid].dept ? 0 : 1;
      return da - db || (a < b ? -1 : 1);
    });
    return out.slice(0, 2);
  };

  /* ---------------- 工单草稿（按群反馈补单 · 模拟） ----------------
   * 只在已有工单上补一份草稿：不新建工单、不走审批流、不关闭工单、不发任何消息（不调用 A.addMsg）。
   * 抽取走通用规则：只看「当前身份可读 + 在当前提取范围内 + 当前时点之前」的消息；
   * 每个字段都带来源 mid，没依据就留空 / 待核实；同一主题出现相反说法时两边都列、标待核实，不选边。
   */
  A.ORDER_DRAFT_FIELDS = [
    { key: 'progress', label: '进展', hint: '原文里「接续 / 施工已完成」类说法' },
    { key: 'retest', label: '复测结论', hint: '原文里「复测 + 结论」类说法（相反说法就标待核实）' },
    { key: 'next', label: '下一步', hint: '原文里写明的下一步动作' },
    { key: 'owner', label: '责任人', hint: '原文里写明由谁负责 / 接手；没依据就留空' },
    { key: 'time', label: '时间', hint: '进展 / 复测等有依据字段里最新那条原文的时间' }
  ];
  A.ORDER_DRAFT_NOTE = '模拟工单草稿（本机演示）：只读当前身份可读、当前时点之前的消息，逐字段带来源 mid；没有依据的字段留空 / 待核实，不猜；确认只把新增字段补进工单，不改工单状态、不发任何消息、不新建工单。';
  A.ORDER_CLOSE_HINT = '客户回访未完成 → 不能关闭工单';
  A.ORDER_CLOSE_HINT2 = '技术复测通过 ≠ 客户回访完成；群里说「关闭工单」也不算办结 —— 工单状态只由本人动作改。';

  A.orderDraftKey = function (oid, uid) { return 'order|' + (uid || A.state.uid) + '|' + oid; };
  A.orderDraftGet = function (oid, uid) {
    const d = (A.state.drafts || {})[A.orderDraftKey(oid, uid)];
    return (d && typeof d === 'object') ? d : null;
  };
  /* 可选的提取范围＝当前身份真的读得到的会话（读不到的不列，也不拿它当依据） */
  A.orderDraftScopeAll = function (uid) {
    uid = uid || A.state.uid;
    return Array.from(A.cids(uid).read).sort();
  };
  /* 主题词：从事件标题 + 工单标题里取二字词，用来把范围内无关消息挡在外面（通用规则，不写死消息号） */
  A.orderDraftTerms = function (o) {
    const ev = o.eventId ? A.event(o.eventId) : null;
    const src = ((ev ? ev.title : '') + ' ' + (o.title || '')).replace(/[，。；：、（）()·\s]/g, '');
    const stop = { '中断': 1, '反馈': 1, '结论': 1, '复测': 1, '逐条': 1, '处理': 1, '结果': 1, '跟进': 1, '同步': 1, '口径': 1, '确认': 1, '回填': 1, '条线': 1, '线路': 1, '更新': 1, '核实': 1 };
    const out = [];
    for (let i = 0; i + 2 <= src.length; i++) {
      const g = src.substr(i, 2);
      if (!/^[\u4e00-\u9fa5]{2}$/.test(g)) continue;
      if (stop[g]) continue;
      if (out.indexOf(g) < 0) out.push(g);
    }
    return out;
  };

  /* 抽取：返回 { fields, sources, conflicts, visit, pool, scope, terms }
   * scope 只保留当前身份可读的会话；asOf 之前（含当刻）才看得到；超出范围 / 时点之后的消息一律不进候选池 */
  A.orderDraftExtract = function (oid, uid, scope, asOf) {
    const o = A.order(oid);
    const uid2 = uid || A.state.uid;
    const out = { oid: oid, uid: uid2, asOf: String(asOf || ''), scope: [], fields: {}, sources: [], conflicts: [], visit: [], terms: [], pool: 0 };
    if (!o) return out;
    const rd = A.cids(uid2).read;
    const sc = (Array.isArray(scope) ? scope : []).filter(function (cid) { return rd.has(cid); }).sort();
    out.scope = sc.slice();
    const terms = A.orderDraftTerms(o);
    out.terms = terms;
    const asof = String(asOf || '');
    const pool = [], seen = {};
    const push = function (m) {
      if (!m || !m.cid) return;
      if (!rd.has(m.cid)) return;
      if (sc.indexOf(m.cid) < 0) return;
      if (asof && m.time > asof) return;
      if (seen[m.mid]) return;
      seen[m.mid] = 1; pool.push(m);
    };
    /* ① 工单自己的来源消息（仍要过范围与时点） */
    A.orderSrc(o, uid2).forEach(function (mid) { push(A.msg(mid)); });
    /* ② 范围内、时点前、命中主题词的会话消息（含任意新增消息） */
    sc.forEach(function (cid) {
      A.visibleMsgs(uid2, cid, { asOf: asof }).forEach(function (m) {
        const t = String(m.text || '');
        if (!terms.some(function (k) { return t.indexOf(k) >= 0; })) return;
        push(m);
      });
    });
    pool.sort(function (a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : (a.mid < b.mid ? -1 : 1); });
    out.pool = pool.length;

    const names = Object.keys(A.users).map(function (k) { return A.users[k].name; }).filter(Boolean);
    const cands = { progress: [], retest: [], next: [], owner: [] };
    /* 进展说的人：取命中片段所在那一行里最近的「XX反馈」真实账号名（过程稿汇总也能对上人），否则取发送者 */
    const actorOf = function (m, idx) {
      const t = String(m.text || '');
      const i = (typeof idx === 'number' && idx >= 0) ? idx : 0;
      const ls = t.lastIndexOf('\n', i) + 1;
      const seg = t.slice(ls, i + 1);
      const re0 = /([\u4e00-\u9fa5]{2,3})反馈/g;
      let mm0, hit = '';
      while ((mm0 = re0.exec(seg))) { if (names.indexOf(mm0[1]) >= 0) hit = mm0[1]; }
      if (hit) return hit;
      return A.name(m.uid);
    };
    pool.forEach(function (m) {
      const t = String(m.text || '');
      /* 进展：接续 / 熔接 / 割接类「已完成」的说法 */
      const pm = /(接续|熔接|跳接|割接)[^，。；]{0,4}(完成|完|结束)|已接续|接续完/.exec(t);
      if (pm) {
        cands.progress.push({ val: actorOf(m, pm.index) + '已完成接续' + (/监控/.test(t) ? '并交监控验证' : ''), m: m, pol: 'pos' });
      }
      /* 复测结论：必须同时出现「复测」与结论词；先判否定，避免把「未通过」当成通过 */
      if (/复测/.test(t)) {
        const neg = /未通过|不通过|没通过|仍未|仍有丢包|丢包|失败|未恢复|还没/.test(t);
        const pos = /通过/.test(t.replace(/未通过|不通过|没通过/g, ''));
        if (neg || pos) {
          const three = /三条|3\s*条/.test(t);
          const val = (neg && pos) ? '待核实（同一条原文里两种说法）'
            : neg ? ((three ? '三条' : '') + '复测未通过')
              : ((three ? '三条' : '') + '已通过复测');
          cands.retest.push({ val: val, m: m, pol: (neg && pos) ? 'mix' : (neg ? 'neg' : 'pos') });
        }
      }
      /* 下一步：原文里写明的动作（等…确认 / 交…验证 / 下一步… / 待…核实） */
      const nm = /(等[^，。；]{0,10}(确认|验证|回访|复测)|交[^，。；]{0,6}(验证|确认|复测)|下一步[^，。；]{0,20}|接下来[^，。；]{0,20}|还需[^，。；]{0,20}|待[^，。；]{0,10}(确认|核实|回访))/.exec(t);
      if (nm) cands.next.push({ val: nm[1].replace(/\s+/g, ''), m: m, pol: 'pos' });
      /* 责任人：原文里写明「谁负责 / 谁接手 / 谁对接」，且名字是真实账号名 */
      const re = /([\u4e00-\u9fa5]{2,3})(?:负责|接手|对接)/g;
      let mm2;
      while ((mm2 = re.exec(t))) {
        if (names.indexOf(mm2[1]) < 0) continue;
        cands.owner.push({ val: mm2[1], m: m, pol: 'pos' });
      }
    });

    /* 取「支持原文最多」的说法；一样多时取最新的（不按消息号写死） */
    const pick = function (list) {
      const byVal = {};
      list.forEach(function (c) { (byVal[c.val] = byVal[c.val] || []).push(c); });
      const vals = Object.keys(byVal);
      if (!vals.length) return null;
      vals.sort(function (a, b) {
        const n = byVal[b].length - byVal[a].length;
        if (n) return n;
        const ta = byVal[a][byVal[a].length - 1].m.time, tb = byVal[b][byVal[b].length - 1].m.time;
        return ta < tb ? 1 : ta > tb ? -1 : 0;
      });
      return byVal[vals[0]];
    };
    const labelOf = function (k) {
      const f = A.ORDER_DRAFT_FIELDS.filter(function (x) { return x.key === k; })[0];
      return f ? f.label : k;
    };
    const apply = function (key) {
      const list = cands[key];
      const f = { key: key, label: labelOf(key), value: '', mids: [], state: 'empty', text: '', note: '' };
      if (!list.length) return f;
      const pols = {};
      list.forEach(function (c) { pols[c.pol] = 1; });
      const mids = [];
      list.forEach(function (c) { if (mids.indexOf(c.m.mid) < 0) mids.push(c.m.mid); });
      f.mids = mids;
      const win = pick(list);
      f.text = String(win[win.length - 1].m.text || '').replace(/\s+/g, ' ').slice(0, 120);
      if ((pols.pos && pols.neg) || pols.mix) {
        f.state = 'conflict';
        f.value = '待核实（同一主题出现相反说法，不选边）';
        return f;
      }
      f.state = 'ok';
      f.value = win[0].val;
      return f;
    };
    const fields = {};
    ['progress', 'retest', 'next', 'owner'].forEach(function (k) { fields[k] = apply(k); });
    /* 时间：取有依据字段里最新那条原文的时间（跟着进展 / 复测走，不拿无关消息充数）；没有依据就留空 */
    fields.time = { key: 'time', label: labelOf('time'), value: '', mids: [], state: 'empty', text: '', note: '' };
    const baseKey = ['progress', 'retest', 'next', 'owner'].filter(function (k) { return fields[k] && fields[k].mids && fields[k].mids.length; })[0];
    let lastMid = '';
    ['progress', 'retest', 'next', 'owner'].forEach(function (k) {
      (fields[k].mids || []).forEach(function (mid) {
        const m0 = A.msg(mid);
        if (!m0) return;
        if (!lastMid) { lastMid = mid; return; }
        const m1 = A.msg(lastMid);
        if (!m1 || m0.time > m1.time) lastMid = mid;
      });
    });
    if (baseKey && lastMid) {
      const lm = A.msg(lastMid);
      if (lm) {
        fields.time.value = lm.time; fields.time.mids = [lm.mid]; fields.time.state = 'ok';
        fields.time.text = String(lm.text || '').replace(/\s+/g, ' ').slice(0, 120);
      }
    }
    out.fields = fields;

    out.sources = pool.map(function (m) {
      return { mid: m.mid, cid: m.cid, uid: m.uid, name: A.name(m.uid), time: m.time, text: String(m.text || '').replace(/\s+/g, ' ').slice(0, 140) };
    });
    out.conflicts = [];
    ['progress', 'retest', 'next', 'owner'].forEach(function (k) {
      if (fields[k].state !== 'conflict') return;
      out.conflicts.push({
        field: k, label: fields[k].label, mids: fields[k].mids.slice(),
        sides: cands[k].map(function (c) {
          return { mid: c.m.mid, cid: c.m.cid, pol: c.pol, val: c.val, name: A.name(c.m.uid), time: c.m.time, text: String(c.m.text || '').replace(/\s+/g, ' ').slice(0, 100) };
        })
      });
    });
    /* 回访线索：只记录原文，不当成回访结论（回访是否完成只认本人确认） */
    out.visit = pool.filter(function (m) { return /回访/.test(String(m.text || '')); }).map(function (m) {
      return { mid: m.mid, cid: m.cid, name: A.name(m.uid), time: m.time, text: String(m.text || '').replace(/\s+/g, ' ').slice(0, 100) };
    });
    return out;
  };

  /* 生成 / 更新草稿：人工备注、人工填写、已确认字段都从旧草稿里带过来，不覆盖 */
  A.orderDraftBuild = function (oid, uid, scope, asOf) {
    uid = uid || A.state.uid;
    const o = A.order(oid);
    if (!o) return null;
    const old = A.orderDraftGet(oid, uid) || {};
    const sc = Array.isArray(scope) ? scope : A.orderDraftScopeAll(uid);
    const ex = A.orderDraftExtract(oid, uid, sc, asOf != null ? String(asOf || '') : String(A.state.asOf || ''));
    let prev = null;
    if (old.fields) {
      const values = {};
      Object.keys(old.fields).forEach(function (k) { values[k] = (old.fields[k] || {}).value || ''; });
      prev = { at: old.at || '', asOf: old.asOf || '', scope: (old.scope || []).slice(), values: values };
    }
    const d = {
      oid: oid, uid: uid, at: A.nowStr(), asOf: ex.asOf, scope: ex.scope.slice(),
      fields: ex.fields, sources: ex.sources, conflicts: ex.conflicts, visit: ex.visit, pool: ex.pool, terms: ex.terms,
      note: old.note || '',      /* 人工备注：重新提取 / 重新生成都不覆盖 */
      manual: old.manual || {},  /* 人工填写：同上 */
      merged: old.merged || {},  /* 已确认字段：只补不改 */
      prev: prev, sim: true, open: true
    };
    if (d.manual && d.manual.owner) {
      d.fields.owner = { key: 'owner', label: '责任人', value: String(d.manual.owner), mids: [], state: 'manual', text: '', note: '人工填写（不来自群消息；重新提取不覆盖）' };
    }
    A.state.drafts = A.state.drafts || {};
    A.state.drafts[A.orderDraftKey(oid, uid)] = d;
    return d;
  };

  /* 只确认新增字段：已确认字段（哪怕群里有新说法）与人工备注、人工填写都不覆盖；工单状态不变 */
  A.orderDraftConfirm = function (oid, uid) {
    uid = uid || A.state.uid;
    const o = A.order(oid);
    const d = A.orderDraftGet(oid, uid);
    if (!o) return { ok: false, msg: '没有这条工单：' + oid };
    if (!d) return { ok: false, msg: '还没有草稿：先点「按群反馈补单（模拟）」' };
    d.merged = d.merged || {};
    const added = [], kept = [];
    A.ORDER_DRAFT_FIELDS.forEach(function (f) {
      const cur = (d.fields || {})[f.key] || {};
      if (d.merged[f.key]) { kept.push(f.key); return; }   /* 已确认字段不覆盖 */
      if (!cur.value) return;                              /* 没依据的空字段不写进工单 */
      d.merged[f.key] = { value: cur.value, mids: (cur.mids || []).slice(), state: cur.state, at: A.nowStr(), by: uid };
      added.push(f.key);
    });
    o.draft = o.draft || {};
    A.ORDER_DRAFT_FIELDS.forEach(function (f) { if (d.merged[f.key]) o.draft[f.key] = d.merged[f.key].value; });
    o.draftAt = A.nowStr(); o.draftBy = uid;
    A.audit('按群反馈补单（模拟）', o.id + ' 确认新增字段：' + (added.length ? added.join('/') : '无') + '；已确认字段与人工备注保持不变；工单状态仍为待处理');
    A.save();
    if (A.render) A.render();
    return {
      ok: true, added: added, kept: kept,
      msg: added.length ? ('已把新增字段补进工单：' + added.join('、') + '（模拟；不改工单状态）') : '没有新增字段，工单未变（已确认字段与人工备注保持不变）'
    };
  };

  /* 取消草稿：只清掉草稿本身，工单记录与聊天消息都不动 */
  A.orderDraftCancel = function (oid, uid) {
    uid = uid || A.state.uid;
    const k = A.orderDraftKey(oid, uid);
    const had = !!A.orderDraftGet(oid, uid);
    if (A.state.drafts) delete A.state.drafts[k];
    A.audit('取消工单草稿（模拟）', (oid || '') + (had ? ' 草稿已清空（工单与消息均未改动）' : ' 本来就没有草稿'));
    A.save();
    if (A.render) A.render();
    return { ok: true, msg: had ? '草稿已取消（工单与聊天消息都没动）' : '本来就没有草稿' };
  };

  /* 助手「工单补单」答复：与工作台草稿同一套抽取函数 A.orderDraftExtract */
  A.orderDraftAnswer = function (uid, oid, scope, asOf) {
    uid = uid || A.state.uid;
    const o = oid ? A.order(oid) : (A.myOrders(uid)[0] || null);
    if (!o) return { text: A.ordersEmptyText(uid) + '（没有可补单的工单）', refs: [], missing: ['待你处理的工单'] };
    const d = A.orderDraftBuild(o.id, uid, scope, asOf);
    const ex = d;   /* 草稿里已带 fields / sources / conflicts / pool，不必再抽一次 */
    const f = d.fields;
    const fm = function (k) {
      const x = f[k] || {};
      if (!x.value) return '留空 / 待核实（范围内没有依据，待本人填写）';
      return x.value + '（来源 ' + (x.mids || []).join(' / ') + '）';
    };
    const refs = [];
    A.ORDER_DRAFT_FIELDS.forEach(function (x) { ((f[x.key] || {}).mids || []).forEach(function (m) { if (refs.indexOf(m) < 0) refs.push(m); }); });
    const scNames = d.scope.length ? d.scope.join(' / ') : '（当前身份没有可读会话）';
    let t = '按群反馈补单（模拟草稿，不发送任何消息、不新建工单）：' + o.id + ' ｜ ' + (o.eventId || '') + ' ' + (o.eventTitle || '') + ' ｜ ' + o.title + '\n';
    t += '提取范围：' + scNames + '（只列当前身份可读的会话）· 时点 ' + (d.asOf || '最新') + ' · 命中相关原文 ' + ex.pool + ' 条\n';
    t += A.ORDER_DRAFT_FIELDS.map(function (x) { return '· ' + x.label + '：' + fm(x.key); }).join('\n') + '\n';
    if (ex.conflicts.length) {
      t += '矛盾（待核实，不选边）：' + ex.conflicts.map(function (c) {
        return c.label + ' — ' + c.sides.map(function (s) { return s.mid + '「' + s.text + '」'; }).join(' vs ');
      }).join('；') + '\n';
    } else t += '矛盾：范围内没有相反说法\n';
    t += '来源：' + (ex.sources.length ? ex.sources.map(function (s) { return s.mid + '（' + s.cid + ' · ' + s.name + ' · ' + s.time.slice(5, 16) + '）'; }).join('、') : '（无）') + '\n';
    t += A.ORDER_CLOSE_HINT + '：' + A.ORDER_CLOSE_HINT2 + '\n';
    t += '说明：' + A.ORDER_DRAFT_NOTE + ' 草稿已在工作台「我的待处理工单」的工单上展开，可改提取范围、写人工备注、只确认新增字段。';
    return { text: t, refs: refs, missing: [], oid: o.id, draft: d };
  };

  /* ---------------- 首次登录 ---------------- */
  A.boot();
})();
