import { t as msg } from "./i18n.js?v=8";
import { clipDuration, validEvidence } from "./qa.js?v=8";

export function qaEvidenceMarkup(q, answer, episodes, label, esc) {
  return `<div class="qa-evidence"><h3>${msg("标证据")}</h3>
    <p class="secondary">${msg(episodes.length>1?"两局各标一处能支持答案的片段。":"拖到关键位置，点「用当前位置」。起止时间可以再改。")}</p>
    ${episodes.map(({episode,index})=>{
      const clip=answer.evidence?.[episode.id];
      return `<div class="qa-clip" data-qa-question="${q.id}" data-qa-episode="${episode.id}">
        <strong>${esc(label(index))}</strong>
        <div class="cue-row">
          <button class="btn tiny" type="button" data-qa-action="mark">${msg("用当前位置")}</button>
          <button class="btn tiny" type="button" data-qa-action="whole" hidden>${msg("标记整段")}</button>
          <button class="btn quiet tiny" type="button" data-qa-action="replay" hidden>${msg("回放证据")}</button>
          <button class="btn quiet tiny" type="button" data-qa-action="clear" hidden>${msg("移除证据")}</button>
        </div>
        <div class="qa-times" ${clip?"":"hidden"}>
          ${["start","end"].map(part=>`<label><span class="label">${msg(part==="start"?"开始时间（秒）":"结束时间（秒）")}</span>
            <input type="number" min="0" step="any" inputmode="decimal" data-qa-time="${part}" value="${esc(clip?.[part])}"></label>`).join("")}
        </div>
        <p class="error" data-qa-range-error hidden>${msg("起止时间必须在视频内，结束要晚于开始。")}</p>
      </div>`;
    }).join("")}</div>`;
}

export function qaFlowMarkup() {
  const labels=["看完视频","选答案","标证据","写理由"];
  return `<ol class="qa-flow" aria-label="${msg("作答顺序")}">${labels.map((label,i)=>`<li data-qa-step="${i}"><span>${i+1}</span>${msg(label)}</li>`).join("")}</ol>`;
}

export function bindQaEvidence({host,task,assignment,players,save,notify}) {
  const rows=[...host.querySelectorAll("[data-qa-episode]")].map(row=>{
    const episode=task.episodes.find(ep=>ep.id===row.dataset.qaEpisode);
    const question=task.questions.find(q=>q.id===row.dataset.qaQuestion);
    const controller=players.find(player=>player.id===episode.id).controller;
    return {row,episode,question,controller};
  });
  for(const {row,episode,question,controller} of rows){
    const answer=()=>assignment.answers[question.id]??={};
    const evidence=()=>answer().evidence??={};
    const input=part=>row.querySelector(`[data-qa-time="${part}"]`);
    function setClip(clip){
      evidence()[episode.id]=clip;
      input("start").value=clip.start;
      input("end").value=clip.end;
      save();
    }
    row.querySelector('[data-qa-action="mark"]').onclick=()=>{
      controller.pause();
      const clip=controller.evidence();
      if(!clip){notify(msg("先把视频拖到想标的位置。"));return;}
      setClip(clip);
    };
    row.querySelector('[data-qa-action="whole"]').onclick=()=>{
      setClip({episodeId:episode.id,start:0,end:clipDuration(episode,assignment.watches),mode:"whole"});
    };
    row.querySelector('[data-qa-action="replay"]').onclick=()=>{
      const clip=evidence()[episode.id];
      if(clip)controller.preview(clip);
    };
    row.querySelector('[data-qa-action="clear"]').onclick=()=>{
      delete evidence()[episode.id];save();
    };
    for(const part of ["start","end"]){
      const field=input(part);
      field.oninput=()=>{
        const clip=evidence()[episode.id];
        if(!clip)return;
        clip[part]=field.value===""?null:Number(field.value);
        save();
      };
    }
  }

  return status=>{
    const complete=[status.watched,status.answers.every(a=>a.answerValid),status.answers.every(a=>a.missingEvidence===0),status.answers.every(a=>a.hasReason)];
    const next=complete.indexOf(false);
    host.querySelectorAll("[data-qa-step]").forEach((step,i)=>{
      step.classList.toggle("completed",complete[i]);
      if(i===next)step.setAttribute("aria-current","step");
      else step.removeAttribute("aria-current");
    });
    const questions=task.questions.filter(q=>q.kind==="qa");
    questions.forEach((q,i)=>{
      const reason=host.querySelector(`[data-reason="${q.id}"]`);
      reason.disabled=!status.watched||!status.answers[i].answerValid||status.answers[i].missingEvidence>0;
    });
    for(const {row,episode,question} of rows){
      const current=assignment.answers[question.id]??{};
      const clip=current.evidence?.[episode.id];
      const ready=status.watched&&status.answers[questions.indexOf(question)].answerValid;
      const wholeAllowed=Boolean(question.wholeClipAnswers?.includes(current.value));
      const valid=validEvidence(clip,episode,assignment.watches,wholeAllowed);
      const action=name=>row.querySelector(`[data-qa-action="${name}"]`);
      action("mark").disabled=!ready;
      action("whole").hidden=!wholeAllowed;
      action("whole").disabled=!ready;
      action("replay").hidden=!clip;
      action("replay").disabled=!ready||!valid;
      action("clear").hidden=!clip;
      row.querySelector(".qa-times").hidden=!clip;
      row.querySelectorAll("[data-qa-time]").forEach(field=>{
        field.disabled=!ready||clip?.mode==="whole";
        field.max=String(clipDuration(episode,assignment.watches));
      });
      row.querySelector("[data-qa-range-error]").hidden=!clip||valid;
    }
  };
}
