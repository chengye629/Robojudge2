import { t as msg, languagePicker, bindLanguagePicker, localeURL, demoName } from "./i18n.js?v=8";
import { isQaTask, qaStatus } from "./qa.js?v=8";
import { qaEvidenceMarkup, qaFlowMarkup, bindQaEvidence } from "./qa-fields.js?v=8";

(async function setup() {
  const s = await import("./store.js?v=8");
  const { ROUND, TASKS, TRAINING, types, taskQueue, questionOptions, issueCategories, issueText, SCORE_RUBRIC, SUBSCORE_OPTIONS, axisComplete, missingSubscores, subscoreSummary } = await import("./rubric.js?v=8");
  const { attachPlayer, finished, mediaCard } = await import("./player.js?v=4");
  const { adminUI } = await import("./admin.js?v=8");
  const app = document.querySelector("#app");
  document.querySelector(".skiplink").textContent=msg("跳到内容");
  const modal = document.querySelector("#modal");
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const badge = (label, kind="") => `<span class="badge ${kind}">${esc(label)}</span>`;
  const button = (label, action, kind="") => `<button type="button" class="btn ${kind}" data-action="${action}">${esc(label)}</button>`;
  const guideLinks = () => `<div class="action-row"><a class="btn" href="${localeURL("./training.html")}" target="_blank" rel="noopener">${msg("培训材料")}</a></div>`;
  const heading = (title, copy="", extra="") => `<div class="page-heading"><div><h1>${esc(title)}</h1>${copy?`<p class="secondary">${esc(copy)}</p>`:""}</div>${extra}</div>`;
  const videoLabel = (index, task) => task.type==="compare" ? msg("视频 ")+String.fromCharCode(65+index) : msg("视频");
  const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>1);
  let user = s.userId(), players = [], toastTimer, dialogPlayers = [];
  if (!s.personFor(user) && user !== s.admin.id) user = null;
  const routeKey="robot-annotation-demo-view";
  const taskKey=queue=>routeKey+"-task-"+queue;
  const savedView=sessionStorage.getItem(routeKey);
  if(savedView==="stages"){
    const legacy=TASKS.find(t=>t.type==="stages"&&s.personal(user).some(a=>a.taskId===t.id&&a.status==="draft"));
    if(legacy)sessionStorage.setItem(taskKey("score"),legacy.id);
    sessionStorage.setItem(routeKey,"score");
  }
  const availableViews=user===s.admin.id?["people","rounds"]:[...Object.keys(types),"training","practice","mine"];
  let view=availableViews.includes(savedView)?savedView:
    user===s.admin.id?"people":"score";

  function notify(message){
    const node = $("#announce");
    clearTimeout(toastTimer);
    node.textContent = message;
    node.hidden = false;
    toastTimer = setTimeout(() => {node.hidden=true;}, 3800);
  }
  function stopDialogPlayback() {
    dialogPlayers.forEach(p=>p.controller.dispose());
    dialogPlayers=[];
  }
  function showDialog(title, body, wide=false) {
    stopDialogPlayback();
    if (modal.open) modal.close();
    modal.classList.toggle("wide-dialog",wide);
    modal.innerHTML = `<div class="dialog-head"><h2 id="modal-title">${esc(title)}</h2>${button(msg("关闭"),"close","quiet")}</div><div class="dialog-body">${body}</div>`;
    modal.querySelector("[data-action=close]").onclick = () => modal.close();
    modal.showModal();
    return modal;
  }

  function inspectMedia(episodes) {
    dialogPlayers=episodes.map(({episode,label})=>({
      id:episode.id,
      controller:attachPlayer(modal.querySelector(`[data-episode="${episode.id}"]`),episode,label,{},()=>{},notify,()=>{
        dialogPlayers.filter(p=>p.id!==episode.id).forEach(p=>p.controller.pause());
      })
    }));
    return cue=>dialogPlayers.find(p=>p.id===cue.episodeId)?.controller.preview(cue);
  }
  const admin = adminUI({s,esc,badge,button,heading,showDialog,notify,render,TASKS,types,ROUND,mediaCard,inspectMedia});
  modal.addEventListener("close", () => {if (!modal.open) stopDialogPlayback();});

  function header(person){
    const nav = person?.id===s.admin.id ? [["people",msg("全员进度")],["rounds",msg("轮次与覆盖")]] :
      [["score",types.score],["compare",types.compare],["training",msg("培训")],["mine",msg("我的记录")]];
    return `<header class="topbar"><div class="header-inner">
      <div class="brand"><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 5h14v14H5zM9 9h6v6H9zM2 9h3m-3 6h3m14-6h3m-3 6h3"/></svg></span>Robojudge2</div>
      ${person?`<nav class="nav" aria-label="${msg("主导航")}">${nav.map(([id,name])=>`<button type="button" data-view="${id}" ${view===id||id==="training"&&view==="practice"?'aria-current="page"':""}>${name}</button>`).join("")}</nav>
      <div class="account">${languagePicker()}<span class="name">${esc(demoName(person))}</span>${button(msg("退出"),"sign-out","quiet")}</div>`:`<div class="account">${languagePicker()}<span class="badge">${msg("演示版")}</span></div>`}</div></header>`;
  }
  function selectActor(id){
    user = id;
    s.signIn(id);
    navigate(id===s.admin.id ? "people" : "score");
  }
  function entry(){
    $("#main").innerHTML = `<section class="hero"><h1>Robojudge2</h1>
      <div class="entry-grid">
        <div class="panel entry-card"><h2>${msg("标注员")}</h2><p>${msg("单视频标注和视频比较。")}</p><div class="action-row">${button(msg("注册演示账号"),"register","primary")}${button(msg("登录"),"login")}${button(msg("快速体验"),"demo","quiet")}</div></div>
        <div class="panel entry-card"><h2>${msg("管理员")}</h2><p>${msg("查看全员进度、培训、QC 和任务覆盖。")}</p><div class="action-row">${button(msg("体验管理员"),"admin","primary")}</div></div>
      </div><div class="entry-guide">${guideLinks()}<p class="entry-note">${msg("演示记录只存在这台电脑的浏览器里。")}</p></div>
      <div class="panel entry-video"><img alt="${msg("桌面机械臂、彩色方块和托盘")}" src="./media/s01.jpg"></div></section>`;
    $("[data-action=register]").onclick = () => actorForm(true);
    $("[data-action=login]").onclick = () => actorForm(false);
    $("[data-action=demo]").onclick = () => selectActor("demo-member");
    $("[data-action=admin]").onclick = () => selectActor(s.admin.id);
  }
  function actorForm(creating){
    const pane = showDialog(creating?msg("注册演示账号"):msg("登录演示账号"), `<form class="form-stack">
      <label><span class="label">${msg("演示昵称")}</span><input type="text" name="nickname" maxlength="30" required autocomplete="off" autofocus></label>
      <p role="alert" class="error" hidden></p><div class="action-row"><button class="btn primary">${creating?msg("注册并开始标注"):msg("登录")}</button></div></form>`);
    pane.querySelector("form").onsubmit = event => {
      event.preventDefault();
      const name = String(new FormData(event.currentTarget).get("nickname")).trim();
      try {
        const person = creating ? s.register(name) : s.state.people.find(p=>p.name.toLowerCase()===name.toLowerCase());
        if (!person) throw new Error(msg("这个浏览器没有该演示账号。"));
        pane.close();selectActor(person.id);
      } catch (error) {
        const node = pane.querySelector("[role=alert]");
        node.textContent = error.message;
        node.hidden = false;
      }
    };
  }

  function context(task){
    return `<div class="context"><p><strong>${msg("指令")}</strong> ${esc(task.prompt)}</p><p><strong>${msg("预期结果")}</strong> ${esc(task.expected)}</p></div>`;
  }
  function cueLabel(cue, assignment, task){
    const index = assignment.order.indexOf(cue.episodeId);
    return `${task.type==="compare"?videoLabel(index,task)+" · ":""}${cue.start.toFixed(1)}–${cue.end.toFixed(1)} ${msg("秒")}`;
  }

  function question(q, assignment, task){
    const answer = assignment.answers[q.id] ?? {};
    const choices = questionOptions(q,assignment.order);
    const qa=q.kind==="qa";
    const episodes=assignment.order.map((id,index)=>({episode:task.episodes.find(ep=>ep.id===id),index}));
    const diagnostics=q.diagnostics?`<div class="diagnostics"><div class="diagnostics-heading">
      <h3 class="label">${msg("分项评分")}</h3>
      <p>${SUBSCORE_OPTIONS.map(o=>o.value+" "+esc(o.label)).join(" · ")}</p></div>
      ${q.diagnostics.map(item=>`<div class="diagnostic-row" role="radiogroup" aria-labelledby="d-${item.id}" aria-describedby="hint-${item.id}">
        <div><strong id="d-${item.id}">${esc(item.label)}</strong><p id="hint-${item.id}">${esc(item.criterion)}</p></div>
        <div class="diagnostic-options">${SUBSCORE_OPTIONS.map(o=>`<label class="option"><input type="radio" name="sub-${q.id}-${item.id}" data-axis="${q.id}" data-subscore="${item.id}" value="${o.value}" aria-label="${esc(o.value+" "+o.label)}" ${o.value===answer.subscores?.[item.id]?"checked":""}><span aria-hidden="true"><strong>${o.value}</strong></span></label>`).join("")}</div>
      </div>`).join("")}</div>`:"";
    const reasonHint=qa?"写出你看到什么，为什么能支持你的答案。":q.diagnostics?"写出支持三项判断的画面。":"写清哪个东西、发生了什么";
    return `<section class="panel question"><div class="question-title"><h2 id="q-${q.id}">${esc(q.label)}</h2></div>
      <p class="criterion">${esc(q.criterion)}</p><p class="rule stage-hint" data-stage-hint="${q.id}" hidden></p><fieldset data-question="${q.id}" aria-labelledby="q-${q.id}" disabled>
      ${qa?`<h3 class="qa-label">${msg("选一个答案")}</h3>`:q.diagnostics?`<div class="diagnostics-heading"><h3 class="label">${msg("总分")}</h3><p>${msg("总分单独判断。")}</p></div>`:""}
      <div class="options ${qa?"qa-options":""}" style="--cols:${choices.length}">${choices.map(o=>`<label class="option"><input type="radio" name="pick-${q.id}" data-answer="${q.id}" value="${esc(o.value)}" ${String(o.value)===String(answer.value)?"checked":""}><span>${Number.isInteger(o.value)?`<strong>${o.value}</strong>`:""}${esc(o.label)}</span></label>`).join("")}</div>
      ${Number.isInteger(choices[0]?.value)?`<details class="anchor-details"><summary>${msg("每档判定说明")}</summary><dl>${choices.map(o=>`<dt>${o.value} ${msg("分")}</dt><dd>${esc(o.detail)}</dd>`).join("")}</dl></details>`:""}
      ${diagnostics}
      ${qa?qaEvidenceMarkup(q,answer,episodes,index=>videoLabel(index,task),esc):""}
      <label class="label" for="reason-${q.id}">${msg(qa?"为什么选这个答案？":"理由")}</label><textarea id="reason-${q.id}" data-reason="${q.id}" spellcheck="false" maxlength="800" placeholder="${msg(reasonHint)}">${esc(answer.reason)}</textarea>
      ${qa?"":`<div class="cue-row">${task.type==="compare"?`<select data-cue-source="${q.id}" aria-label="${msg("证据视频")}">${assignment.order.map((id,i)=>`<option value="${id}">${videoLabel(i,task)}</option>`).join("")}</select>`:""}
      <button class="btn quiet tiny" type="button" data-capture="${q.id}">${msg("标记当前片段")}</button><button class="btn quiet tiny" type="button" data-preview="${q.id}" ${answer.cue?"":"hidden"}>${answer.cue?cueLabel(answer.cue,assignment,task):""}</button>
      <button class="btn quiet tiny" type="button" data-clear-cue="${q.id}" ${answer.cue?"":"hidden"}>${msg("移除证据")}</button>
      </div>`}</fieldset></section>`;
  }

  function work(task, assignment){
    const host = $("#main"), training = task.type==="training";
    const order = assignment.order.map(id=>task.episodes.find(e=>e.id===id));
    const scored=task.type==="score";
    const physics=task.questions.find(q=>q.id==="physics");
    const first=scored && (!assignment.physicsLocked || assignment.scoreRubric!==SCORE_RUBRIC ||
      !axisComplete(physics,assignment.answers.physics));
    const qa=isQaTask(task);
    const person = s.personFor(user);
    const queue=taskQueue(task);
    const completed = s.personal(user).filter(a=>a.status==="submitted"&&taskQueue(TASKS.find(t=>t.id===a.taskId))===queue).length;
    const required = first ? [physics] : task.questions;
    const allViews = order.flatMap(ep=>ep.views);
    const watched = () => allViews.every(v=>finished(assignment.watches[v.id]));
    const missing = () => qa?!qaStatus(task,assignment).ready:required.some(q=>{
      const answer=assignment.answers[q.id];
      return scored?!axisComplete(q,answer):answer?.value==null || !answer?.reason?.trim();
    });
    const sortedQuestions = task.questions.filter(q=>task.type!=="score" || first&&q.id==="physics" || !first&&q.id==="instruction");
    const watchLabel = task.type==="compare"?msg("每局视频"):task.type==="stages"?msg("两个固定视角"):msg("视频");
    host.innerHTML = heading(training?msg("演示练习"):types[queue],"",`<div class="page-meta">${training?guideLinks():badge(task.id)+badge(msg("已交 ")+completed+msg(" 题"))}${!training&&!qa?button(msg("QA 示例"),"qa"):""}${button(msg("报告问题"),"report")}</div>`)
      + `<div class="layout"><div class="stack media-column">${task.type==="compare"?`<div class="panel pad">${context(task)}</div>`:""}
      <div class="media-grid ${order.length>1?"double":""}">${order.map((ep,i)=>mediaCard(ep,videoLabel(i,task),esc)).join("")}</div>
      <div id="watch-note" class="rule"></div></div><div class="question-stack">
      ${training?`<div class="rule">${context(task)}</div>`:""}
      ${scored&&!first?`<div class="panel locked"><strong>${msg("物理合理性 ·")} ${esc(assignment.answers.physics.value)} ${msg("分")}</strong>
      <p class="rating-summary">${esc(subscoreSummary(physics,assignment.answers.physics))}</p>
      <div class="score-context"><img src="./media/${esc(order[0].views[0].id)}.jpg" alt="${msg("对照首帧")}">${context(task)}</div></div>`:""}
      ${task.type==="stages"?`<div class="panel pad"><h2>${msg("按步骤判断")}</h2>${context(task)}<p class="secondary">${msg("做了但没做成，选「失败」。没做到这一步，选「不适用」。")}</p></div>`:""}
      ${qa?`<div class="panel pad">${qaFlowMarkup()}${task.type==="compare"?"":context(task)}</div>`:""}
      ${sortedQuestions.map(q=>question(q,assignment,task)).join("")}
      ${first?`<div class="panel locked"><strong>${msg("指令完成度")}</strong><span class="secondary">${msg("确认物理评分后，查看指令和首帧。")}</span></div>`:""}
      <div class="panel final-bar"><div><span id="requirements"></span><small id="saved">${msg("草稿保存在本浏览器")}</small></div><button type="button" id="submit" class="btn primary" disabled>${training?msg("提交练习"):first?msg("确认物理评分"):msg("提交并继续")}</button></div>
      <p class="error" role="alert" id="task-error" hidden></p></div></div>`;
    let updateQa=()=>{};
    function stageChoices(id, allowed, hint=""){
      const field=host.querySelector(`[data-question="${id}"]`);
      const selection=assignment.answers[id];
      field.querySelectorAll("input[type=radio]").forEach(input=>{
        const disabled=allowed!==null && !allowed.includes(input.value);
        input.disabled=disabled;
        if(disabled && input.checked)input.checked=false;
      });
      if(allowed!==null && selection?.value && !allowed.includes(selection.value))delete selection.value;
      const explanation=host.querySelector(`[data-stage-hint="${id}"]`);
      explanation.textContent=hint;
      explanation.hidden=!hint;
    }
    function gate(){
      const ready=watched();
      const notWatched=allViews.filter(v=>!finished(assignment.watches[v.id])).length;
      $("#watch-note").textContent=ready?msg("已看完"):msg("还有 ")+notWatched+msg(" 路画面没看完。");
      host.querySelectorAll("fieldset[data-question]").forEach(f=>{f.disabled=!ready;});
      if(task.type==="stages"){
        for(const [id,previous] of [["move","grasp"],["release","move"]]){
          const prev=assignment.answers[previous]?.value;
          stageChoices(id,prev && prev!=="success"?["na"]:null,prev && prev!=="success"?msg("上一步没做成，这一步选「不适用」。"):"");
        }
        const stages=["grasp","move","release"].map(id=>assignment.answers[id]?.value);
        const complete=stages.every(value=>value==="success");
        stageChoices("overall",stages.every(Boolean)?[complete?"success":"failed"]:null);
      }
      const choiceCount=sortedQuestions.filter(q=>assignment.answers[q.id]?.value==null).length;
      const reasonCount=sortedQuestions.filter(q=>!assignment.answers[q.id]?.reason?.trim()).length;
      const subscoreCount=sortedQuestions.reduce((count,q)=>count+missingSubscores(q,assignment.answers[q.id]),0);
      const status=qa?qaStatus(task,assignment):null;
      const missingEvidence=status?.answers.reduce((sum,result)=>sum+result.missingEvidence,0)??0;
      if(status)updateQa(status);
      $("#requirements").textContent=!ready?msg("先看完")+watchLabel:([
        choiceCount?choiceCount+msg(" 题没选"):"",
        subscoreCount?subscoreCount+msg(" 项小分未选"):"",
        missingEvidence?msg("还差证据片段")+" "+missingEvidence:"",
        reasonCount?reasonCount+msg(" 条理由没写"):""
      ].filter(Boolean).join(" · ")||msg("可以提交"));
      $("#submit").disabled=!ready||missing();
    }
    function save(){
      gate();
      const ok=s.persist();
      $("#saved").textContent=ok?msg("草稿已保存"):msg("无法保存到浏览器");
    }
    players = order.map((ep,i)=>({
      id:ep.id, controller:attachPlayer(host.querySelector(`[data-episode="${ep.id}"]`),ep,videoLabel(i,task),assignment.watches,save,notify,()=>{
        players.filter(p=>p.id!==ep.id).forEach(p=>p.controller.pause());
      })
    }));
    if(qa)updateQa=bindQaEvidence({host,task,assignment,players,save,notify});
    gate();
    const qaButton=host.querySelector("[data-action=qa]");
    if(qaButton)qaButton.onclick=()=>{
      const sample=s.reserve(user,queue,undefined,true);
      if(!sample){notify(msg("暂时没有可领的 QA 题。"));return;}
      sessionStorage.setItem(taskKey(queue),sample.taskId);
      render();
    };
    function answer(id){return assignment.answers[id] ??= {};}
    host.querySelectorAll("[data-answer]").forEach(node=>node.onchange=()=>{
      answer(node.dataset.answer).value=node.value;save();
    });
    host.querySelectorAll("[data-subscore]").forEach(node=>node.onchange=()=>{
      const axis=answer(node.dataset.axis);
      axis.subscores??={};
      axis.subscores[node.dataset.subscore]=Number(node.value);
      save();
    });
    host.querySelectorAll("[data-reason]").forEach(node=>node.oninput=()=>{
      answer(node.dataset.reason).reason=node.value;save();
    });
    host.querySelectorAll("[data-capture]").forEach(node=>node.onclick=()=>{
      const id=node.dataset.capture;
      const epId=host.querySelector(`[data-cue-source="${id}"]`)?.value??order[0].id;
      const cue=players.find(p=>p.id===epId).controller.evidence();
      if(!cue||cue.end-cue.start<.1){notify(msg("先把视频拖到想标的位置。"));return;}
      answer(id).cue=cue;
      const preview=host.querySelector(`[data-preview="${id}"]`);
      preview.textContent=cueLabel(cue,assignment,task);
      preview.hidden=false;host.querySelector(`[data-clear-cue="${id}"]`).hidden=false;save();
    });
    host.querySelectorAll("[data-clear-cue]").forEach(node=>node.onclick=()=>{
      const id=node.dataset.clearCue;
      delete answer(id).cue;
      host.querySelector(`[data-preview="${id}"]`).hidden=true;
      node.hidden=true;save();
    });
    host.querySelectorAll("[data-preview]").forEach(node=>node.onclick=()=>{
      const cue=answer(node.dataset.preview).cue;
      if(cue){
        players.filter(p=>p.id!==cue.episodeId).forEach(p=>p.controller.pause());
        players.find(p=>p.id===cue.episodeId)?.controller.preview(cue);
      }
    });
    function fault(message){
      $("#task-error").textContent=message;$("#task-error").hidden=false;
    }
    $("#submit").onclick=()=>{
      if(!watched()||missing())return;
      if(!training&&(s.state.roundStatus!=="open"||!s.state.reviewed[task.id]||person.status!=="active"||person.qc==="excluded")){
        fault(msg("任务当前不可提交，草稿已保留。"));return;
      }
      if(first){
        try{s.confirmPhysics(assignment);}
        catch(error){fault(error.message);return;}
        render();return;
      }
      if(task.type==="stages"){
        const {grasp,move,release,overall}=assignment.answers;
        if((grasp.value!=="success"&&move.value!=="na")||(move.value!=="success"&&release.value!=="na")){
          fault(msg("没做到的后续步骤要选「不适用」。"));return;
        }
        if((overall.value==="success")!==[grasp,move,release].every(a=>a.value==="success")){
          fault(msg("三步都做成，整局才选「成功」。"));return;
        }
      }
      if(training){
        if(Object.entries(task.answer).some(([id,value])=>assignment.answers[id].value!==value)){
          fault(msg("再看一遍。红方块留在桌面，夹爪未开始放置。"));return;
        }
        person.training="passed";person.trainingAt=new Date().toISOString();assignment.status="submitted";
        if(!s.persist()){person.training="pending";delete person.trainingAt;assignment.status="draft";fault(msg("无法保存培训结果。"));return;}
        navigate("score");notify(msg("培训通过，可以开始领题。"));return;
      }
      try{s.finish(assignment,"submitted");render();notify(msg("已提交。"));}
      catch(error){fault(error.message);}
    };
    $("[data-action=report]").onclick=()=>{
      const pane=showDialog(msg("报告问题"),`<form class="form-stack"><label><span class="label">${msg("原因")}</span><select name="category">${Object.entries(issueCategories).map(([value,label])=>`<option value="${value}">${esc(label)}</option>`).join("")}</select></label>
      <label><span class="label">${msg("一句说明")}</span><textarea name="reason" required maxlength="600"></textarea></label><div><button class="btn primary">${msg("提交问题")}</button></div></form>`);
      pane.querySelector("form").onsubmit=event=>{
        event.preventDefault();
        const data=new FormData(event.currentTarget), reason=String(data.get("reason")).trim();
        if(!reason){notify(msg("请写一句说明。"));return;}
      if(training){pane.close();notify(msg("练习视频打不开时，刷新页面再试。"));return;}
        assignment.reportCategory=String(data.get("category"));
        assignment.report=reason;
        try{s.finish(assignment,"issue");pane.close();render();notify(msg("问题已记录。"));}
        catch(error){notify(error.message);}
      };
    };
  }

  function training(person){
    const passed=person.training==="passed";
    $("#main").innerHTML=heading(msg("培训"),"",badge(passed?msg("已通过"):msg("未做练习"),passed?"ok":""))+`<div class="panel pad stack training-start">
    <p>${msg("演示版可以直接标注，练习选做。")}</p>
    <div class="action-row">${button(msg("直接开始标注"),"begin","primary")}${passed?"":button(msg("做演示练习"),"practice")}</div>
    ${guideLinks()}</div>`;
    $("[data-action=begin]").onclick=()=>navigate("score");
    const practice=$("[data-action=practice]");
    if(practice)practice.onclick=()=>navigate("practice");
  }
  function mine(){
    const rows=s.personal(user).slice().reverse();
    $("#main").innerHTML=heading(msg("我的记录"))+`<div class="panel table-wrap"><table><thead><tr><th>${msg("题号")}</th><th>${msg("题型")}</th><th>${msg("状态")}</th><th>${msg("操作")}</th></tr></thead><tbody>${rows.map(a=>{
      const t=TASKS.find(task=>task.id===a.taskId);
      return `<tr><td>${esc(a.taskId)}</td><td>${types[taskQueue(t)]}</td><td>${a.status==="submitted"?badge(msg("已提交"),"ok"):a.status==="issue"?badge(msg("已报错"),"wait"):badge(msg("草稿"))}</td><td><button class="person-button" data-mine="${a.taskId}">${a.status==="draft"?msg("继续"):msg("查看")}</button></td></tr>`;
    }).join("")||msg("<tr><td class=\"empty\" colspan=\"4\">还没有领取任务。</td></tr>")}</tbody></table></div>`;
    document.querySelectorAll("[data-mine]").forEach(link=>link.onclick=()=>{
      const a=rows.find(r=>r.taskId===link.dataset.mine), t=TASKS.find(x=>x.id===a.taskId);
      if(a.status==="draft"){
        const queue=taskQueue(t);
        sessionStorage.setItem(taskKey(queue),a.taskId);
        navigate(queue);return;
      }
      const votes=t.questions.map(q=>{
        const answer=a.answers[q.id];
        const choice=questionOptions(q,a.order).find(v=>String(v.value)===String(answer?.value));
        const summary=subscoreSummary(q,answer);
        return choice?`<li><strong>${esc(q.label)} · ${esc(typeof choice.value==="number"?choice.value+msg(" 分"):choice.label)}</strong>
          ${summary?`<p class="rating-summary">${esc(summary)}</p>`:""}<p>${esc(answer.reason)}</p></li>`:"";
      }).join("");
      showDialog(a.taskId,`<div class="person-detail">${a.report?`<p>${esc(issueText(a))}</p>`:""}<ul class="box-list">${votes}</ul></div>`);
    });
  }
  function render(){
    players.forEach(p=>p.controller.dispose());players=[];
    const person=user===s.admin.id?s.admin:s.personFor(user);
    app.innerHTML=header(person)+`<main class="shell" id="main" tabindex="-1"></main>`;
    bindLanguagePicker(app,()=>players.forEach(player=>player.controller.pause()));
    document.querySelectorAll("[data-view]").forEach(link=>link.onclick=()=>navigate(link.dataset.view));
    if(!person){entry();return;}
    $("[data-action=sign-out]").onclick=()=>{
      s.signOut();sessionStorage.removeItem(routeKey);
      Object.keys(types).forEach(queue=>sessionStorage.removeItem(taskKey(queue)));
      user=null;render();
    };
    const main=$("#main");
    if(person.id===s.admin.id){if(view==="rounds")admin.rounds(main);else admin.people(main);return;}
    if(mobile){main.innerHTML=heading(msg("请在电脑上标注"),msg("使用桌面浏览器打开同一链接。"));return;}
    if(view==="training"){training(person);return;}
    if(view==="practice"){
      if(person.training==="passed"){navigate("training");return;}
      work(TRAINING,s.practice(person.id));return;
    }
    if(view==="mine"){mine();return;}
    function unavailable(message){main.innerHTML=heading(types[view])+`<div class="panel empty">${esc(message)}</div>`;}
    if(person.status!=="active"||person.qc==="excluded"){unavailable(msg("当前账号暂停领题。已保存的内容可在「我的记录」查看。"));return;}
    if(s.state.roundStatus!=="open"){unavailable(msg("本轮已暂停，草稿已保留。"));return;}
    const assignment=s.reserve(person.id,view,sessionStorage.getItem(taskKey(view)));
    if(!assignment){unavailable(msg("当前没有可领取的任务。"));return;}
    sessionStorage.setItem(taskKey(view),assignment.taskId);
    work(TASKS.find(t=>t.id===assignment.taskId),assignment);
  }
  function navigate(next){view=next;sessionStorage.setItem(routeKey,next);render();}
  render();
})();
