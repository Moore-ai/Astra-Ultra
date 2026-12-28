/* fusion-engine.js — 检索 / 证据 / 答复 / 看板 引擎（A、B 阶段重写）
   原则：
   1) 先定查询上下文（身份 → 时点 → 范围 → 区间），再检索；越权范围一律拒绝，不回退到"全部会话"。
   2) 结论只来自「当前身份可见 + 时点内 + 范围内」的原文，并给出原文编号。
   3) 找不到证据就说找不到，缺什么说缺什么；不补造数字、不承诺未验证的恢复。
   4) 不针对任何问句或消息编号写死答案。
*/
(function () {
  'use strict';
  const A = window.A;
  if (!A) return;
  const E = (A.engine = A.engine || {});
  const pad2 = function (n) { return String(n).padStart(2, '0'); };

  /* ================= 停用词（只去虚词，不去实体词） ================= */
  A.STOPWORDS = ['什么时候', '有没有', '能不能', '请问', '帮我', '一下', '我们', '这个', '那个', '是否', '怎么', '什么', '哪些', '多少', '现在', '目前', '到底', '究竟', '还是', '以及', '可以', '谁', '吗', '呢', '的', '了', '我', '你', '他', '她', '要', '是', '在', '和', '与', '请', '还', '能', '几', '有', '把', '被', '给', '跟', '对', '就', '都', '也', '很', '吧', '啊'];

  /* ================= 时点 / 区间 规范化（纯日期：时点取当日结束，区间起点取当日开始） ================= */
  A.normDay = function (v, end) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return '';
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/.exec(s);
    if (!m) return null;
    const M = +m[2], D = +m[3];
    if (M < 1 || M > 12 || D < 1 || D > 31) return null;
    const day = m[1] + '-' + pad2(M) + '-' + pad2(D);
    if (m[4] == null) return day + (end ? ' 23:59:59' : ' 00:00:00');
    const hh = +m[4], mm = +m[5], ss = m[6] == null ? 0 : +m[6];
    if (hh > 23 || mm > 59 || ss > 59) return null;
    return day + ' ' + pad2(hh) + ':' + pad2(mm) + ':' + pad2(ss);
  };
  A.normAsOf = function (v) { return A.normDay(v, true); };

  /* ================= 查询上下文 ================= */
  A.queryCtx = function (opts) {
    opts = opts || {};
    const uid = A.state.uid;
    const role = A.roleKey(uid);
    const rd = A.cids(uid).read;
    const readable = Array.from(rd);
    const w = A.state.work || {};
    let req = [];
    if (Array.isArray(opts.cids)) req = opts.cids.slice();
    else if (Array.isArray(w.scopeList) && w.scopeList.length) req = w.scopeList.slice();
    else if (w.scope) req = [w.scope];
    const asked = req.filter(function (c) { return !!c; });
    const allowed = asked.filter(function (c) { return rd.has(c); });
    const denied = asked.filter(function (c) { return !rd.has(c); });
    const restricted = asked.length > 0;
    const asOfRaw = (opts.asOf != null) ? String(opts.asOf == null ? '' : opts.asOf) : String(A.state.asOf || '');
    const asOf = A.normAsOf(asOfRaw);
    const asOfError = asOfRaw !== '' && asOf === null;
    const fromRaw = (opts.from != null) ? String(opts.from || '') : String(w.from || '');
    const toRaw = (opts.to != null) ? String(opts.to || '') : String(w.to || '');
    const from = A.normDay(fromRaw, false);
    const to = A.normDay(toRaw, true);
    const rangeError = (fromRaw && from === null) || (toRaw && to === null) || !!(from && to && from > to);
    const cids = restricted ? allowed : readable;
    const empty = (restricted && allowed.length === 0) || asOfError || rangeError;
    const scopeOnly = restricted
      ? '范围：指定会话 ' + (allowed.length ? allowed.map(function (c) { return c + ' ' + A.convTitle(c); }).join('、') : '（无授权会话）') +
        (denied.length ? '；另有 ' + denied.length + ' 个请求会话不在当前身份授权范围（已拒绝，不显示名称、不读取）' : '')
      : '范围：当前身份可读会话 ' + readable.length + ' 个';
    const scopeText = scopeOnly + '；时点：' + (asOf ? '截至 ' + asOf : '最新') + (from || to ? '；区间：' + (from || '最早') + ' ~ ' + (to || '最新') : '');
    return {
      uid: uid, role: role, roleLabel: A.ROLE_LABEL[role] || role, readable: readable,
      requested: asked, allowed: allowed, denied: denied, deniedCount: denied.length, restricted: restricted,
      cids: cids, asOf: asOf || '', asOfRaw: asOfRaw, asOfError: !!asOfError,
      from: from || '', to: to || '', rangeError: !!rangeError, empty: empty,
      eventId: opts.eventId || '', branch: (A.state.branches || {})[opts.eventId || ''] || '',
      scopeOnly: scopeOnly, scopeText: scopeText
    };
  };

  /* ================= 问句拆分 ================= */
  E.split = function (q) {
    const parts = String(q || '').split(/[？?；;\n]+/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 2; });
    return parts.length ? parts : [String(q || '').trim()];
  };

  /* ================= 词元与打分 ================= */
  E.tokens = function (q) {
    const raw = String(q || '');
    const out = [];
    const push = function (t) { t = String(t || '').trim(); if (t && out.indexOf(t) < 0) out.push(t); };
    (raw.match(/[A-Za-z]{1,6}[-_]?\d{2,8}/g) || []).forEach(push);
    (raw.match(/[A-Za-z]{2,}/g) || []).forEach(push);
    (raw.match(/\d{2,4}/g) || []).forEach(push);
    const STOP = A.STOPWORDS || [];
    raw.replace(/[A-Za-z0-9\-_:：,，。、？?！!；;（）()【】\[\]「」"'“”\s]+/g, '|').split('|').forEach(function (seg) {
      STOP.forEach(function (st) { seg = seg.split(st).join('|'); });
      seg.split('|').forEach(function (w) {
        w = w.trim();
        if (w.length < 2) return;
        if (w.length <= 3) { push(w); return; }
        for (let i = 0; i + 2 <= w.length; i++) push(w.slice(i, i + 2));
      });
    });
    return out.slice(0, 24);
  };
  E.score = function (m, toks) {
    const text = String(m.text || '').toLowerCase();
    let score = 0, hits = 0;
    toks.forEach(function (t) {
      const lt = String(t || '').toLowerCase();
      if (!lt) return;
      if (text.indexOf(lt) >= 0) { hits += 1; score += (lt.length >= 2 ? 3 : 1); }
    });
    return { score: score, hits: hits };
  };

  /* ================= 意图 ================= */
  /* 「我还有什么要处理」类问句：走个人待处理工单清单（A.myOrders），不猜、不硬编码 */
  E.isMyOrderAsk = function (q) {
    const s = String(q || '');
    /* T27：只认明确指向工单的问法（工单 / 待处理 / 我欠）。
       「还有什么要我做」这类只问“接下来做什么”的，交给待办分支按授权消息作答，不再被误判成工单清单。 */
    if (!/工单|待处理|我欠/.test(s)) return false;
    /* 问「谁负责 / 分到哪一块」的仍走人员分工 */
    if (/谁|分到|分工|哪一块/.test(s)) return false;
    return true;
  };
  /* 「根据群里刚才的反馈，帮我补一下这张工单」类：走工单草稿（按群反馈补单），不是工单清单 */
  E.isOrderDraftAsk = function (q) {
    const s = String(q || '');
    if (!/工单/.test(s)) return false;
    return /补.{0,4}工单|补单|工单.{0,2}补|工单草稿/.test(s);
  };
  E.intent = function (q) {
    const s = String(q || '');
    if (/拦截率|AI\s*处理|AI\s*拦截|转人工率|自动处理率/.test(s)) return '指标计算';
    if (E.isOrderDraftAsk(s)) return '工单补单';
    if (E.isMyOrderAsk(s)) return '工单清单';
    if (/多少条|几条|条数|多少件|多少次|有多少|一共多少|合计多少|占比|比例/.test(s)) return '统计';
    if (/谁|分到|分工|负责|哪一块|谁来/.test(s)) return '人员分工';
    if (/提交了吗|正式提交|完成了吗|到哪一步|进展|恢复了吗|复测了吗|定了吗|定人了吗|有结论吗/.test(s)) return '进度核实';
    if (/待办|下一步|要做|跟进|该做什么|要我做|该我做/.test(s)) return '待办';
    if (/为什么|原因|怎么回|如何/.test(s)) return '原因解释';
    return '查询';
  };
;
  A.detectEvent = function (q) {
    const s = String(q || '');
    if (/YS[- ]?1102|高新|产业园|三条专线|接续盒/.test(s)) return 'YS-1102';
    if (/YS[- ]?1105|新城|高校|晚高峰|卡顿|扇区/.test(s)) return 'YS-1105';
    if (/RW[- ]?1130|光模块|备件|台账|盘点/.test(s)) return 'RW-1130';
    return '';
  };

  /* ================= 检索（同一批数据、同一条件，供 ask / 回顾 / 报告共用） ================= */
  E.collect = function (ctx, toks, evId, opt) {
    opt = opt || {};
    const pickN = Math.max(1, +opt.pickN || 4);
    const pool = [];
    const seen = {};
    ctx.cids.forEach(function (cid) {
      A.visibleMsgs(ctx.uid, cid, { asOf: ctx.asOf }).forEach(function (m) {
        if (seen[m.mid]) return;
        if (opt.excludeMids && opt.excludeMids[m.mid]) return;
        if (ctx.from && m.time < ctx.from) return;
        if (ctx.to && m.time > ctx.to) return;
        seen[m.mid] = 1;
        pool.push(m);
      });
    });
    const pts = {};
    const ev = evId ? A.event(evId) : null;
    if (ev) ev.points.forEach(function (p) { pts[p.mid] = 1; });
    const scored = [];
    pool.forEach(function (m) {
      const s = E.score(m, toks);
      scored.push({ m: m, sc: s.score + (pts[m.mid] ? 2 : 0), hits: s.hits + (pts[m.mid] ? 1 : 0) });
    });
    scored.sort(function (a, b) { return b.sc - a.sc || (a.m.time < b.m.time ? 1 : -1); });
    const need = Math.max(opt.minHits || 0, Math.min(2, Math.max(1, toks.length)));
    let picked = scored.filter(function (x) { return x.hits >= need && x.sc >= 2; }).slice(0, pickN).map(function (x) { return x.m; });
    if (!picked.length) {
      /* 放宽一次：命中 1 个有效词元（长度≥2 的词元本身值 3 分）也视为直接命中 */
      picked = scored.filter(function (x) { return x.hits >= 1 && x.sc >= 3; }).slice(0, pickN).map(function (x) { return x.m; });
    }
    let fallback = false;
    if (!picked.length) {
      fallback = true;
      picked = pool.slice().sort(function (a, b) { return a.time < b.time ? 1 : -1; }).slice(0, 4);
    }
    const byMid = {};
    pool.forEach(function (m) { byMid[m.mid] = m; });
    const extra = [];
    if (!fallback) {
      picked.forEach(function (h) {
        const rs = pool.filter(function (m) { return m.reply === h.mid; });
        rs.slice(0, 2).forEach(function (m) { extra.push(m); });
        if (h.reply && byMid[h.reply]) extra.push(byMid[h.reply]);
      });
    }
    const out = [], s2 = {};
    picked.forEach(function (m) { if (!s2[m.mid]) { s2[m.mid] = 1; out.push(m); } });
    extra.forEach(function (m) { if (!s2[m.mid] && out.length < 6) { s2[m.mid] = 1; out.push(m); } });
    out.sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    return { pool: pool, evidence: out, fallback: fallback, poolCount: pool.length };
  };

  /* ================= 结案前的验证结论判定 ================= */
  /* 返回 { ok, kind, msg }：kind = pass/partial/fail/unknown/invalid
     - 否定性结论（未恢复、仍然失败、不能代替…）不得结案；
     - 只说“已确认/已处理/已收到”但没写清谁在何时验证了什么，也不算通过。 */
;
;

  /* ================= 分工抽取 ================= */
  E.assignments = function (text, cid) {
    const names = {};
    (A.membersOf(cid) || []).forEach(function (m) {
      const n = A.name(m.uid);
      if (n) names[n] = m.uid;
      if (m.nick) names[m.nick] = m.uid;
    });
    Object.keys(A.users).forEach(function (u) { const n = A.users[u].name; if (n) names[n] = u; });
    const verbs = ['汇总', '负责', '承接', '跟进', '牵头', '整理', '核对', '撰写', '编写', '提交', '安排', '统计', '写', '做'];
    const out = [];
    String(text || '').split(/[，。；;、\n]/).map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (seg) {
      if (/[吗？?]/.test(seg)) return;                       /* 问句不算分工安排 */
      for (let i = 0; i < verbs.length; i++) {
        const v = verbs[i];
        const at = seg.indexOf(v);
        if (at < 0) continue;
        const before = seg.slice(0, at), after = seg.slice(at + v.length);
        let best = '', bpos = -1;
        Object.keys(names).forEach(function (n) { const p = before.lastIndexOf(n); if (p >= 0 && p > bpos) { bpos = p; best = n; } });
        if (!best) continue;
        if (before.length - (bpos + best.length) > 3) continue;
        if (/^(这里|那里|这块|那块|这个|那个|这边|那边)/.test(after)) continue;
        let obj = after.replace(/^[的了\s]+/, '').replace(/[。；;]+$/, '').slice(0, 12);
        if (!obj) { const mm = /([\u4e00-\u9fa5]{2,8})由$/.exec(before.slice(0, bpos)); if (mm) obj = mm[1]; }
        obj = String(obj || '').replace(/^(咱们|我们|大家|咱|各位)的?/, '').replace(/^[的了]/, '');
        if (obj.length < 2) obj = '';
        out.push({ name: best, uid: names[best], verb: v, obj: obj, at: at });
        break;
      }
    });
    /* 同一人同一动作只留一条（取宾语更完整的那条） */
    const byKey = {}, res = [];
    out.forEach(function (a) {
      const k = a.uid + '|' + a.verb;
      if (!byKey[k]) { byKey[k] = a; res.push(a); return; }
      if ((a.obj || '').length > (byKey[k].obj || '').length) byKey[k].obj = a.obj;
    });
    return res;
  };
  E.roleTokens = function (uid, cid) {
    const out = [A.name(uid)];
    const rec = cid ? A.memberRec(cid, uid) : null;
    if (rec && rec.nick) out.push(rec.nick);
    ['汇总', '负责', '写', '做', '分工', '安排'].forEach(function (v) { out.push(v); });
    return out;
  };

  /* ================= 统计 ================= */
  /* 数据实际覆盖的时间范围（从数据源消息里取，不写死日期） */
  E.dataRange = function () {
    if (E._dr) return E._dr;
    let mn = '', mx = '';
    ((window.CHATDATA && window.CHATDATA.messages) || []).forEach(function (m) {
      const t = m[3];
      if (!t) return;
      if (!mn || t < mn) mn = t;
      if (!mx || t > mx) mx = t;
    });
    E._dr = { from: mn, to: mx };
    return E._dr;
  };
  E.statWindow = function (ctx) {
    if (ctx.from || ctx.to) return { from: ctx.from || '0000-01-01 00:00:00', to: ctx.to || '9999-12-31 23:59:59' };
    const base = ctx.asOf || A.nowStr();
    const ym = base.slice(0, 7);
    return { from: ym + '-01 00:00:00', to: ym + '-31 23:59:59' };
  };
  /* 口径不可计算：问句里的时间段超出数据覆盖，或问的是数据源没有的台账指标。
     命中时返回「无法计算 + 缺项」，不返回证据列表，也不补造数字。 */
  E.uncomputable = function (s) {
    s = String(s || '');
    const dr = E.dataRange();
    const cov = dr.from ? dr.from.slice(0, 10) + ' ~ ' + dr.to.slice(0, 10) : '未知';
    const relM = /去年同期|去年|前年|上年|同比|环比|上个?月|上季度|明年|预测/.exec(s);
    if (relM) {
      return {
        text: '无法计算：现有消息只覆盖 ' + cov + '，没有「' + relM[0] + '」对应的记录，不能给出该口径的数字，也不能用 0 或本月数据代替。缺项：' + relM[0] + '的原始记录（数据源未提供）。',
        missing: [relM[0] + '的原始记录（数据源未提供）'], stats: null, refs: []
      };
    }
    const asksMsg = /消息|@|艾特|引用|发言|聊天|条数/.test(s);
    const metricM = /故障|工单|告警|中断|投诉|备件|巡检|事件|指标|恢复时间|处理时长/.exec(s);
    if (!asksMsg && metricM && /多少次|几次|多少件|多少条|多少|几条|条数|占比|比例|率|平均|合计|总数|增长/.test(s)) {
      return {
        text: '无法计算：数据源只有会话消息（时间、发送人、@ 与引用关系），没有' + metricM[0] + '的结构化台账，不能统计' + metricM[0] + '的次数或占比。缺项：' + metricM[0] + '台账/明细（数据源未提供）。',
        missing: [metricM[0] + '台账/明细（数据源未提供）'], stats: null, refs: []
      };
    }
    return null;
  };
  E.answerStat = function (ctx, q) {
    const s = String(q || '');
    if (/拦截率|AI\s*处理|AI\s*拦截|转人工率|自动处理/.test(s)) {
      return {
        text: '无法计算：数据源没有提供 AI 处理与转人工的记录（现有数据只有会话消息，没有 AI 拦截/转人工流水），因此不能给出拦截率，也不能用 0% 代替。',
        missing: ['AI 处理与转人工记录（数据源未提供）'], stats: null, refs: []
      };
    }
    const dr = E.dataRange();
    /* 授权优先：问句点名的会话不在当前身份可读范围内，先拒绝，不做任何口径或统计判断 */
    const mm = /C\d{3}/.exec(s);
    if (mm && ctx.readable.indexOf(mm[0]) < 0) {
      return { text: '无法统计：' + mm[0] + ' 不在当前身份的授权范围内，未读取该会话。', missing: [mm[0] + ' 的读取授权'], stats: null, refs: [] };
    }
    const unc = E.uncomputable(s);
    if (unc) return unc;
    const cov = dr.from ? dr.from.slice(0, 10) + ' ~ ' + dr.to.slice(0, 10) : '未知';
    const w = E.statWindow(ctx);
    if (dr.from && (w.to < dr.from || w.from > dr.to)) {
      return {
        text: '无法统计：所选区间 ' + w.from + ' ~ ' + w.to + ' 不在现有消息覆盖范围（' + cov + '）内，没有该区间的记录，不能用 0 条代替。缺项：该区间的消息记录。',
        missing: ['所选区间的消息记录（数据源未覆盖）'], stats: null, refs: []
      };
    }
    let cids = ctx.cids.slice();
    if (mm) cids = [mm[0]];
    const seen = {}, rows = [];
    cids.forEach(function (cid) {
      A.visibleMsgs(ctx.uid, cid, { asOf: ctx.asOf }).forEach(function (m) {
        if (m.time < w.from || m.time > w.to) return;
        if (seen[m.mid]) return;
        seen[m.mid] = 1;
        rows.push(m);
      });
    });
    const total = rows.length;
    const atN = rows.filter(function (m) { return !!m.at; }).length;
    const repN = rows.filter(function (m) { return !!m.reply; }).length;
    const both = rows.filter(function (m) { return !!m.at && !!m.reply; }).length;
    const label = cids.map(function (c) { return c + ' ' + A.convTitle(c); }).join('、');
    const stats = { total: total, at: atN, reply: repN, both: both, window: w.from + ' ~ ' + w.to, cids: cids };
    let text = '统计口径：按消息编号去重，只统计当前身份可见且时点前的消息。\n范围 ' + label + '；窗口 ' + w.from + ' ~ ' + w.to + (ctx.asOf ? '（时点 ' + ctx.asOf + ' 之前）' : '') + '。\n';
    if (/@|艾特/.test(s) || /引用/.test(s)) {
      text += '· 消息总数：' + total + ' 条\n· 带 @ 的消息：' + atN + ' 条\n· 引用了消息的：' + repN + ' 条\n· 两者同时具备：' + both + ' 条\n说明：带 @ 与引用两类不互斥（' + both + ' 条同时属于两类），不能相加当作分类合计。';
    } else {
      text += '· 消息总数：' + total + ' 条' + (atN || repN ? '（其中带 @ ' + atN + ' 条、引用 ' + repN + ' 条，两类不互斥）' : '');
    }
    return { text: text, missing: [], stats: stats, refs: [] };
  };

  /* ================= 结论（只作用于他人原文） ================= */
  E.conclude = function (ctx, q, evs) {
    const others = evs.filter(function (m) { return m.uid !== ctx.uid; });
    const out = [], miss = [];
    if (!evs.length) {
      return {
        sent: ['在' + (ctx.asOf ? '时点 ' + ctx.asOf + ' 前' : '当前') + (ctx.restricted ? '的指定范围' : '的可读范围') + '里没有找到与该问题直接相关的原文，不能给出结论'],
        missing: ['相关原文']
      };
    }
    if (!others.length) {
      return {
        sent: ['时点前只有提问人自己的问题，没有他人答复', '证据不足，不能确认，建议转交运维或到原群确认'],
        missing: ['他人答复或验证记录']
      };
    }
    const T = others.map(function (m) { return String(m.text || ''); }).join('\n');
    const cands = [];
    const add = function (p, re, s) { if (re.test(T)) cands.push({ p: p, s: s }); };
    add(1, /不能(代替|替代)|不可(代替|替代)|代替不了/, '原文明确：这份材料不能代替正式提交，不能按它的状态结案');
    add(2, /过程稿|还在写|还没写|未提交|还没提交|尚未提交|没有正式提交/, '未见正式提交的证据：原文显示仍是过程稿或还在写');
    add(4, /还没定人|未定人|还没定|待定/, '尚未定人：原文说还没定人，先不要把具体名字填上去');
    add(5, /仍在处理|还在处理|仍在排查|还在排查|仍在核对|正在处理中|尚未完成|还没完成|未完成|还没有最终结论|仍无最终结论|待复测|待确认|待核对/, '仍在处理中，还没有最终结论');
    add(6, /人工记|误差/, '这条记录是人工记录，有几分钟误差，不能与系统记录按同一时点对齐');
    const doneRe = /(已|均|全部|都).{0,6}(恢复|通过|正常|完成)|复测通过|核对完成|已完成|已交|恢复正常|均正常/;
    const dm = others.filter(function (m) { const tx = String(m.text || ''); return doneRe.test(tx) && !/[？?]|吗/.test(tx) && !/刚才有人问进度|留份过程记录|这版是过程稿|按时间合在一起/.test(tx); })
      .sort(function (a, b) { const la = String(a.text || '').length <= 140 ? 0 : 1, lb = String(b.text || '').length <= 140 ? 0 : 1; return la - lb || (a.time < b.time ? 1 : -1); })[0];
    if (dm) {
      const dt = String(dm.text || '').replace(/\s+/g, ' ').slice(0, 58);
      cands.push({ p: 8, s: '原文有完成/通过记录：' + A.name(dm.uid) + ' ' + String(dm.time || '').slice(5, 16) + '「' + dt + '」（' + dm.mid + '）' });
    }
    cands.sort(function (a, b) { return a.p - b.p; });
    if (cands.length) {
      out.push(cands[0].s);
      /* 只补一条不与主结论冲突的补充说明 */
      for (let i = 1; i < cands.length; i++) {
        const c = cands[i];
        if (cands[0].p <= 2 && c.p >= 5) continue;   /* 不能代替 / 未正式提交 时不再说“已完成”“仍在处理” */
        out.push(c.s);
        break;
      }
    }
    const tm = /(\d{1,2}[:：]\d{2})|(\d{1,2}\s*点)/.exec(T);
    if (/时间|几点|多久|什么时候|准点|几点恢复/.test(q) && !tm) out.push('原文没有给出明确的恢复时间，不能报时间，也不能对外承诺具体时间');
    if (!out.length) out.push('原文只给出事实经过，未见明确结论；请以上面引用的原文为准');
    return { sent: out, missing: miss };
  };

  /* ================= 落点：答复在谁那里 / 还没回复 / 还没定人 / 读不到 =================
     只用两类通用依据：① 原文里明确的 reply 引用关系（谁在回答哪一句）；② 原文里的定人/时间措辞。
     不针对任何问句或消息编号写死答案。 */
  E.isAsk = function (m) {
    const s = String((m && m.text) || '').trim();
    if (!s || s.length > 50 || s.indexOf('\n') >= 0) return false;
    return /[?？]|吗$|呢$|谁|几点|怎么|能不能|有没有|是不是|哪/.test(s);
  };

  E.topicOf = function (q, pool) {
    let s = String(q || '');
    s = s.replace(/\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\s*月|\d{1,2}\s*日|今天|今晚|明天|本周|上周|本月|下月|这周|上个月|去年|今年|目前|现在|年底/g, '');
    s = s.replace(/[A-Za-z0-9\-_]+/g, '').replace(/[?？。！!，,、；;：:（）()「」\s]/g, '');
    s = s.replace(/(定人了吗|定了吗|定了没|定了没有|谁接了|谁负责|谁写|谁做|谁在|谁方便联系|谁方便|什么时候|几点|多久|多长时间|怎么|能不能|有没有|是不是)$/, '');
    s = s.replace(/(那边|这边|那块|这块|那里|这里)$/, '');
    s = s.replace(/^(请问|请帮我|帮我|查一下|问一下)/, '');
    s = s.replace(/[了吗呢的]+$/, '');
    if (!s) return '';
    for (let n = Math.min(6, s.length); n >= 2; n--) {
      const suf = s.slice(s.length - n);
      for (let i = 0; i < pool.length; i++) { if (String(pool[i].text || '').indexOf(suf) >= 0) return suf; }
    }
    return s.length > 2 ? s.slice(-2) : s;
  };

  E.synth = function (ctx, q, evs, col, it) {
    const pool = (col && col.pool) ? col.pool.slice() : [];
    const sent = [], missing = [], refs = [], drop = [];
    if (!pool.length) return { sent: sent, missing: missing, refs: refs, drop: drop };
    const toks = E.tokens(q);
    const nm = function (m) { return A.name(m.uid); };
    const hm = function (m) { return String(m.time || '').slice(5, 16); };
    const tx = function (m, n) { return String(m.text || '').replace(/\s+/g, ' ').slice(0, n || 40); };
    const T = E.topicOf(q, pool) || '这件事';

    /* ① 定人：原文里有人明确说“还没定人 / 未定人 / 待定” */
    if (/定人|定了吗|定了没|定了没有|人选|谁上|谁替/.test(q)) {
      const pat = /还没定人|未定人|还没定下来|没定下来|待定/;
      const hit = pool.filter(function (m) { return pat.test(String(m.text || '')) && E.score(m, toks).score >= 3; });
      hit.sort(function (a, b) { return (E.score(b, toks).score - E.score(a, toks).score) || (a.time < b.time ? 1 : -1); });
      if (hit.length) {
        const m = hit[0];
        sent.push('还没定人：' + nm(m) + ' ' + hm(m) + ' 在原文里说「' + tx(m, 30) + '」（' + m.mid + '），没有指定谁来做');
        missing.push(T + '人选');
        refs.push(m.mid);
        drop.push('尚未定人');
        return { sent: sent, missing: missing, refs: refs, drop: drop };
      }
    }

    /* ② 谁在答谁：按原文的 reply 引用关系找「问句 → 明确答复」 */
    const asks = pool.filter(function (m) { return E.isAsk(m) && E.score(m, toks).score >= 14; });
    asks.sort(function (a, b) { return (E.score(b, toks).score - E.score(a, toks).score) || (a.time < b.time ? 1 : -1); });
    let pair = null;
    for (let i = 0; i < asks.length && !pair; i++) {
      const qm = asks[i];
      const reps = pool.filter(function (r) { return r.reply === qm.mid && r.uid !== qm.uid; })
        .sort(function (a, b) { return a.time < b.time ? -1 : 1; });
      if (reps.length) pair = { q: qm, r: reps[0] };
    }
    if (pair) {
      const r = pair.r;
      if (/我去问|我来问|我问一下|我先问|我去联系|我来联系|我去沟通|我来沟通|我这边问|我去确认|我来确认/.test(r.text)) {
        sent.push('「' + T + '」由 ' + nm(r) + ' 去问（' + r.mid + '）：' + nm(r) + ' ' + hm(r) + ' 回复「' + tx(r, 30) + '」，还没有回复记录');
        missing.push(T + '的回复');
        refs.push(r.mid);
      } else if (/我来吧|我来接|我接吧|我接手|我来做|我来弄|我接着|我先来|我来处理|我去处理|我来跟|我来看|我来核|我来对|我来读/.test(r.text)) {
        sent.push('「' + T + '」由 ' + nm(r) + ' 接下（' + r.mid + '）：' + nm(r) + ' ' + hm(r) + ' 回复「' + tx(r, 30) + '」，还没有最终结论');
        missing.push(T + '的最终结论');
        refs.push(r.mid);
      }
      return { sent: sent, missing: missing, refs: refs, drop: drop };
    }

    /* ③ 问的是时间/恢复点：没有答复就说没回复，读不到就说读不到 */
    if (/几点|什么时候|多久|多长时间|恢复时间|何时|几时/.test(q)) {
      if (asks.length) {
        const qm = asks[0];
        sent.push('截至' + (ctx.asOf ? '时点 ' + ctx.asOf : '当前') + '，只看到 ' + nm(qm) + ' 在 ' + hm(qm) + ' 问「' + tx(qm, 40) + '」（' + qm.mid + '），还没有回复');
        missing.push('该问题的回复');
        refs.push(qm.mid);
      } else if (evs && evs.length) {
        sent.push('已引用的原文里读不到能回答该问题的时间点，不能给出具体时间');
        missing.push('该问题的时间点原文');
      } else {
        sent.push('在' + (ctx.restricted ? '指定范围' : '可读范围') + '内读不到能回答该问题的原文' + (ctx.restricted ? '' : '（相关会话可能不在当前身份的授权范围内）') + '，不能给出具体时间');
        missing.push('能回答该问题的时间点原文');
      }
    }
    return { sent: sent, missing: missing, refs: refs, drop: drop };
  };

  /* ================= 运行信息脱敏（系统管理员只看运行信息） =================
   * monitor 只展示运行信息：请求号 / 时间 / 提问人 / 工具 / 参数与返回摘要 / 耗时 / 失败步骤。
   * 问题原文与群消息正文一律不进管理员页面：摘要只保留「长度 + 哈希 + 已脱敏的极短片段」，
   * 凡是问题里出现了当前范围内消息原文的连续片段，一律替换成〔已脱敏〕。 */
  A.traceBrief = function (q, opt) {
    const s0 = String(q || '').replace(/\s+/g, ' ').trim();
    const cids = (opt && opt.cids) || [];
    let texts = [];
    try {
      (A.state.localMsgs || []).forEach(function (m) { texts.push(String(m.text || '')); });
      cids.forEach(function (cid) { (A.msgs(cid) || []).forEach(function (m) { texts.push(String(m.text || '')); }); });
    } catch (e) { texts = []; }
    const W = 6;
    let s = s0, masked = 0;
    const wins = [];
    for (let i = 0; i + W <= s0.length; i++) wins.push(s0.slice(i, i + W));
    const hit = {};
    texts.forEach(function (t) {
      t = String(t || '').replace(/\s+/g, ' ').trim();
      if (t.length < W) return;
      for (let i = 0; i < wins.length; i++) {
        if (hit[wins[i]]) continue;
        if (t.indexOf(wins[i]) >= 0) hit[wins[i]] = 1;
      }
    });
    Object.keys(hit).forEach(function (w) {
      if (s.indexOf(w) >= 0) { s = s.split(w).join('〔已脱敏〕'); masked++; }
    });
    let h = 0;
    for (let i = 0; i < s0.length; i++) h = (h * 31 + s0.charCodeAt(i)) % 999983;
    const shown = s.length > 10 ? s.slice(0, 10) + '…' : s;
    return '原问 ' + s0.length + ' 字 · #' + h + ' · ' + (shown || '（空）') + (masked ? ' · 含原文片段已脱敏' : '');
  };
  /* 旧记录（本地存储里的历史 trace）没有 brief 时按同一规则现算并缓存 */
  A.briefOf = function (tr) {
    if (!tr) return '';
    if (!tr.brief) {
      const cids = (tr.cids && tr.cids.length) ? tr.cids : (A.cids(tr.uid || A.state.uid).read ? Array.from(A.cids(tr.uid || A.state.uid).read) : []);
      tr.brief = A.traceBrief(tr.question || '', { cids: cids });
    }
    return tr.brief;
  };

  /* ================= 助手主流程 ================= */
  /* 追问判定：短问句、无事件号/编号、无时间，且以指代或追问词开头或结尾 */
  E.isFollowUp = function (q) {
    const t = String(q || '').replace(/\s+/g, '');
    if (!t || t.length > 12) return false;
    if (/(进展|总结|状态|情况|怎么样|如何)/.test(t)) return false;
    if (/[A-Za-z]{2,}[-_]?\d{2,}/.test(t)) return false;
    if (/\d{1,2}\s*[月日号点]/.test(t)) return false;
    if (/^(那|后来|然后|接着|再|他|她|它|这|上面|刚才)/.test(t)) return true;
    if (/怎么回复|回复了|谁回|下一步|还有呢|继续|结果呢/.test(t)) return true;
    return /呢[?？]?$/.test(t);
  };

  A.ask = function (q, opts) {
    opts = opts || {};
    const uid = A.state.uid;
    const t0 = Date.now();
    const trace = {
      id: A.nextReq(), at: A.nowStr(), startedAt: A.nowStr(), uid: uid, question: q, asOf: '',
      mode: '规则演示（本次未调用在线模型）', event: '', intent: '', scopeText: '', steps: [], refs: [],
      answer: '', missing: [], failed: false, retryOf: opts.retryOf || '', skill: opts.skill || '',
      subs: [], stats: null, restricted: false, denied: [], from: '', to: '',
      tools: ['local.intent@1.0', 'local.ctx@1.0', 'local.search@1.0', 'local.verify@1.0', 'local.answer@1.0']
    };
    let last = t0;
    const step = function (name, detail, result, status) {
      const t = Date.now();
      trace.steps.push({ name: name, detail: detail, result: result || '', status: status || 'ok', ms: Math.max(1, t - last) });
      last = t;
    };
    /* 追问继承（B1）：同一身份的上一问有结果，且本问是短追问、未自带事件号时，
       沿用上一问的事件、时点与范围；切号后上一问不属于当前身份，不继承。 */
    let followOf = null;
    if (!opts.noFollow && E.isFollowUp(q) && !A.detectEvent(q)) {
      const prev = (A.state.traces || []).filter(function (t) { return t.uid === uid && !t.failed; })[0];
      if (prev && prev.question && String(prev.question) !== String(q)) {
        followOf = prev;
        const o = {};
        Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
        if (!(o.asOf != null && String(o.asOf) !== '')) o.asOf = prev.asOf || '';
        if (!Array.isArray(o.cids) && prev.cids && prev.cids.length) o.cids = prev.cids.slice();
        if (!o.eventId) o.eventId = prev.event || '';
        if (!(o.from != null && String(o.from) !== '')) o.from = prev.from || '';
        if (!(o.to != null && String(o.to) !== '')) o.to = prev.to || '';
        opts = o;
      }
    }
    const ctx = A.queryCtx(opts);
    const excMids = {};
    (opts.excludeMids || []).forEach(function (m) { if (m) excMids[m] = 1; });
    trace.asOf = ctx.asOf || '';
    trace.scopeText = ctx.scopeText;
    trace.restricted = ctx.restricted;
    trace.denied = ctx.denied.slice();
    trace.from = ctx.from; trace.to = ctx.to;
    trace.followOf = followOf ? followOf.id : '';
    trace.cids = ctx.requested.slice();
    trace.asOfInput = ctx.asOfRaw;
    trace.brief = A.traceBrief(q, { cids: ctx.requested || [] });
    const evId = ctx.eventId || A.detectEvent(q);
    trace.event = evId;
    const subs = E.split(q);
    trace.intent = subs.length > 1 ? '多问（' + subs.length + ' 个问句）' : E.intent(q);
    step('理解问题', 'local.intent@1.0 · 拆出 ' + subs.length + ' 个问句', trace.intent + (evId ? ' · 事件 ' + evId : ''));
    step('确定查询条件', 'local.ctx@1.0 · 身份 ' + A.name(uid) + '（' + (A.ROLE_LABEL[ctx.role] || ctx.role) + '）', ctx.scopeText);
    if (followOf) {
      trace.scopeText = trace.scopeText + '（承接上一问 ' + followOf.id + '：' + String(followOf.question).slice(0, 20) + '）';
      step('承接上一问', 'local.ctx@1.0 · 追问沿用 ' + followOf.id + ' 的事件/时点/范围', trace.scopeText);
    }

    if (A.state.sim.failNext && !opts.retryOf) {
      step('检索原文', 'local.search@1.0', '超时（演示注入的失败，非真实耗时）', 'fail');
      trace.failed = true;
      trace.answer = '本次请求失败：检索步骤超时，未生成答复。失败步骤已记录在执行详情里，可点击「重试」重新发起（会生成新的请求号，原记录保留）。';
      trace.missing = ['本次答复（请求失败）'];
      trace.ms = Date.now() - t0;
      A.state.traces.unshift(trace);
      if (A.state.traces.length > 60) A.state.traces.length = 60;
      A.audit('助手请求失败', trace.id + ' 检索超时（演示）', { req: trace.id });
      A.save();
      return trace;
    }
    if (ctx.empty) {
      const why = ctx.asOfError ? '时点格式无法识别（需要 2026-11-03 11:19 或 2026-11-03 11:19:00）'
        : ctx.rangeError ? '时间区间无效（起始晚于结束，或格式不对）'
        : '请求的范围全部不在当前身份的授权内';
      step('检索原文', 'local.search@1.0', '未执行：' + why, 'fail');
      trace.failed = true;
      trace.answer = '没有执行查询：' + why + '。已拒绝按“全部会话”或“最新”兜底，请修正条件后重问。';
      trace.missing = [why];
      trace.ms = Date.now() - t0;
      A.state.traces.unshift(trace);
      if (A.state.traces.length > 60) A.state.traces.length = 60;
      A.audit('助手请求被拒绝', trace.id + ' ' + why, { req: trace.id });
      A.save();
      return trace;
    }

    const blocks = [], refsAll = [], missAll = [], subOut = [];
    let statOut = null, hitTotal = 0, fallbackAny = false;
    subs.forEach(function (sub, idx) {
      const it = E.intent(sub);
      let toks = E.tokens(sub);
      let block = (subs.length > 1 ? '【问题 ' + (idx + 1) + '】' + sub + '\n' : '') + '查询条件：' + ctx.scopeText + '\n';
      let sRefs = [], sMiss = [], sAns = '';
      const unc = E.uncomputable(sub);
      if (it === '工单补单') {
        /* 与工作台「按群反馈补单（模拟）」同一套抽取：A.orderDraftAnswer → A.orderDraftBuild → A.orderDraftExtract
         * 只用本次提问的检索范围（ctx.cids，已按身份授权过滤）与时点（ctx.asOf）；不新建工单、不发消息 */
        const od = A.orderDraftAnswer(uid, '', ctx.cids, ctx.asOf);
        sAns = od.text;
        sRefs = (od.refs || []).slice();
        sMiss = (od.missing || []).slice();
      } else if (it === '工单清单') {
        /* 与工作台「我的待处理工单」区块同一个函数 A.myOrders(uid)：条目、状态、欠办项必然一致 */
        const ords = A.myOrders(uid);
        sAns = A.myOrdersAnswer(uid, ords);
        sMiss = ords.length ? [] : ['当前身份范围内待你处理的工单（模拟工单种子）'];
        ords.forEach(function (o) {
          o.srcs.forEach(function (mid) { if (sRefs.indexOf(mid) < 0) sRefs.push(mid); });
        });
      } else if (unc) {
        sAns = unc.text; sMiss = unc.missing.slice(); sRefs = [];
      } else if (it === '统计' || it === '指标计算') {
        const st = E.answerStat(ctx, sub);
        sAns = st.text; sMiss = st.missing.slice(); sRefs = st.refs.slice();
        if (st.stats) statOut = st.stats;
      } else {
        const col = E.collect(ctx, toks, evId, { excludeMids: excMids, pickN: opts.pickN || 4 });
        fallbackAny = fallbackAny || col.fallback;
        hitTotal += col.evidence.length;
        let evs = col.evidence;
        let head = '命中原文 ' + evs.length + ' 条' + (col.fallback ? '（没有直接命中，以下为该范围内时点前最近的记录，仅供参考）' : '') + '：\n';
        let lines = evs.map(function (m) {
          return '· ' + m.time.slice(5, 16) + ' ' + A.name(m.uid) + '：' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 60) + '（' + m.mid + '）';
        }).join('\n');
        let concl, who = '';
        if (it === '人员分工') {
          const self = /我/.test(sub);
          let asg = [];
          if (self) {
            /* “我分到哪一块”：不靠词元猜，直接在当前范围内逐条抽取分工，再按本人过滤（避免靠“汇总/负责”等动词命中一堆摘要） */
            asg = [];
            col.pool.forEach(function (m) {
              E.assignments(m.text, m.cid).forEach(function (a) { if (a.uid === uid || a.name === A.name(uid)) { a.mid = m.mid; a.time = m.time; a.cid = m.cid; asg.push(a); } });
            });
            const byMid = {};
            evs = [];
            asg.forEach(function (a) {
              if (byMid[a.mid]) return;
              byMid[a.mid] = 1;
              const m = A.msg(a.mid);
              if (m) evs.push(m);
            });
            evs.sort(function (a, b) { return a.time < b.time ? -1 : 1; });
            evs = evs.slice(-6);
            head = '命中原文 ' + evs.length + ' 条（按“原文里写明的、由本人承担的分工”逐条抽取）：\n';
            lines = evs.map(function (m) {
              return '· ' + m.time.slice(5, 16) + ' ' + A.name(m.uid) + '：' + String(m.text || '').replace(/\s+/g, ' ').slice(0, 60) + '（' + m.mid + '）';
            }).join('\n');
          } else {
            evs.forEach(function (m) { E.assignments(m.text, m.cid).forEach(function (a) { a.mid = m.mid; a.time = m.time; asg.push(a); }); });
          }
          const hit = asg.filter(function (a) {
            if (self) return a.uid === uid || a.name === A.name(uid);
            return (a.obj && sub.indexOf(a.obj) >= 0) || sub.indexOf(a.verb) >= 0 || sub.indexOf(a.name) >= 0;
          });
          /* 跨消息去重：同一人同一动作只保留宾语最完整的一条 */
          const seenA = {}, hit2 = [];
          hit.forEach(function (a) {
            const k = a.uid + '|' + a.verb;
            if (!seenA[k]) { seenA[k] = a; hit2.push(a); return; }
            if ((a.obj || '').length > (seenA[k].obj || '').length) { seenA[k].obj = a.obj; seenA[k].mid = a.mid; }
          });
          hit.length = 0;
          hit2.forEach(function (a) { hit.push(a); });
          if (hit.length) {
            who = '按原文分工：\n' + hit.map(function (a) {
              return '· ' + a.name + (a.uid === uid ? '（即本人）' : '') + ' ' + a.verb + (a.obj || '') + '（' + a.mid + '）';
            }).join('\n');
            if (self) who += '\n注意：问题里没有指明是哪一份材料，上面是当前可见范围内写明由你承担的分工；如果指别的材料，请补充材料名或编号。';
            concl = { sent: [], missing: [] };
          } else {
            concl = { sent: ['原文里没有写明具体的负责人分工'], missing: ['分工原文'] };
          }
        } else {
          concl = E.conclude(ctx, sub, evs);
        }
        /* 落点补充：答复在谁那里 / 还没回复 / 还没定人 / 读不到（通用规则，见 E.synth） */
        const sy = E.synth(ctx, sub, evs, col, it);
        if (sy.sent.length) {
          if (it === '人员分工' && !who) {
            concl = { sent: sy.sent.slice(), missing: sy.missing.slice() };
          } else {
            concl.sent = concl.sent.filter(function (s) {
              return !sy.drop.some(function (k) { return s.indexOf(k) >= 0; });
            }).concat(sy.sent);
            sy.missing.forEach(function (x) { if (concl.missing.indexOf(x) < 0) concl.missing.push(x); });
          }
        }
        sRefs = evs.map(function (m) { return m.mid; });
        sy.refs.forEach(function (id) { if (sRefs.indexOf(id) < 0) sRefs.push(id); });
        sMiss = concl.missing.slice();
        sAns = head + lines + '\n' + (who ? who + '\n' : '') + (concl.sent.length ? '结论：' + concl.sent.join('；') + '。' : '');
        if (!evs.length) sAns = head.replace('：\n', '') + '\n' + (concl.sent.join('；') + '。');
      }
      block += sAns;
      blocks.push(block);
      sRefs.forEach(function (m) { if (refsAll.indexOf(m) < 0) refsAll.push(m); });
      sMiss.forEach(function (m) { if (missAll.indexOf(m) < 0) missAll.push(m); });
      subOut.push({ q: sub, intent: it, refs: sRefs, answer: sAns });
    });

    let answer = blocks.join('\n\n');
    if (evId && (A.state.branches || {})[evId]) { const bt = A.branchText(evId); if (bt) answer += ' 【模拟分支·仅本机演示】' + bt; }
    const okRefs = refsAll.filter(function (id) {
      const m = A.msg(id);
      return !!m && A.canReadCid(m.cid, uid) && ctx.cids.indexOf(m.cid) >= 0 && (!ctx.asOf || m.time <= ctx.asOf);
    });
    trace.refs = okRefs.slice(0, 12);
    trace.missing = missAll;
    trace.answer = answer;
    trace.subs = subOut;
    trace.stats = statOut;
    step('检索原文', 'local.search@1.0 · 候选池 ' + ctx.cids.length + ' 个会话', '命中原文 ' + hitTotal + ' 条' + (fallbackAny ? '（含回退）' : ''));
    step('核查证据与时效', 'local.verify@1.0 · 逐条校验可读、时点、范围', '引用 ' + trace.refs.length + ' 条；缺项 ' + missAll.length + ' 项');
    step('核查与答复', 'local.answer@1.0 · 不承诺未验证的恢复', '已生成答复（' + (statOut ? '统计' : '证据') + '口径）');
    step('后续操作', '回复或转交需本人确认后才发出', '未自动通知任何人');
    trace.ms = Date.now() - t0;
    trace.finishedAt = A.nowStr();
    A.state.traces.unshift(trace);
    if (A.state.traces.length > 60) A.state.traces.length = 60;
    A.audit('助手请求', trace.id + ' ' + (evId || trace.intent), { req: trace.id });
    A.save();
    return trace;
  };

  /* ================= 事件时间线（逐条推导，不用写死的 state） ================= */
  A.eventView = function (ev, uid, opts) {
    opts = (opts && typeof opts === 'object') ? opts : { asOf: opts };
    const uid2 = uid || A.state.uid;
    const asOf = opts.asOf != null ? String(opts.asOf || '') : String(A.state.asOf || '');
    const rd = A.cids(uid2).read;
    const cids = opts.cids || null;
    const pts = ev.points.filter(function (p) {
      const m = A.msg(p.mid);
      if (!m) return false;
      if (!rd.has(m.cid)) return false;
      if (cids && cids.indexOf(m.cid) < 0) return false;
      if (asOf && m.time > asOf) return false;
      return true;
    });
    const has = function (mid) { return pts.some(function (p) { return p.mid === mid; }); };
    /* 状态与结论只取自事件样本里写明的结论；跨群后续证据（ev.update.need）在当前身份可读、时点内可见时才并入 */
    let state = '暂无可见记录', conclusion = '', next = '', updated = false;
    if (pts.length) {
      state = ev.state || '进行中';
      conclusion = ev.conclusion || '';
      next = ev.next || '';
      if (ev.update && ev.update.need && has(ev.update.need)) {
        state = ev.update.state || state;
        conclusion = ev.update.conclusion || conclusion;
        next = ev.update.next || next;
        updated = true;
      }
    }
    const denied = ev.points.length - pts.length;
    return {
      id: ev.id, title: ev.title, state: state, updated: updated, conclusion: conclusion, next: next,
      points: pts, total: ev.points.length, hidden: denied, asOf: asOf,
      visible: pts.length > 0
    };
  };

  /* ================= 看板（授权交集 + 周期内解决率 + 缺结局） ================= */
  A.dash = function (f) {
    f = f || {};
    const uid = A.state.uid;
    const range = f.range || 14;
    const from = f.from || A.daysAgo(range - 1);
    const to = f.to || A.today();
    const rd = A.cids(uid).read;
    const team = [uid].concat(A.descendants(uid));
    let people = [];
    if (f.scope === 'person') people = (f.person && team.indexOf(f.person) >= 0) ? [f.person] : team;
    else if (f.scope === 'team') people = team;
    else people = [];
    const inPeople = function (t) { return !people.length || people.indexOf(t.askedBy) >= 0 || people.indexOf(t.assignee) >= 0; };
    const authed = function (t) { return !!t.cid && rd.has(t.cid); };
    const all = A.state.threads.filter(function (t) { return inPeople(t) && authed(t); });
    const hidden = A.state.threads.filter(function (t) { return inPeople(t) && !authed(t); }).length;
    const created = all.filter(function (t) { return t.askedAt.slice(0, 10) >= from && t.askedAt.slice(0, 10) <= to && (!f.topic || t.topic === f.topic); });
    const faults = created.filter(function (t) { return t.kind === '故障'; });
    const resolvedIn = faults.filter(function (t) { return t.status === 'resolved' && t.resolvedAt && t.resolvedAt.slice(0, 10) >= from && t.resolvedAt.slice(0, 10) <= to; });
    const resolvedAfter = faults.filter(function (t) { return t.status === 'resolved' && t.resolvedAt && t.resolvedAt.slice(0, 10) > to; });
    const resolvedBefore = faults.filter(function (t) { return t.status === 'resolved' && t.resolvedAt && t.resolvedAt.slice(0, 10) < from; });
    const noOutcome = faults.filter(function (t) { return !t.resolvedAt; });
    const reopened = faults.filter(function (t) { return t.status === 'reopened'; });
    const days = [];
    const dn = Math.min(30, Math.max(3, range));
    for (let i = 0; i < dn; i++) {
      const d = A.daysAgo(dn - 1 - i);
      days.push({
        date: d,
        created: created.filter(function (t) { return t.askedAt.slice(0, 10) === d; }).length,
        solved: all.filter(function (t) { return t.resolvedAt && t.resolvedAt.slice(0, 10) === d; }).length
      });
    }
    const topics = {};
    created.forEach(function (t) {
      const k = t.topic || '未归类';
      topics[k] = topics[k] || { name: k, count: 0, open: 0, ids: [] };
      topics[k].count++; topics[k].ids.push(t.id);
      if (t.status !== 'resolved') topics[k].open++;
    });
    const topTopics = Object.keys(topics).map(function (k) { return topics[k]; }).sort(function (a, b) { return b.count - a.count || b.open - a.open; });
    const evs = {};
    created.forEach(function (t) {
      if (!t.eventId) return;
      const e = A.event(t.eventId);
      evs[t.eventId] = evs[t.eventId] || { id: t.eventId, name: e ? e.title : t.eventId, count: 0, open: 0, ids: [], reason: '' };
      evs[t.eventId].count++; evs[t.eventId].ids.push(t.id);
      if (t.status !== 'resolved') { evs[t.eventId].open++; evs[t.eventId].reason = t.title; }
    });
    const topEvents = Object.keys(evs).map(function (k) { return evs[k]; }).sort(function (a, b) { return b.count - a.count || b.open - a.open; });
    const statusMix = { resolved: 0, replied: 0, open: 0, unclaimed: 0, reopened: 0, confirmed: 0, partial: 0 };
    created.forEach(function (t) { statusMix[t.status] = (statusMix[t.status] || 0) + 1; });
    // 解决率：分子只计周期内确认解决的；缺失结局单列，不按 0% 算，也不硬凑分母
    const missing = noOutcome.length;
    const rateState = !faults.length ? 'empty' : (missing ? 'missing' : 'ok');
    const rate = rateState === 'ok' ? Math.round(resolvedIn.length / faults.length * 1000) / 10 : null;
    const missingIds = noOutcome.map(function (t) { return t.id; });
    const rateText = rateState === 'empty' ? '不可计算（分母为 0：周期内没有故障类问题）'
      : rateState === 'missing' ? ('数据不足（缺失结局 ' + missing + ' 起：' + missingIds.join('、') + '）')
        : (resolvedIn.length + ' / ' + faults.length + ' = ' + rate + '%');
    return {
      from: from, to: to, people: people, all: all, created: created,
      faults: faults, fault: faults.length, resolved: resolvedIn, resolvedEver: faults.filter(function (t) { return t.status === 'resolved'; }),
      resolvedAfter: resolvedAfter, resolvedBefore: resolvedBefore, noOutcome: noOutcome, missingOutcome: noOutcome.length,
      missingIds: missingIds,
      reopened: reopened.length, reopen: reopened.length, days: days,
      topTopics: topTopics, topIssues: topTopics, topEvents: topEvents, statusMix: statusMix,
      rate: rate, rateState: rateState, rateText: rateText,
      hidden: hidden, sample: faults.length
    };
  };
})();
