import { t as msg, language, demoName } from "./i18n.js?v=8";

import { agreement } from "./agreement.js?v=8";
import { issueText, taskQueue, questionOptions, SCORE_RUBRIC, subscoreSummary } from "./rubric.js?v=8";
import { isQaTask, qaStatus } from "./qa.js?v=8";

export function adminUI({ s, esc, badge, button, heading, showDialog, notify, render, TASKS, types, ROUND, mediaCard, inspectMedia }) {
  const labels = { active: msg("可领题"), paused: msg("暂停领题"), passed: msg("已通过"), pending: msg("未做练习"), clear: msg("正常"), flagged: msg("待核实"), excluded: msg("已剔除") };
  const tones = { active: "ok", passed: "ok", clear: "ok", pending: "wait", flagged: "wait", excluded: "alert" };
  const status = value => badge(labels[value],tones[value]??"");
  const date = value => value ? new Date(value).toLocaleString(language==="en"?"en-US":"zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}) : "—";
  const rowStatus={draft:msg("草稿"),submitted:msg("已提交"),issue:msg("已报错")};
  const filters={type:"",coverage:""};
  const counts = userId => {
    const rows=s.personal(userId);
    return {rows,done:rows.filter(a=>a.status==="submitted").length,remaining:rows.filter(a=>a.status==="draft").length,
      incidents:rows.filter(a=>a.status==="issue").length,last:rows.map(a=>a.submittedAt).filter(Boolean).sort().at(-1)};
  };
  function progress(done,total){
    const percent=total?Math.min(100,Math.round(done/total*100)):0;
    return `<div class="table-progress"><span>${done} / ${total}</span><div class="progress" role="progressbar" aria-label="${msg("提交进度")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div></div>`;
  }
  function exportJson(){
    const qaRecords=TASKS.filter(isQaTask).flatMap(task=>s.accepted(task.id).filter(a=>qaStatus(task,a).ready).flatMap(a=>
      task.questions.filter(q=>q.kind==="qa").map(q=>{
        const answer=a.answers[q.id];
        const videos=a.order.map(id=>task.episodes.find(ep=>ep.id===id)).map(ep=>({
          id:ep.id,views:ep.views.map(view=>({id:view.id,label:view.label,file:`media/${view.id}.webm`}))
        }));
        return {
          taskId:task.id,annotatorId:a.userId,questionId:q.id,question:q.label,expected:task.expected,criterion:q.criterion,
          videos,answer:answer.value,choices:questionOptions(q,a.order),
          evidence:a.order.map(id=>answer.evidence[id]),reason:answer.reason,submittedAt:a.submittedAt
        };
      })
    ));
    const data={round:ROUND,generatedAt:new Date().toISOString(),effectiveCoverage:TASKS.map(t=>({id:t.id,count:s.accepted(t.id).length})),agreement:agreement(TASKS,s.accepted),qaRecords,...s.state};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="Robojudge2-demo-records.json";anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function people(host){
    const members=s.state.people;
    host.innerHTML=heading(msg("全员进度"),"",button(msg("导出 JSON"),"export",""))+
    `<div class="tiles">
      ${[[msg("标注员"),members.length],[msg("练习已通过"),members.filter(p=>p.training==="passed").length],
      [msg("正在标注"),members.filter(p=>counts(p.id).remaining>0&&p.status==="active"&&p.qc!=="excluded").length],
      [msg("QC 待核实"),members.filter(p=>p.qc==="flagged").length]].map(([name,n])=>`<div class="panel tile"><span class="secondary">${name}</span><strong>${n}</strong></div>`).join("")}
    </div><section class="panel pad">
      <div class="filters">
      <label><span class="label">${msg("找标注员")}</span><input id="person-search" type="text" placeholder="${msg("输入昵称")}" autocomplete="off"></label>
      <label><span class="label">${msg("筛选状态")}</span><select id="person-filter"><option value="">${msg("全部")}</option><option value="pending">${msg("未做练习")}</option><option value="flagged">${msg("QC 待核实")}</option><option value="excluded">${msg("QC 已剔除")}</option><option value="paused">${msg("暂停领题")}</option></select></label>
      </div>
      <div class="table-wrap"><table aria-label="${msg("全员进度")}"><thead><tr><th>${msg("姓名")}</th><th>${msg("培训")}</th><th>${msg("账号")}</th><th>${msg("提交 / 已领")}</th><th>${msg("待提交")}</th><th>${msg("报错")}</th><th>QC</th><th>${msg("最近提交")}</th></tr></thead><tbody id="people-rows"></tbody></table></div>
    </section>`;
    function showRows(){
      const query=host.querySelector("#person-search").value.trim().toLowerCase();
      const filter=host.querySelector("#person-filter").value;
      const visible=members.filter(p=>p.name.toLowerCase().includes(query)&&(!filter||[p.training,p.qc,p.status].includes(filter)));
      host.querySelector("#people-rows").innerHTML=visible.map(p=>{
        const data=counts(p.id);
        return `<tr><td><button type="button" class="person-button" data-person="${esc(p.id)}">${esc(demoName(p))}</button></td><td>${status(p.training)}</td><td>${status(p.status)}</td><td>${progress(data.done,data.rows.length)}</td><td>${data.remaining}</td><td>${data.incidents}</td><td>${status(p.qc)}</td><td>${date(data.last)}</td></tr>`;
      }).join("")||`<tr><td colspan="8" class="empty">${msg("没有匹配的标注员。")}</td></tr>`;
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
    const modal=showDialog(demoName(p),`<div class="person-detail">
      <dl><dt>${msg("注册时间")}</dt><dd>${date(p.createdAt)}</dd><dt>${msg("培训")}</dt><dd>${status(p.training)} ${date(p.trainingAt)}</dd>
      <dt>${msg("账号")}</dt><dd>${status(p.status)}</dd><dt>QC</dt><dd>${status(p.qc)}</dd><dt>${msg("提交 / 已领")}</dt><dd>${data.done} / ${data.rows.length}</dd></dl>
      <div><h3>${msg("任务记录")}</h3><ul class="box-list">${data.rows.map(a=>`<li><button class="person-button" data-record="${esc(a.taskId)}">${esc(a.taskId)} · ${esc(types[taskQueue(TASKS.find(t=>t.id===a.taskId))]??"")}</button> <small>${a.status==="submitted"?msg("已提交"):a.status==="issue"?msg("已报错"):msg("草稿")} · ${date(a.submittedAt??a.createdAt)}</small></li>`).join("")||msg("<li>还没有任务。</li>")}</ul></div>
      <div><h3>${msg("管理记录")}</h3><ul class="box-list">${audit.map(a=>`<li><strong>${esc(msg(a.kind))}</strong> <small>${date(a.createdAt)}</small><p>${esc(a.reason)}</p></li>`).join("")||msg("<li>暂无记录。</li>")}</ul></div>
      <form id="manage-form" class="form-stack">
      <label><span class="label">${msg("人员操作")}</span><select name="action">
      <option value="${p.status==="active"?"paused":"active"}">${p.status==="active"?msg("暂停领题"):msg("恢复领题")}</option>
      <option value="flagged">${msg("标记 QC 待核实")}</option>
      <option value="excluded">${msg("确认 QC 剔除")}</option><option value="clear">${msg("恢复计入 QC")}</option>
      </select></label>
      <label><span class="label">${msg("操作依据")}</span><textarea name="reason" required maxlength="600" placeholder="${msg("填写已经核实的具体情况")}"></textarea></label>
      <p id="qc-guidance" class="rule warn" hidden>${msg("确认没看完，或多次填写与画面无关的内容，再剔除。和别人打分不同，照常保留。")}</p>
      <div class="action-row"><button class="btn primary">${msg("记录操作")}</button></div>
      </form></div>`);
    modal.querySelector("select[name=action]").onchange=event=>{
      modal.querySelector("#qc-guidance").hidden=event.currentTarget.value!=="excluded";
    };
    modal.querySelector("#manage-form").onsubmit=event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget), next=String(form.get("action")), reason=String(form.get("reason")).trim();
      if(!reason){notify(msg("请写明操作依据。"));return;}
      try{s.updatePerson(id,["active","paused"].includes(next)?"status":"qc",next,reason);}
      catch(error){notify(error.message);return;}
      modal.close();render();notify(msg("已保存。"));detail(id);
    };
    modal.querySelectorAll("[data-record]").forEach(link=>link.onclick=()=>record(id,link.dataset.record));
  }

  function record(id,taskId,back=()=>detail(id),backLabel=msg("返回个人记录")){
    const a=s.personal(id).find(row=>row.taskId===taskId);
    const t=TASKS.find(task=>task.id===taskId);
    const votes=Object.entries(a.answers).map(([key,answer])=>{
      const q=t.questions.find(x=>x.id===key);
      const option=q&&questionOptions(q,a.order).find(x=>String(x.value)===String(answer.value))?.label;
      const episodeIndex=a.order.indexOf(answer.value);
      const summary=subscoreSummary(q,answer);
      const result=q?.diagnostics?String(answer.value)+" "+msg("分")+(a.scoreRubric===SCORE_RUBRIC && option?" · "+option:""):option ?? (episodeIndex>=0?msg("视频 ")+String.fromCharCode(65+episodeIndex):answer.value==="tie"?msg("并列"):answer.value);
      const evidence=a.order.map(episodeId=>answer.evidence?.[episodeId]).filter(clip=>
        clip && Number.isFinite(clip.start) && Number.isFinite(clip.end) && clip.end>clip.start);
      const replay=evidence.map(clip=>{
        const label=t.type==="compare"?msg("视频 ")+String.fromCharCode(65+a.order.indexOf(clip.episodeId))+" · ":"";
        const range=clip.mode==="whole"?msg("整段"):`${clip.start.toFixed(1)}–${clip.end.toFixed(1)} ${msg("秒")}`;
        return `<button type="button" class="btn quiet tiny" data-evidence-question="${esc(key)}" data-evidence-episode="${esc(clip.episodeId)}">${esc(label+range)}</button>`;
      }).join("");
      return `<li><strong>${esc(q?.label??key)}${answer.value!=null?" · "+esc(result):""}</strong>${summary?`<p class="rating-summary">${esc(summary)}</p>`:""}<p>${esc(answer.reason||msg("尚未填写理由"))}</p>${replay}${answer.cue?`<button type="button" class="btn quiet tiny" data-record-cue="${esc(key)}">${msg("回放")} ${answer.cue.start.toFixed(1)}–${answer.cue.end.toFixed(1)} ${msg("秒")}</button>`:""}</li>`;
    });
    const episodes=a.order.map((key,index)=>({episode:t.episodes.find(ep=>ep.id===key),label:t.type==="compare"?msg("视频 ")+String.fromCharCode(65+index):msg("视频")}));
    const watched=episodes.flatMap(({episode,label})=>episode.views.map(view=>{
      const v=a.watches[view.id];
      const ranges=v?.ranges?.map(([lo,hi])=>lo.toFixed(1)+"–"+hi.toFixed(1)+msg(" 秒")).join("、") || msg("未记录播放区间");
      return `<li>${esc(label+" · "+view.label)} ${msg("· 播放")} ${v?.plays??0} ${msg("次 ·")} ${ranges}</li>`;
    }));
    const modal=showDialog(demoName(s.personFor(id))+" · "+taskId,`<div class="person-detail"><div class="action-row">${button(backLabel,"back","")} ${badge(rowStatus[a.status],a.status==="submitted"?"ok":"")}${t.type==="score"&&a.status==="submitted"&&a.scoreRubric!==SCORE_RUBRIC?badge(msg("旧版量表")):""}</div>
      ${a.report?`<p class="rule warn">${esc(issueText(a))}</p>`:""}<div class="review-grid">
      <div class="stack">${episodes.map(({episode,label})=>mediaCard(episode,label,esc,true)).join("")}</div>
      <div class="stack"><div><h3>${msg("提交内容")}</h3><ul class="box-list">${votes.join("")||msg("<li>尚未填写。</li>")}</ul></div>
      <div><h3>${msg("原始播放记录")}</h3><ul class="box-list">${watched.join("")}</ul></div></div></div></div>`,true);
    modal.querySelector("[data-action=back]").onclick=back;
    const playCue=inspectMedia(episodes);
    modal.querySelectorAll("[data-record-cue]").forEach(link=>link.onclick=()=>playCue(a.answers[link.dataset.recordCue].cue));
    modal.querySelectorAll("[data-evidence-episode]").forEach(link=>link.onclick=()=>
      playCue(a.answers[link.dataset.evidenceQuestion].evidence[link.dataset.evidenceEpisode]));
  }

  function rounds(host){
    const total=TASKS.length;
    const ready=TASKS.filter(t=>s.state.reviewed[t.id]).length;
    const full=TASKS.filter(t=>s.accepted(t.id).length>=ROUND.target).length;
    const open=s.state.roundStatus==="open";
    host.innerHTML=heading(msg("轮次与覆盖"),ROUND.title,`<div class="action-row">${button(msg("导出 JSON"),"export","")}${button(open?msg("暂停派题"):msg("开放派题"),"toggle-round",open?"":"primary")}</div>`)
      + `<div class="tiles">${[[msg("派题状态"),open?msg("开放"):msg("暂停")],[msg("材料已审"),ready+" / "+total],[msg("已满 3 人"),full+" / "+total],[msg("缺少有效标注"),TASKS.reduce((sum,t)=>sum+Math.max(0,ROUND.target-s.accepted(t.id).length),0)]].map(([name,n])=>`<div class="panel tile"><span class="secondary">${name}</span><strong>${n}</strong></div>`).join("")}</div>
      <section class="panel pad">
      <div class="section-head"><h2>${msg("任务覆盖")}</h2><span class="secondary">${msg("每题 3 名有效标注员")}</span></div>
      <div class="filters">
      <label><span class="label">${msg("题型")}</span><select id="coverage-type"><option value="">${msg("全部题型")}</option>${Object.entries(types).map(([value,label])=>`<option value="${value}">${label}</option>`).join("")}</select></label>
      <label><span class="label">${msg("任务状态")}</span><select id="coverage-status"><option value="">${msg("全部状态")}</option><option value="missing">${msg("待补标")}</option><option value="complete">${msg("已满 3 人")}</option><option value="issue">${msg("有材料问题")}</option></select></label>
      </div>
      <div class="table-wrap"><table><thead><tr><th>${msg("题号")}</th><th>${msg("题型")}</th><th>${msg("材料")}</th><th>${msg("有效 / 目标")}</th><th>${msg("缺标")}</th><th>${msg("结果")}</th><th>${msg("查看")}</th></tr></thead><tbody>
      </tbody></table></div></section>
      ${agreementPanel()}`;
    const tableBody=host.querySelector("tbody");
    const typeSelect=host.querySelector("#coverage-type"), statusSelect=host.querySelector("#coverage-status");
    typeSelect.value=filters.type;statusSelect.value=filters.coverage;
    function updateCoverage(){
      filters.type=typeSelect.value;filters.coverage=statusSelect.value;
      tableBody.innerHTML=TASKS.filter(t=>{
        if(filters.type && taskQueue(t)!==filters.type)return false;
        const done=s.accepted(t.id).length;
        if(filters.coverage==="missing")return done<ROUND.target;
        if(filters.coverage==="complete")return done>=ROUND.target;
        if(filters.coverage==="issue")return !s.state.reviewed[t.id] || s.state.assignments.some(a=>a.taskId===t.id && a.status==="issue");
        return true;
      }).map(t=>{
        const done=s.accepted(t.id).length;
        const reported=s.state.assignments.filter(a=>a.taskId===t.id && a.status==="issue").length;
        return `<tr><td>${t.id}</td><td>${types[taskQueue(t)]}</td><td>${s.state.reviewed[t.id]?badge(msg("已审"),"ok"):badge(msg("待审"),"wait")} ${reported?badge(reported+msg(" 条报错"),"wait"):""}</td><td>${progress(done,ROUND.target)}</td><td>${Math.max(0,ROUND.target-done)}</td><td>${esc(aggregate(t))}</td><td><div class="inline"><button class="person-button" data-submissions="${t.id}">${msg("标注记录")}</button><button class="person-button" data-task="${t.id}">${msg("材料")}</button></div></td></tr>`;
      }).join("")||msg("<tr><td colspan=\"7\" class=\"empty\">没有匹配的任务。</td></tr>");
    }
    typeSelect.onchange=updateCoverage;statusSelect.onchange=updateCoverage;
    tableBody.onclick=event=>{
      const action=event.target.closest("button");
      if(action?.dataset.task)material(action.dataset.task);
      if(action?.dataset.submissions)taskRecords(action.dataset.submissions);
    };
    updateCoverage();
    host.querySelector("[data-action=export]").onclick=exportJson;
    host.querySelector("[data-action=toggle-round]").onclick=()=>{
      if(!open && ready!==total){notify(msg("请先审核该轮的全部材料。"));return;}
      s.state.roundStatus=open?"paused":"open";s.persist();render();
      notify(open?msg("已暂停领取和提交。"):msg("该轮已开放。"));
    };
  }

  function taskRecords(taskId){
    const rows=s.state.assignments.filter(a=>a.taskId===taskId);
    const eligible=new Set(s.accepted(taskId).map(a=>a.userId));
    const pane=showDialog(taskId+msg(" · 标注记录"),`<div class="person-detail">
      <div class="inline">${badge(msg("有效 ")+eligible.size+" / "+ROUND.target,eligible.size>=ROUND.target?"ok":"wait")}</div>
      <ul class="box-list">${rows.map(a=>`<li><div class="inline"><button class="person-button" data-reviewer="${esc(a.userId)}">${esc(demoName(s.personFor(a.userId))??a.userId)}</button>
      ${badge(rowStatus[a.status],a.status==="submitted"?"ok":"")}
      ${a.status==="submitted"&&!eligible.has(a.userId)?badge(msg("未计入覆盖"),"alert"):""}<small>${date(a.submittedAt??a.createdAt)}</small></div></li>`).join("")||msg("<li>尚无标注记录。</li>")}</ul></div>`);
    pane.querySelectorAll("[data-reviewer]").forEach(link=>link.onclick=()=>record(link.dataset.reviewer,taskId,()=>taskRecords(taskId),msg("返回任务记录")));
  }

  function agreementPanel(){
    const stats=agreement(TASKS,s.accepted);
    const percent=(count,total)=>total?Math.round(100*count/total)+"%":"—";
    return `<details class="panel pad agreement-panel"><summary><strong>${msg("标注者一致性")}</strong></summary>
      <p class="notice">${msg("同一题有两份有效标注就能比较。三个人答同一题，会比较三对。")}</p><div class="table-wrap"><table><thead><tr><th>${msg("题目")}</th><th>${msg("题数")}</th><th>${msg("配对数")}</th><th>${msg("完全一致")}</th><th>${msg("相差一档以内")}</th><th>${msg("不适用")}</th></tr></thead><tbody>
      ${stats.map(m=>`<tr><td>${esc(m.label)}</td><td>${m.items}</td><td>${m.pairs}</td><td>${percent(m.exact,m.pairs)}</td><td>${m.ordinal?percent(m.adjacent,m.pairs):"—"}</td><td>${m.notApplicable?m.notApplicable+" / "+m.answers:"—"}</td></tr>`).join("")}</tbody></table></div></details>`;
  }

  function aggregate(task){
    const rows=s.accepted(task.id);
    if(rows.length<ROUND.target) return msg("待补齐");
    const qaQuestion=task.questions.find(q=>q.kind==="qa");
    if(task.type==="score"){
      const current=rows.filter(a=>a.scoreRubric===SCORE_RUBRIC);
      const comparable=current.length?current:rows;
      if(comparable.length<ROUND.target)return msg("同一量表达到 3 份后再汇总");
      const answers=task.questions.map(q=>comparable.map(a=>Number(a.answers[q.id]?.value)).filter(Number.isFinite).sort((a,b)=>a-b));
      if(answers.some(values=>values.length<ROUND.target))return msg("待核实");
      const medians=answers.map(values=>(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2);
      const result=msg("物理 ")+medians[0]+msg(" · 指令 ")+medians[1];
      return current.length?result:msg("旧版量表")+" · "+result;
    }
    const values=rows.map(a=>a.answers[qaQuestion?.id??(task.type==="compare"?"preference":"overall")]?.value).filter(Boolean);
    if(values.length<ROUND.target)return msg("待核实");
    const counts={};
    for(const value of values) counts[value]=(counts[value]??0)+1;
    const winner=Object.keys(counts).find(k=>counts[k]>values.length/2);
    if(!winner) return msg("无多数 · 待裁决");
    if(task.type==="compare") return winner==="tie"?msg("并列"):`${msg("组内第")} ${task.episodes.findIndex(e=>e.id===winner)+1} ${msg("局")}`;
    if(qaQuestion)return questionOptions(qaQuestion,task.episodes.map(ep=>ep.id)).find(choice=>choice.value===winner)?.label??winner;
    return winner==="success"?msg("成功"):msg("失败");
  }

  function material(taskId){
    const t=TASKS.find(task=>task.id===taskId);
    const reports=s.state.assignments.filter(a=>a.taskId===taskId&&a.status==="issue");
    const episodes=t.episodes.map((episode,i)=>({episode,label:msg("第 ")+(i+1)+msg(" 局")}));
    const qa=t.questions.find(q=>q.kind==="qa");
    const reference=s.state.qaReferences[t.id];
    const qaForm=qa?`<form data-qa-reference class="form-stack panel pad">
      <div><h3>${msg("预期结果和判定规则")}</h3><p>${esc(qa.label)}</p><p>${esc(qa.criterion)}</p></div>
      <label><span class="label">${msg("参考答案")}</span><select name="reference" required><option value="">${msg("未填写")}</option>
      ${questionOptions(qa,t.episodes.map(ep=>ep.id)).map(choice=>{
        const label=episodes.find(({episode})=>episode.id===choice.value)?.label??choice.label;
        return `<option value="${esc(choice.value)}" ${reference?.value===choice.value?"selected":""}>${esc(label)}</option>`;
      }).join("")}</select></label>
      <label><span class="label">${msg("参考理由")}</span><textarea name="reason" maxlength="800" required>${esc(reference?.reason)}</textarea></label>
      <div><button type="submit" class="btn">${msg("保存参考答案")}</button></div>
    </form>`:"";
    const modal=showDialog(t.id+msg(" · 材料"),`<div class="form-stack"><p><strong>${esc(t.prompt)}</strong></p><p>${esc(t.expected)}</p>
      <div class="media-grid ${episodes.length>1?"double":""}">${episodes.map(({episode,label})=>mediaCard(episode,label,esc,true)).join("")}</div>
      ${reports.length?`<div class="rule warn">${reports.map(r=>`<p>${esc(issueText(r))}</p>`).join("")}</div>`:""}
      ${qaForm}<p class="secondary">${msg("检查题目是否清楚，视频里能不能看清要判的事，同一组是不是同一来源。")}</p><div class="action-row">${button(s.state.reviewed[t.id]?msg("退回材料"):msg("确认材料已审"),"review-material",s.state.reviewed[t.id]?"":"primary")}</div></div>`,true);
    inspectMedia(episodes);
    const referenceForm=modal.querySelector("[data-qa-reference]");
    if(referenceForm)referenceForm.onsubmit=event=>{
      event.preventDefault();
      const data=new FormData(referenceForm),value=String(data.get("reference")),reason=String(data.get("reason")).trim();
      if(!value||!reason){notify(msg("先选一个参考答案并写明理由。"));return;}
      const previous=s.state.qaReferences[t.id];
      s.state.qaReferences[t.id]={value,reason,updatedAt:new Date().toISOString(),updatedBy:s.admin.id};
      if(!s.persist()){
        if(previous)s.state.qaReferences[t.id]=previous;
        else delete s.state.qaReferences[t.id];
        notify(msg("参考答案保存失败。"));return;
      }
      notify(msg("参考答案已保存。"));
    };
    modal.querySelector("[data-action=review-material]").onclick=()=>{
      if(!s.state.reviewed[t.id] && qa && !s.state.qaReferences[t.id]){
        notify(msg("请先保存 QA 的参考答案。"));return;
      }
      s.state.reviewed[t.id]=!s.state.reviewed[t.id];
      if(!s.state.reviewed[t.id])s.state.roundStatus="paused";
      s.persist();modal.close();render();notify(s.state.reviewed[t.id]?msg("已记为材料通过。"):msg("已退回材料并暂停本轮。"));
    };
  }

  return {people,rounds};
}
