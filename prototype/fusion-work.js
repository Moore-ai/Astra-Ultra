(function(){
  'use strict';
  const A = window.A, esc = A.esc;
  const snapshot = '2026-11-30 22:45:01';
  const empty = '当前范围无可显示结果';
  const byId = id => document.getElementById(id);
  const state = () => A.state.work;
  const at = () => A.state.asOf || snapshot;
  const api = () => window.AstraEvents?.version === 'A-1.1.0' ? window.AstraEvents : null;
  const status = {open:'待答复',replied:'已答复',unclaimed:'待认领',unconfirmed:'待认领',assigned:'已分配',completed:'已完成'};
  const name = uid => uid ? esc(A.name(uid)) : '待认领';
  const category = value => ['handle','reply','asked','mine'].includes(value) ? 'mine' : value === 'other' ? 'other' : 'all';
  const option = (value, label, selected) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
  const channel = cid => `${A.convTitle(cid)} · ${cid}`;
  const fields = ['uid','eventId','issueId','targetCid','asOf'];
  let active = null, mounted = null, dialog = null;
  let serial = 0, inputVersion = 0, submissions = 0;
  let draft = {text:'', mids:[], key:''};
  let selected = null;
  const personal = new Map();

  function options() {
    const w = state(), opts = {};
    if (w.scope) opts.scopeCids = [w.scope];
    else if (w.scopeList?.length) opts.scopeCids = [...w.scopeList];
    if (w.since) opts.since = w.since;
    return opts;
  }

  function context(eventId, issueId = '', targetCid = '') {
    return {uid:A.state.uid, eventId, issueId, targetCid, asOf:at()};
  }

  function get(ctx, opts = options()) {
    if (!A.accountActive(ctx.uid) || A.isAdmin(ctx.uid)) return null;
    try {
      return api()?.getView(ctx, opts) || null;
    } catch {
      return null;
    }
  }

  // Keep the supplied adapter intact. Layer the prototype's revocations over a test policy.
  const source = api();
  if (source) {
    let testPolicy = null;
    const allowed = (uid, mid, cid, time) => {
      const sim = A.state.sim;
      return A.accountActive(uid) && !sim.revoked?.[uid + '|' + cid] && !sim.recalled?.[mid] &&
        (!testPolicy || testPolicy(uid,mid,cid,time) === true);
    };
    source.setPolicy(allowed);
    function updateAuth() {
      if (A.state.route === 'work') A.render();
    }
    window.AstraEvents = Object.freeze({
      ...source,
      setPolicy(policy) {
        testPolicy = policy === null || typeof policy === 'function' ? policy : () => false;
        source.setPolicy(allowed);
        updateAuth();
      },
      setGrants(grants, now) {
        source.setGrants(grants, now);
        updateAuth();
      },
      resetDemo() {
        source.resetDemo();
        updateAuth();
      },
      addDemo(...args) {
        const changed = source.addDemo(...args);
        if (changed) updateAuth();
        return changed;
      }
    });
  }

  function progressTime(v) {
    return v.evidence.filter(e => v.progress.mids.includes(e.mid)).map(e => e.time).sort().pop() || '';
  }

  function pendingLabels(v) {
    const uid = v.ctx.uid;
    const open = v.questions.filter(q => q.status !== 'replied');
    const labels = [];
    function add(label, matches) {
      if (!matches.length) return;
      const preset = matches.filter(x => x.source === '原型预设问句').length;
      labels.push(`${label} ${matches.length}${preset ? '（含预设 ' + preset + '）' : ''}`);
    }
    add('等我答',open.filter(q => q.to === uid));
    add('等对方答',open.filter(q => q.from === uid));
    add('我要做',v.tasks.filter(t => t.owner === uid && t.status !== 'completed'));
    return labels;
  }

  function entry(view) {
    const id = view.ctx.eventId || view.ctx.issueId;
    const labels = pendingLabels(view);
    const search = [id,view.title,view.progress.summary,view.next?.text,
      ...view.questions.flatMap(q=>[q.id,q.text,A.name(q.from),q.to && A.name(q.to)]),
      ...view.tasks.flatMap(t=>[t.id,t.text,t.owner && A.name(t.owner)]),
      ...view.evidence.flatMap(e=>[e.mid,e.summary,e.cid])].join(' ');
    return {id,view,labels,search,pending:!!labels.length,time:progressTime(view)};
  }

  function entries() {
    if (!api() || !A.accountActive(A.state.uid) || A.isAdmin(A.state.uid)) return [];
    const rows = new Map(), opts = options();
    try {
      const list = api().listViews({uid:A.state.uid,asOf:at()},opts);
      for (const v of list) {
        if (!v.ctx.eventId || rows.has(v.ctx.eventId)) continue;
        rows.set(v.ctx.eventId,entry(v));
      }
      const independent = get(context('','Q-104'),opts);
      if (independent) rows.set('Q-104',entry(independent));
    } catch {
      return [];
    }
    return [...rows.values()].sort((a,b)=> Number(b.pending)-Number(a.pending) ||
      Number(b.view.related)-Number(a.view.related) || b.time.localeCompare(a.time));
  }

  A.wbNorm = function () {
    const w = state();
    w.filter = category(w.filter);
    w.page = Math.max(1,Number(w.page)||1);
    return w;
  };

  function filtered(rows, filter, query) {
    const group = category(filter);
    const words = query.toLowerCase().trim().split(/\s+/);
    return rows.filter(row => (group === 'all' || row.view.related === (group === 'mine')) &&
      words.every(word => row.search.toLowerCase().includes(word)));
  }

  A.workEntries = (filter, query = state().q || '') => filtered(entries(),filter,query);
  A.workSideItems = function () {
    const w = A.wbNorm(), rows = w.detail && !active ? [] : entries();
    return [['mine','与我相关','person'],['other','其他可见','folder'],['all','全部','layer']]
      .map(([key,label,icon])=>({key,label,icon,active:w.filter===key,num:filtered(rows,key,w.q||'').length}));
  };

  function tags(v) {
    return pendingLabels(v).map(label=>`<span class="tag primary">${label}</span>`).join('');
  }

  function responsibility(v) {
    const owners = v.tasks.filter(t => t.status !== 'completed').map(t=>name(t.owner));
    if (!owners.length) {
      const question = v.questions.find(q=>q.id===v.ctx.issueId) || v.questions.find(q=>q.status!=='replied');
      return question ? name(question.to) : '待认领';
    }
    return [...new Set(owners)].join('、');
  }

  function nextStep(v) {
    return v.next?.text || v.tasks.find(t=>t.status!=='completed')?.text ||
      (v.questions.some(q=>q.status!=='replied') ? '核实问题并答复' : '待核实');
  }

  A.wbRowHTML = function ({id,view:v,time}) {
    const detail = v.ctx.eventId ? v.progress.summary : v.questions[0].text;
    const preset = !v.ctx.eventId ? '<span class="tag">原型预设问句</span>' : '';
    return `<button class="aw-row" data-act="ev-open" data-ev="${esc(id)}">
      <span class="aw-info"><span class="aw-line"><b>${esc(v.title)}</b><small>${esc(id)}</small>${preset}${tags(v)}</span>
      <span class="aw-desc">${esc(detail)}</span>
      <span class="aw-secondary">下一步　${esc(nextStep(v))}</span></span>
      <span class="aw-meta">${responsibility(v)}<small>证据 ${esc(time.slice(5))}</small></span>${A.ic('arrowr',16)}
    </button>`;
  };

  function refLinks(mids) {
    return mids.map(mid=>`<button type="button" class="link aw-mid" data-act="aw-source" data-mid="${esc(mid)}">${esc(mid)}</button>`).join(' ');
  }

  function itemLine(v, item) {
    const question = 'from' in item;
    const owner = question ? `${name(item.from)} 提问${item.to?' · '+name(item.to):item.status==='replied'?'':' · 待认领'}` : name(item.owner);
    const saved = !question && personal.get(taskKey(v,item.id));
    const answers = question ? item.mids.slice(1).map(mid=>v.evidence.find(e=>e.mid===mid)).filter(Boolean) : [];
    const label = item.id === 'TASK-027' && item.status==='assigned' ? '待核撤换结果' : status[item.status];
    const choose = question && v.ctx.eventId ? `<button class="link" data-act="aw-question" data-id="${esc(item.id)}">${item.id===v.ctx.issueId?'当前问题':'选择问题'}</button>` : '';
    const mark = !question && item.owner === v.ctx.uid && item.status !== 'completed' ?
      `<button class="link" data-act="aw-personal" data-id="${esc(item.id)}">${personal.has(taskKey(v,item.id))?'编辑个人待办':'加入个人待办'}</button>` : '';
    return `<div class="aw-record" data-item="${esc(item.id)}"><div class="aw-line"><b>${owner}</b>
      <span class="tag">${esc(label)}</span><small>${esc(item.id)} · ${esc(item.source)}</small>
      ${item.due ? `<small>期限 ${esc(item.due)}</small>` : ''}${choose}${mark}</div>
      <p>${esc(item.text)}</p>${answers.map(e=>`<p>答复 · ${name(e.sender)}　${esc(e.summary)}</p>`).join('')}
      ${saved?`<p>个人待办 · ${esc(saved.text)}　${esc(saved.due)}</p>`:''}${refLinks(item.mids)}</div>`;
  }

  function evidenceLine(e) {
    return `<div class="aw-record"><div class="aw-line"><b>${name(e.sender)}</b>
      <small>${esc(channel(e.cid))} · ${esc(e.kind)} · 发言 ${esc(e.time)}</small>
      ${e.use==='context_only'?'<span class="tag">只读背景</span>':''}
      ${e.linkedAt?`<small>关联 ${esc(e.linkedAt)}</small>`:''}${refLinks([e.mid])}</div>
      <p>${esc(e.summary)}</p></div>`;
  }

  function disclosure(label, rows, html, open=false) {
    return `<details class="aw-group"${open?' open':''}><summary>${label} <small>${rows.length}</small></summary>
      ${html || '<p class="muted">当前范围暂无记录</p>'}</details>`;
  }

  function canSend(ctx) {
    const {uid,targetCid:cid,asOf} = ctx;
    return !!cid && uid === A.state.uid && A.accountActive(uid) && A.isMemberAt(cid,uid,asOf) &&
      !A.state.sim.left?.[cid+'|'+uid] && !A.state.sim.revoked?.[uid+'|'+cid];
  }
  const restricted = v => v.restrictions.some(r=>r.kind==='no_forward');
  function canQuote(v,mids) {
    if (!canSend(v.ctx) || restricted(v) || !Array.isArray(mids) || !mids.length) return false;
    if (!mids.every(mid=>v.evidence.some(e=>e.mid===mid && e.cid===v.ctx.targetCid && e.use!=='context_only'))) return false;
    try { return api()?.canQuote(v.ctx,mids,options()) === true; } catch { return false; }
  }

  function replyHTML(v) {
    const ctx = v.ctx;
    const targets = Object.keys(A.convs).filter(cid=>canSend({...ctx,targetCid:cid}));
    const channels = targets.map(cid=>option(cid,channel(cid),ctx.targetCid)).join('');
    const issues = v.questions.map(q=>option(q.id,`${q.id} · ${q.text}`,ctx.issueId)).join('');
    const warnings = v.restrictions.map(r=>`<p class="aw-warning">${esc(r.text)} ${refLinks(r.mids)}</p>`).join('');
    const blocked = restricted(v) || !canSend(ctx);
    return `<section class="aw-reply">
      <div class="aw-line"><h3>回复与协作</h3><button class="link" data-act="aw-assist" data-mode="inline">内嵌分析</button>
      <button class="link" data-act="aw-assist" data-mode="panel">侧栏助手</button></div>
      <div class="aw-picks"><label>关联问题<select class="sel" id="awIssue"${ctx.eventId?'':' disabled'}>${ctx.eventId?option('','仅看事件',ctx.issueId):''}${issues}</select></label>
      <label>回复到<select class="sel" id="awTarget">${option('','仅查看',ctx.targetCid)}${channels}</select></label></div>
      ${warnings}<div id="awInline"></div>
      <textarea id="awInput" rows="3" placeholder="输入回复、追问或核实请求" aria-label="回复草稿"${blocked?' disabled':''}>${esc(draft.text)}</textarea>
      <div class="aw-line"><small id="awRefs">${refLinks(draft.mids)}</small><small>${blocked ? '当前仅可查看' : '本人确认后仅在本机模拟提交'}</small>
      <span class="aw-grow"></span><button class="btn sm" data-act="aw-clear">取消草稿</button>
      <button class="btn primary sm" data-act="aw-send"${blocked?' disabled':''}>确认回复</button></div>
      <div id="awPanel" hidden></div></section>`;
  }

  function detailHTML(v) {
    const tasks = v.tasks.map(t=>itemLine(v,t)).join('');
    const points = v.evidence.filter(e=>e.use!=='context_only' && !['问句','答复','建议','应答'].includes(e.kind));
    const sims = v.simulations.map(s=>`<p>${esc(s.mid)} · ${esc(s.summary)}</p>`).join('');
    return `<div id="evDetail" class="aw-detail">
      <div class="aw-line"><button class="link" data-act="ev-back">‹ 返回列表</button><small>${esc(v.ctx.eventId||v.ctx.issueId)}</small>${tags(v)}</div>
      <h2>${esc(v.title)}</h2><section class="aw-progress"><div class="aw-line"><b>当前进展</b><small>证据时间 ${esc(progressTime(v))}</small>${refLinks(v.progress.mids)}</div>
      <p>${esc(v.progress.summary)}</p><div class="aw-line"><b>下一步</b>${esc(nextStep(v))} ${refLinks(v.next?.mids||[])}</div>
      <div class="aw-line"><b>责任人</b>${responsibility(v)}</div></section>
      ${replyHTML(v)}
      ${disclosure('事件进展',points,points.map(evidenceLine).join(''))}
      ${disclosure('问题与协作',v.questions,v.questions.map(q=>itemLine(v,q)).join(''),!!v.ctx.issueId)}
      ${disclosure('任务与待办',v.tasks,`<label><input type="checkbox" id="awMine"> 只看我的任务</label><div id="awTasks">${tasks || '<p>暂无任务</p>'}</div>`,!!tasks)}
      ${disclosure('消息证据',v.evidence,v.evidence.map(evidenceLine).join(''))}
      ${sims?disclosure('模拟增量 · 待核实',v.simulations,sims):''}
    </div>`;
  }

  function toolbar() {
    const w = state();
    const presets = [['','最新快照'],['2026-11-03 11:19:00','11-03 11:19'],['2026-11-03 11:28:00','11-03 11:28'],['2026-11-05 13:09:20','11-05 13:09'],['2026-11-13 16:25:00','11-13 16:25'],['2026-11-13 17:00:00','11-13 17:00'],['2026-11-15 14:45:00','11-15 14:45']];
    if (A.state.asOf && !presets.some(([key])=>key===A.state.asOf)) presets.push([A.state.asOf,A.state.asOf.slice(5)]);
    const channels = new Set(A.cids(A.state.uid).read);
    try {
      for (const view of api()?.listViews({uid:A.state.uid,asOf:at()}) || []) {
        for (const cid of view.meta.scopeCids) channels.add(cid);
      }
    } catch { /* Unavailable data must not expand the selector. */ }
    const channelIds = [...channels].filter(cid=>A.convs[cid]).sort();
    const scope = w.scopeList?.length ? option('multi',`已选 ${w.scopeList.length} 个会话`,'multi') : '';
    return `<div class="aw-toolbar">
      <select id="awTime" class="sel" aria-label="截止时点">${presets.map(([key,label])=>option(key,label,A.state.asOf)).join('')}</select>
      <select id="awScope" class="sel" aria-label="检索范围">${option('','全部授权会话',w.scope)}${scope}${w.scope && !channels.has(w.scope)?option(w.scope,'所选范围不可用',w.scope):''}${channelIds.map(cid=>option(cid,channel(cid),w.scope)).join('')}</select>
      <button class="link" data-act="aw-range">自定义范围</button>
      <button class="link" data-act="aw-refresh">刷新</button>
      <button class="link" data-act="aw-reset">重置筛选</button>
      <small>${w.since?esc(w.since)+' 起 · ':''}截至 ${esc(at())}</small></div>`;
  }

  function queryDetail() {
    const id = state().detail;
    if (!id) return null;
    if (id.startsWith('T:')) {
      const issue = id.slice(2);
      const row = entries().find(r=>r.view.questions.some(q=>q.id===issue));
      if (!row) return null;
      state().detail = row.id;
      selected = {id:row.id,issueId:issue,targetCid:row.view.ctx.targetCid};
      return queryDetail();
    }
    if (!selected || selected.id!==id) selected = {id,issueId:id==='Q-104'?id:'',targetCid:''};
    return get(context(id==='Q-104'?'':id,selected.issueId,selected.targetCid));
  }

  function localQuestions() {
    if (A.state.asOf || state().scope || state().since || state().scopeList?.length) return '';
    const rows = A.state.threads.filter(t=>A.state.localMsgs.some(m=>m.mid===t.anchorMid) && A.msgVisibleTo(A.state.uid,t.anchorMid));
    if (!rows.length) return '';
    return disclosure('消息中新增的问题 · 本地模拟',rows,rows.map(t=>
      `<p><button class="link" data-act="aw-local" data-id="${esc(t.id)}">${esc(t.id)} · ${esc(t.title)}</button></p>`).join(''),true);
  }

  A.viewWork = function () {
    const w = A.wbNorm();
    let body;
    if (w.detail) {
      active = queryDetail();
      if (!active || active.meta.viewKey!==draft.key || activeStamp!==stamp(active)) clearDraft();
      if (active) draft.key = active.meta.viewKey;
      body = active ? detailHTML(active) : `<div class="empty"><h3>${empty}</h3><button class="link" data-act="ev-back">返回列表</button></div>`;
    } else {
      selected = null;
      clearDraft();
      body = `<div class="aw-actions"><button class="link" data-act="go" data-route="msgs">去消息提问</button>
        <button class="link" data-act="aw-orders">我的工单</button>
        <button class="link" data-act="aw-summary">范围摘要</button>
        ${A.state.uid==='U011' && at()==='2026-11-13 16:25:00' && entries().some(r=>r.id==='YS-1102' && r.view.evidence.some(e=>e.mid==='MA000803'))?'<button class="link" data-act="aw-lab">并发事项演示（模拟）</button>':''}</div>` +
        A.wbTopbarHTML()+localQuestions()+'<div id="eventList">'+A.eventListHTML()+'</div>';
    }
    return `<div class="page workpage"><div class="wbshell">${A.workSideHTML()}<section class="wbmain">${toolbar()}${body}</section></div></div>`;
  };

  function rerender() {
    A.save();
    A.render();
  }
  A.refreshWorkBody = rerender;
  function openRow(row, issueId) {
    if (!row) { rerender(); A.toast(empty); return; }
    const {id,view:v} = row;
    selected = {id,issueId:issueId ?? v.ctx.issueId,targetCid:v.ctx.targetCid};
    state().detail = id;
    rerender();
    byId('main').scrollTop = 0;
    window.scrollTo(0,0);
  }
  A.actions['ev-open'] = el => openRow(entries().find(row=>row.id===el.dataset.ev));
  A.actions['th-open'] = el => {
    const t = A.thread(el.dataset.t);
    if (!t) return;
    const row = entries().find(r=>r.view.questions.some(q=>q.id===t.id));
    if (row) openRow(row,t.id);
    else if (A.state.localMsgs.some(m=>m.mid===t.anchorMid)) A.actions['aw-local']({dataset:{id:t.id}});
    else A.toast(empty);
  };
  A.actions['aw-local'] = el => {
    const t = A.thread(el.dataset.id);
    if (t && A.msgVisibleTo(A.state.uid,t.anchorMid)) A.openChat({threadId:t.id,mode:'read'});
  };
  A.actions['aw-orders'] = () => A.modal({title:'我的工单 · 原型模拟',cls:'aw-orders',wide:true,body:A.myOrdersHTML()});
  A.actions['aw-refresh'] = rerender;
  A.actions['aw-reset'] = () => {
    Object.assign(state(),{scope:'',scopeList:[],since:'',q:'',page:1});
    A.state.asOf = '';
    rerender();
  };
  A.actions['aw-question'] = el => {
    if (!selected || !active?.questions.some(q=>q.id===el.dataset.id)) return;
    selected.issueId = el.dataset.id;
    rerender();
    byId('awIssue')?.focus();
  };
  A.actions['aw-range'] = () => {
    const w = state();
    const chosen = w.scope ? [w.scope] : w.scopeList || [];
    const ids = [...byId('awScope').options].map(o=>o.value).filter(id=>A.convs[id]);
    const date = (id,label,value)=>`<label>${label}<input class="sel" type="datetime-local" step="1" id="${id}" value="${esc(value.replace(' ','T'))}"></label>`;
    A.modal({title:'检索时段与会话',body:`<form id="awRange" class="aw-range">
      ${date('awSince','开始（可留空）',w.since||'')}${date('awUntil','截止（含该秒）',at())}
      <p>选择会话，全部不选时使用默认授权范围</p>
      ${ids.map(cid=>`<label><input name="channel" type="checkbox" value="${cid}"${chosen.includes(cid)?' checked':''}> ${esc(channel(cid))}</label>`).join('')}</form>`,
      foot:'<button class="btn primary" data-act="aw-apply">应用范围</button>'});
  };
  A.actions['aw-apply'] = () => {
    function readTime(id) {
      const value = byId(id).value.replace('T',' ');
      return value.length===16 ? value+':00' : value;
    }
    const start = readTime('awSince'), end = readTime('awUntil');
    if (!end || start>end || end>snapshot) { A.toast('请检查起止时间，截止不能晚于教学快照'); return; }
    const ids = new FormData(byId('awRange')).getAll('channel');
    Object.assign(state(),{since:start,scope:ids.length===1?ids[0]:'',scopeList:ids.length>1?ids:[],page:1});
    A.state.asOf = end;
    A.closeModal();
    rerender();
  };
  document.addEventListener('change', ({target:el})=>{
    if (el.id==='awTime') {
      if (state().since && state().since>(el.value||snapshot)) {
        el.value = A.state.asOf;
        A.toast('截止时间早于开始时间，请调整自定义范围');
        return;
      }
      A.state.asOf = el.value;
    }
    else if (el.id==='awScope') {
      if (el.value==='multi') return;
      Object.assign(state(),{scope:el.value,scopeList:[]});
    } else if (el.id==='awIssue' && selected) selected.issueId = el.value;
    else if (el.id==='awTarget' && selected) selected.targetCid = el.value;
    else if (el.id==='awMine' && active) {
      const rows = active.tasks.filter(t=>!el.checked || t.owner===A.state.uid);
      byId('awTasks').innerHTML = rows.map(t=>itemLine(active,t)).join('') || '<p>暂无任务</p>';
      return;
    } else return;
    state().page = 1;
    rerender();
  });

  function clearDraft() {
    inputVersion++;
    draft = {text:'',mids:[],key:''};
  }
  function detach() {
    const old = mounted;
    mounted = null;
    serial++;
    if (!old) return;
    try { old.destroy?.(); } catch { /* A faulty component cannot retain the active request. */ }
    old.host.replaceChildren();
    if (old.host.id==='awPanel') old.host.hidden = true;
  }
  function stamp(v) {
    return JSON.stringify([fields.map(k=>v.ctx[k]),options(),v.meta.scopeCids,v.meta.viewKey]);
  }
  function fresh() {
    if (A.state.route!=='work' || !active || !byId('awInput')) return null;
    const v = queryDetail();
    if (!v || stamp(v)!==activeStamp) {
      clearDraft();
      rerender();
      return null;
    }
    return v;
  }
  let activeStamp = '';
  A.workbench = {
    version:'B-1.1.0',
    get submissions() { return submissions; },
    clearIdentity() {
      detach();
      personal.clear();
      clearDraft();
      selected = active = null;
      Object.assign(state(),{detail:'',since:'',page:1,q:''});
      if (byId('modalRoot').classList.contains('open')) A.closeModal();
    },
    cancelDialog() { dialog = null; },
    beforeRender() {
      detach();
      if (dialog || document.querySelector('.aw-modal')) A.closeModal();
      active = null;
      if (A.state.route!=='work') {
        selected = null;
        clearDraft();
      }
    },
    afterRender() {
      activeStamp = active ? stamp(active) : '';
      const orders = document.querySelector('.aw-orders .mbody');
      if (orders && A.state.route==='work') orders.innerHTML = A.myOrdersHTML();
      else if (orders) A.closeModal();
    },
    refreshCounts() {
      const el = byId('wbSide');
      if (el) el.outerHTML = A.workSideHTML();
    }
  };
  function show(o) { A.modal({...o,cls:'aw-modal'}); }
  function syncDraft(text,mids) {
    inputVersion++;
    draft = {text,mids,key:active.meta.viewKey};
    byId('awInput').value = text;
    byId('awRefs').innerHTML = refLinks(mids);
  }
  document.addEventListener('input',({target})=>{
    if (target.id!=='awInput' || !active) return;
    inputVersion++;
    draft.text = target.value;
    if (!draft.text.trim()) {
      draft.mids = [];
      byId('awRefs').replaceChildren();
    }
    detach();
  });
  function validText(v,text,mids) {
    return typeof text==='string' && !!text.trim() &&
      (text.match(/MA\d{6,}/gi)||[]).every(mid=>mids.includes(mid)) &&
      (mids.length ? canQuote(v,mids) : canSend(v.ctx) && !restricted(v));
  }
  function accept(request,data,replace=false) {
    if (!mounted || request!==mounted || request.id!==serial || !request.host.isConnected ||
        request.input!==inputVersion || dialog) return;
    const v = fresh();
    if (!v || request.stamp!==stamp(v) || !data?.ctx ||
        !fields.every(k=>data.ctx[k]===v.ctx[k])) return;
    const {text,mids} = data;
    if (!Array.isArray(mids) || !mids.length || !validText(v,text,mids)) {
      A.toast('引用校验未通过，已保留原草稿');
      return;
    }
    if (draft.text.trim() && !replace) {
      dialog = {request,data:{ctx:{...data.ctx},text,mids:[...mids]}};
      show({title:'保留手输内容还是替换？',body:`<b>当前草稿</b><p>${esc(draft.text)}</p><b>建议回复</b><p>${esc(text)}</p>`,
        foot:'<button class="btn" data-act="modal-close">保留原文</button><button class="btn primary" data-act="aw-replace">替换草稿</button>'});
      return;
    }
    detach();
    syncDraft(text,[...mids]);
    byId('awInput').focus();
  }
  A.actions['aw-replace'] = () => {
    const pending = dialog;
    A.closeModal();
    if (pending?.request) accept(pending.request,pending.data,true);
  };
  A.actions['aw-dismiss'] = detach;
  A.actions['aw-assist'] = el => {
    const v = fresh();
    if (!v) return;
    detach();
    const mode = el.dataset.mode==='panel'?'panel':'inline';
    const host = byId(mode==='panel'?'awPanel':'awInline');
    host.hidden = false;
    host.innerHTML = `<div class="aw-line"><b>${mode==='panel'?'侧栏助手':'内嵌分析'}</b><span class="aw-grow"></span><button class="link" data-act="aw-dismiss">关闭</button></div><div class="aw-result"></div>`;
    const slot = host.lastElementChild;
    const request = mounted = {id:++serial,input:inputVersion,stamp:stamp(v),host};
    const onDraft = data=>accept(request,data);
    const component = window.AstraAssistant;
    if (typeof component?.mount==='function') {
      try {
        const cleanup = component.mount(slot,{mode,view:JSON.parse(JSON.stringify(v)),onDraft});
        if (typeof cleanup==='function') {
          if (mounted===request) request.destroy = cleanup;
          else cleanup();
        }
      } catch {
        detach();
        A.toast('助手加载失败，请重试');
      }
      return;
    }
    const mids = v.progress.mids;
    const ok = canQuote(v,mids);
    const reason = restricted(v)?'材料限制转发':!v.ctx.targetCid?'请先选择回复会话':'当前进展不能引用到所选会话';
    slot.innerHTML = `<small>本地规则模拟 · C 未接入</small><p>${esc(v.progress.summary)} ${refLinks(mids)}</p>
      <p>下一步 · ${esc(nextStep(v))}</p><button class="btn sm primary"${ok?'':' disabled'}>填入回复框</button> ${ok?'':`<small>${reason}</small>`}`;
    slot.querySelector('.btn').onclick = ()=>onDraft({ctx:v.ctx,text:v.progress.summary,mids});
  };
  A.actions['aw-clear'] = () => {
    detach();
    if (fresh()) syncDraft('',[]);
  };
  function audience(v) {
    const {targetCid,asOf} = v.ctx;
    return [...new Set(A.membersOf(targetCid).filter(m=>A.isMemberAt(targetCid,m.uid,asOf) && !A.state.sim.left?.[targetCid+'|'+m.uid]).map(m=>m.uid))];
  }
  A.actions['aw-send'] = () => {
    const v = fresh();
    if (!v || !validText(v,draft.text,draft.mids) || byId('awInput').value!==draft.text) {
      A.toast('请检查回复内容、目标及引用权限'); return;
    }
    detach();
    const people = audience(v);
    if (!people.includes(v.ctx.uid)) return;
    dialog = {stamp:stamp(v),input:inputVersion,serial,people:people.join('|')};
    show({title:'确认模拟回复',body:`<b>${name(v.ctx.uid)} → ${esc(channel(v.ctx.targetCid))}</b>
      <p>会话成员 · ${people.map(name).join('、')}</p><p>${esc(v.ctx.eventId)} ${esc(v.ctx.issueId)} · ${esc(v.ctx.asOf)}</p>
      <p class="aw-preview">${esc(draft.text)}</p><small>${esc(draft.mids.join(' '))} 仅计本地提交次数，不发送消息或变更事件状态。</small>`,
      foot:'<button class="btn" data-act="modal-close">取消</button><button class="btn primary" data-act="aw-confirm">已核对受众，模拟提交</button>'});
  };
  A.actions['aw-confirm'] = () => {
    const pending = dialog;
    if (!pending?.stamp) return;
    A.closeModal();
    const v = fresh();
    if (!v || pending.stamp!==stamp(v) || pending.serial!==serial || pending.input!==inputVersion ||
        pending.people!==audience(v).join('|') || byId('awInput').value!==draft.text || !validText(v,draft.text,draft.mids)) {
      A.toast('上下文已变化，未提交'); return;
    }
    submissions++;
    syncDraft('',[]);
    A.toast('已模拟提交 · 本页累计 '+submissions+' 次');
  };

  function taskKey(v,id) {
    return JSON.stringify([stamp(v),id]);
  }
  function taskDialog(task, v) {
    const entry = personal.get(taskKey(v,task.id));
    show({title:'个人待办 · 本地模拟',body:`<div class="aw-range">
      <small>仅在当前视图中保留，不会改派任务或提交工单。</small>
      <label>事项<input class="sel" id="awTaskTitle" value="${esc(entry?.text??task.text)}"></label>
      <label>期限<input class="sel" id="awTaskDate" placeholder="没有依据时留空" value="${esc(entry?.due??task.due)}"></label>
      <small>手动编辑的字段会保留。重新提取只补充未修改的内容。</small>
      </div>`,
      foot:`${entry?'<button class="btn" data-act="aw-remove">取消待办</button>':''}<button class="btn" data-act="aw-extract">重新提取</button><button class="btn primary" data-act="aw-save">确认待办</button>`});
    dialog = {task,key:taskKey(v,task.id),locked:new Set(entry?.locked)};
    for (const id of ['awTaskTitle','awTaskDate']) byId(id).oninput = ()=>dialog.locked.add(id);
  }
  A.actions['aw-personal'] = el => {
    const v = fresh();
    const task = v?.tasks.find(t=>t.id===el.dataset.id && t.owner===v.ctx.uid && t.status!=='completed');
    if (task) taskDialog(task,v);
  };
  function applyTask(action) {
    const pending = dialog;
    const v = fresh();
    if (!pending?.task || !v || pending.key!==taskKey(v,pending.task.id)) return;
    const task = v.tasks.find(t=>t.id===pending.task.id && t.owner===v.ctx.uid);
    if (!task) return;
    if (action==='extract') {
      if (!pending.locked.has('awTaskTitle')) byId('awTaskTitle').value = task.text;
      if (!pending.locked.has('awTaskDate')) byId('awTaskDate').value = task.due;
      A.toast('已核对最新可见依据，保留手动字段');
      return;
    }
    if (action==='save') {
      const text = byId('awTaskTitle').value.trim();
      if (!text) { A.toast('请填写待办事项'); return; }
      personal.set(pending.key,{text,due:byId('awTaskDate').value.trim(),locked:pending.locked});
    } else personal.delete(pending.key);
    A.closeModal();
    byId('awMine').dispatchEvent(new Event('change',{bubbles:true}));
  }
  A.actions['aw-extract'] = ()=>applyTask('extract');
  A.actions['aw-save'] = ()=>applyTask('save');
  A.actions['aw-remove'] = ()=>applyTask('remove');
  A.actions['aw-source'] = el => {
    const v = fresh(), mid = el.dataset.mid;
    const anchor = v?.evidence.find(e=>e.mid===mid);
    if (!anchor) return;
    const records = v.evidence.filter(e=>e.cid===anchor.cid).sort((a,b)=>a.time.localeCompare(b.time));
    const html = records.map(e=>{
      const m = A.msg(e.mid);
      if (!m || m.uid!==e.sender || m.cid!==e.cid || m.time!==e.time) return '';
      return `<article class="aw-record"${e.mid===mid?' id="awAnchor"':''}><b>${name(m.uid)}</b>
        <small>${esc(m.time)} · ${esc(e.mid)}</small><p>${esc(m.text)}</p></article>`;
    }).join('');
    show({title:channel(anchor.cid),body:`<small>原会话定位 · 仅展示本次授权的关联消息</small>${html}`});
    byId('awAnchor')?.scrollIntoView({block:'center'});
  };

  // Explicit, isolated teaching exercise. Never merge these rows into adapter data.
  function exercise(answered=false) {
    if (A.state.uid!=='U011' || state().detail || at()!=='2026-11-13 16:25:00') return;
    const row = A.workEntries('all','').find(r=>r.id==='YS-1102');
    if (!row?.view.evidence.some(e=>e.cid==='C004' && e.mid==='MA000803')) return;
    const sample = {ctx:context('YS-1102','','C004'),
      questions:[
        {id:'SIM-Q1',from:'U008',to:'U011',status:answered?'replied':'open',text:'现场的接续记录能再核对一次吗？'},
        {id:'SIM-Q2',from:'U011',to:'U008',status:'open',text:'监控复测结果方便同步吗？'}
      ].map(q=>({...q,source:'模拟问题',mids:[]})),
      tasks:[{id:'SIM-T1',owner:'U011',status:'assigned',source:'模拟任务',text:'核对三条专线的现场记录',mids:[]}]};
    show({title:'并发事项演示 · 隔离模拟',body:`<small>黄博 · C004 · 11-13 16:25　关闭后清除，不发送或计入业务统计。</small>
      <section class="aw-progress"><b>YS-1102 · ${esc(row.view.title)}</b><div class="aw-line">${tags(sample)}</div></section>
      ${sample.questions.map(q=>`<div class="aw-record">${name(q.from)} → ${name(q.to)} · ${status[q.status]} <small>${q.id} 模拟问题</small><p>${q.text}</p></div>`).join('')}
      <div class="aw-record">黄博 · 待执行 <small>SIM-T1 模拟任务</small><p>${sample.tasks[0].text}</p></div>
      ${answered?'<p>已模拟答复第一问。另一问和任务仍保留。</p>':'<textarea class="sel" id="awExample" aria-label="第一问的模拟回复" placeholder="输入第一问的模拟回复"></textarea>'}`,
      foot:`<button class="btn" data-act="modal-close">退出演示</button>${answered?'':'<button class="btn primary" data-act="aw-practice">模拟答复第一问</button>'}`});
  }
  A.actions['aw-lab'] = ()=>exercise();
  A.actions['aw-practice'] = ()=>{
    if (!byId('awExample')?.value.trim()) { A.toast('请填写模拟答复'); return; }
    exercise(true);
  };
  function summarize(ask) {
    const w = state(), q = (w.q||'').trim();
    const token = q.match(/(?:[a-z]{1,5}-\d+|MA\d{6})/i)?.[0];
    const rows = A.workEntries(w.filter,ask && token ? token : q);
    if (ask && rows.length===1) {
      const issue = rows[0].view.questions.find(item=>item.id===token?.toUpperCase());
      openRow(rows[0],issue?.id);
      if (active) A.actions['aw-assist']({dataset:{mode:'panel'}});
      return;
    }
    show({title:'授权范围摘要',wide:true,body:`<small>本地规则模拟 · 同一身份、会话范围和时段 · ${esc(at())}</small>`+
      (rows.map(r=>`<div class="aw-record"><button class="link" data-act="ev-open" data-ev="${esc(r.id)}">${esc(r.id)} · ${esc(r.view.title)}</button>
        <p>${esc(r.view.progress.summary)}</p><small>${esc(r.view.progress.mids.join('、'))}</small>
        <p>下一步 · ${esc(nextStep(r.view))}</p>
        ${r.view.tasks.map(t=>`<p>${name(t.owner)} · ${esc(t.text)} ${esc(t.due)} <small>${esc(t.mids.join('、'))}</small></p>`).join('')}</div>`).join('')||`<p>${empty}，请尝试事件编号或关键词。</p>`)});
  }
  A.actions['aw-summary'] = ()=>summarize(false);
  A.actions['wb-ai-ask'] = ()=>summarize(true);
})();
