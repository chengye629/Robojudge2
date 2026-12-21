export function adminUI({ s, esc, badge, button, heading, showDialog, notify, render, TASKS, types, ROUND }) {
  const labels = { active: "可领题", paused: "暂停领题", passed: "已通过", pending: "待培训", clear: "正常", flagged: "待核实", excluded: "已剔除" };
  const tones = { active: "ok", passed: "ok", clear: "ok", pending: "wait", flagged: "wait", excluded: "alert" };
  const status = value => badge(labels[value],tones[value]??"");
  const date = value => value ? new Date(value).toLocaleString("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}) : "—";
  const counts = userId => {
    const rows=s.personal(userId);
    return {rows,done:rows.filter(a=>a.status==="submitted").length,remaining:rows.filter(a=>a.status==="draft").length,
      incidents:rows.filter(a=>a.status==="issue").length,last:rows.map(a=>a.submittedAt).filter(Boolean).sort().at(-1)};
  };
  function progress(done,total){
    return `<div class="table-progress"><span>${done} / ${total}</span><div class="progress" role="progressbar" aria-label="提交进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${total?Math.round(done/total*100):0}"><span style="width:${total?100*done/total:0}%"></span></div></div>`;
  }
  function exportJson(){
    const data={round:ROUND, generatedAt:new Date().toISOString(), effectiveCoverage:TASKS.map(t=>({id:t.id,count:s.accepted(t.id).length})), ...s.state};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="机器人标注_演示记录.json";anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function people(host){
    const members=s.state.people;
    host.innerHTML=heading("全员进度","",button("导出 JSON","export",""))+
    `<div class="tiles">
      ${[["标注员",members.length],["已通过培训",members.filter(p=>p.training==="passed").length],
      ["正在标注",members.filter(p=>counts(p.id).remaining>0&&p.status==="active"&&p.qc!=="excluded").length],
      ["QC 待核实",members.filter(p=>p.qc==="flagged").length]].map(([name,n])=>`<div class="panel tile"><span class="secondary">${name}</span><strong>${n}</strong></div>`).join("")}
    </div><section class="panel pad">
      <div class="filters">
      <label><span class="label">找标注员</span><input id="person-search" type="text" placeholder="输入昵称" autocomplete="off"></label>
      <label><span class="label">筛选状态</span><select id="person-filter"><option value="">全部</option><option value="pending">待培训</option><option value="flagged">QC 待核实</option><option value="excluded">QC 已剔除</option><option value="paused">暂停领题</option></select></label>
      </div>
      <div class="table-wrap"><table aria-label="全员进度"><thead><tr><th>姓名</th><th>培训</th><th>账号</th><th>提交 / 已领</th><th>待提交</th><th>报错</th><th>QC</th><th>最近提交</th></tr></thead><tbody id="people-rows"></tbody></table></div>
    </section>`;
    function showRows(){
      const query=host.querySelector("#person-search").value.trim().toLowerCase();
      const filter=host.querySelector("#person-filter").value;
      const visible=members.filter(p=>p.name.toLowerCase().includes(query)&&(!filter||[p.training,p.qc,p.status].includes(filter)));
      host.querySelector("#people-rows").innerHTML=visible.map(p=>{
        const data=counts(p.id);
        return `<tr><td><button type="button" class="person-button" data-person="${esc(p.id)}">${esc(p.name)}</button></td><td>${status(p.training)}</td><td>${status(p.status)}</td><td>${progress(data.done,data.rows.length)}</td><td>${data.remaining}</td><td>${data.incidents}</td><td>${status(p.qc)}</td><td>${date(data.last)}</td></tr>`;
      }).join("")||`<tr><td colspan="8" class="empty">没有匹配的标注员。</td></tr>`;
    }
    host.querySelector("#person-search").oninput=showRows;
    host.querySelector("#person-filter").onchange=showRows;
    host.querySelector("#people-rows").onclick=event=>{
      const id=event.target.closest("[data-person]")?.dataset.person;
      if(id) detail(id);
    };
    host.querySelector("[data-action=export]").onclick=exportJson;
    showRows();
  }

  function detail(id){
    const p=s.personFor(id);
    const data=counts(id);
    const audit=s.state.audits.filter(a=>a.userId===id).slice().reverse();
    const modal=showDialog(p.name,`<div class="person-detail">
      <dl><dt>注册时间</dt><dd>${date(p.createdAt)}</dd><dt>培训</dt><dd>${status(p.training)} ${date(p.trainingAt)}</dd>
      <dt>账号</dt><dd>${status(p.status)}</dd><dt>QC</dt><dd>${status(p.qc)}</dd><dt>提交 / 已领</dt><dd>${data.done} / ${data.rows.length}</dd></dl>
      <div><h3>任务记录</h3><ul class="box-list">${data.rows.map(a=>`<li><button class="person-button" data-record="${esc(a.taskId)}">${esc(a.taskId)} · ${esc(types[TASKS.find(t=>t.id===a.taskId)?.type]??"")}</button> <small>${a.status==="submitted"?"已提交":a.status==="issue"?"已报错":"草稿"} · ${date(a.submittedAt??a.createdAt)}</small></li>`).join("")||"<li>还没有任务。</li>"}</ul></div>
      <div><h3>管理记录</h3><ul class="box-list">${audit.map(a=>`<li><strong>${esc(a.kind)}</strong> <small>${date(a.createdAt)}</small><p>${esc(a.reason)}</p></li>`).join("")||"<li>暂无记录。</li>"}</ul></div>
      <form id="manage-form" class="form-stack">
      <label><span class="label">人员操作</span><select name="action">
      <option value="${p.status==="active"?"paused":"active"}">${p.status==="active"?"暂停领题":"恢复领题"}</option>
      <option value="flagged">标记 QC 待核实</option>
      <option value="excluded">确认 QC 剔除</option><option value="clear">恢复计入 QC</option>
      </select></label>
      <label><span class="label">操作依据</span><textarea name="reason" required maxlength="600" placeholder="填写播放或理由方面的证据"></textarea></label>
      <div class="action-row"><button class="btn primary">记录操作</button></div>
      </form></div>`);
    modal.querySelector("#manage-form").onsubmit=event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget), next=String(form.get("action")), reason=String(form.get("reason")).trim();
      if(!reason){notify("请写明操作依据。");return;}
      s.updatePerson(id,["active","paused"].includes(next)?"status":"qc",next,reason);
      modal.close();render();notify("已记录操作。有效覆盖已更新。");detail(id);
    };
    modal.querySelectorAll("[data-record]").forEach(link=>link.onclick=()=>record(id,link.dataset.record));
  }

  function record(id,taskId){
    const a=s.personal(id).find(row=>row.taskId===taskId);
    const t=TASKS.find(task=>task.id===taskId);
    const votes=Object.entries(a.answers).map(([key,answer])=>{
      const q=t.questions.find(x=>x.id===key);
      const option=q?.options?.find(x=>String(x.value)===String(answer.value))?.label;
      const episodeIndex=a.order.indexOf(answer.value);
      const result=option ?? (episodeIndex>=0?"视频 "+String.fromCharCode(65+episodeIndex):answer.value==="tie"?"并列":answer.value);
      return `<li><strong>${esc(q?.label??key)}${answer.value!=null?" · "+esc(result):""}</strong><p>${esc(answer.reason||"尚未填写理由")}</p>${answer.cue?`<small>证据 ${answer.cue.start.toFixed(1)}–${answer.cue.end.toFixed(1)} 秒</small>`:""}</li>`;
    });
    const watched=Object.entries(a.watches).map(([key,v])=>`<li>${esc(key)} · 播放 ${v.plays} 次 · ${v.ranges.map(([lo,hi])=>lo.toFixed(1)+"–"+hi.toFixed(1)).join("、")||"暂无区间"} 秒</li>`);
    const modal=showDialog(taskId,`<div class="person-detail"><div class="action-row">${button("返回个人记录","back","")}</div>
      ${a.report?`<p class="rule warn">${esc(a.report)}</p>`:""}<div><h3>提交内容</h3><ul class="box-list">${votes.join("")||"<li>尚未填写。</li>"}</ul></div>
      <div><h3>播放记录</h3><ul class="box-list">${watched.join("")||"<li>暂无播放记录。</li>"}</ul></div></div>`);
    modal.querySelector("[data-action=back]").onclick=()=>detail(id);
  }

  function rounds(host){
    const total=TASKS.length;
    const ready=TASKS.filter(t=>s.state.reviewed[t.id]).length;
    const full=TASKS.filter(t=>s.accepted(t.id).length>=ROUND.target).length;
    const open=s.state.roundStatus==="open";
    host.innerHTML=heading("轮次与覆盖",ROUND.title,`<div class="action-row">${button("导出 JSON","export","")}${button(open?"暂停派题":"开放派题","toggle-round",open?"":"primary")}</div>`)
      + `<div class="tiles">${[["派题状态",open?"开放":"暂停"],["材料已审",ready+" / "+total],["已满 3 人",full+" / "+total],["缺少有效标注",TASKS.reduce((sum,t)=>sum+Math.max(0,ROUND.target-s.accepted(t.id).length),0)]].map(([name,n])=>`<div class="panel tile"><span class="secondary">${name}</span><strong>${n}</strong></div>`).join("")}</div>
      <section class="panel pad">
      <div class="section-head"><h2>任务覆盖</h2><span class="secondary">每题 3 名有效标注员</span></div>
      <div class="table-wrap"><table><thead><tr><th>题号</th><th>题型</th><th>材料</th><th>有效 / 目标</th><th>缺标</th><th>结果</th><th>查看</th></tr></thead><tbody>
      ${TASKS.map(t=>{
        const done=s.accepted(t.id).length;
        return `<tr><td>${t.id}</td><td>${types[t.type]}</td><td>${s.state.reviewed[t.id]?badge("已审","ok"):badge("待审","wait")}</td><td>${progress(Math.min(done,ROUND.target),ROUND.target)}</td><td>${Math.max(0,ROUND.target-done)}</td><td>${esc(aggregate(t))}</td><td><button class="person-button" data-task="${t.id}">查看材料</button></td></tr>`;
      }).join("")}</tbody></table></div><p class="notice">后续派题优先补缺。评分按维度取中位数，分类取多数，分歧保留原记录。</p></section>`;
    host.querySelector("[data-action=export]").onclick=exportJson;
    host.querySelector("[data-action=toggle-round]").onclick=()=>{
      if(!open && ready!==total){notify("请先审核该轮的全部材料。");return;}
      s.state.roundStatus=open?"paused":"open";s.persist();render();
      notify(open?"已暂停领取和提交。":"该轮已开放。");
    };
    host.querySelectorAll("[data-task]").forEach(link=>link.onclick=()=>material(link.dataset.task));
  }

  function aggregate(task){
    const rows=s.accepted(task.id);
    if(rows.length<ROUND.target) return "待补齐";
    const answers=task.type==="score"
      ? task.questions.map(q=>rows.map(a=>Number(a.answers[q.id]?.value)).filter(Number.isFinite).sort((a,b)=>a-b))
      : [rows.map(a=>a.answers[task.type==="compare"?"preference":"overall"]?.value).filter(Boolean)];
    if(answers.some(a=>a.length<ROUND.target)) return "待核实";
    if(task.type==="score"){
      const medians=answers.map(values=>(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2);
      return "物理 "+medians[0]+" · 指令 "+medians[1];
    }
    const values=answers[0], counts={};
    for(const value of values) counts[value]=(counts[value]??0)+1;
    const winner=Object.keys(counts).find(k=>counts[k]>values.length/2);
    if(!winner) return "无多数 · 待裁决";
    if(task.type==="compare") return winner==="tie"?"并列":`组内第 ${task.episodes.findIndex(e=>e.id===winner)+1} 局`;
    return winner==="success"?"成功":"失败";
  }

  function material(taskId){
    const t=TASKS.find(task=>task.id===taskId);
    const reports=s.state.assignments.filter(a=>a.taskId===taskId&&a.status==="issue");
    const modal=showDialog(t.id+" · 材料",`<div class="form-stack"><p><strong>${esc(t.prompt)}</strong></p><p>${esc(t.expected)}</p>
      <div class="media-grid double">${t.episodes.flatMap((ep,i)=>ep.views.map(v=>`<div><p class="secondary">第 ${i+1} 局 · ${esc(v.label)}</p><video src="./media/${v.id}.webm" poster="./media/${v.id}.jpg" preload="metadata" controls width="100%" aria-label="样例">${esc(v.label)}</video></div>`)).join("")}</div>
      ${reports.length?`<div class="rule warn">${reports.map(r=>`<p>${esc(r.report)}</p>`).join("")}</div>`:""}
      <p class="secondary">核对题意、预期、画面可见性和同组来源。</p><div class="action-row">${button(s.state.reviewed[t.id]?"退回材料":"确认材料已审","review-material",s.state.reviewed[t.id]?"":"primary")}</div></div>`);
    modal.querySelector("[data-action=review-material]").onclick=()=>{
      s.state.reviewed[t.id]=!s.state.reviewed[t.id];
      if(!s.state.reviewed[t.id])s.state.roundStatus="paused";
      s.persist();modal.close();render();notify(s.state.reviewed[t.id]?"已记为材料通过。":"已退回材料并暂停本轮。");
    };
  }

  return {people,rounds};
}
