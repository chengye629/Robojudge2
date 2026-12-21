import { questionOptions } from "./rubric.js?v=8";
import { finished } from "./player.js?v=4";

export const isQaTask = task => Boolean(task?.questions.some(q=>q.kind==="qa"));

export function clipDuration(episode,watches) {
  return Math.min(...episode.views.map(view=>watches[view.id]?.duration || 0));
}

export function validEvidence(clip,episode,watches,wholeAllowed) {
  if(clip?.episodeId!==episode.id)return false;
  const duration=clipDuration(episode,watches);
  if(clip.mode==="whole"){
    return wholeAllowed && duration>0 && clip.start===0 && clip.end===duration;
  }
  return Number.isFinite(clip.start) && Number.isFinite(clip.end)
    && clip.start>=0 && clip.end>clip.start && clip.end<=duration;
}

export function qaStatus(task,assignment) {
  const questions=task.questions.filter(q=>q.kind==="qa");
  const episodes=assignment.order.map(id=>task.episodes.find(ep=>ep.id===id)).filter(Boolean);
  const validOrder=episodes.length===task.episodes.length && new Set(assignment.order).size===episodes.length;
  const watched=validOrder && episodes.every(ep=>ep.views.every(view=>finished(assignment.watches[view.id])));
  const answers=questions.map(question=>{
    const answer=assignment.answers[question.id]??{};
    const answerValid=questionOptions(question,assignment.order).some(choice=>choice.value===answer.value);
    const wholeAllowed=Boolean(question.wholeClipAnswers?.includes(answer.value));
    const missingEvidence=episodes.filter(ep=>!validEvidence(answer.evidence?.[ep.id],ep,assignment.watches,wholeAllowed)).length;
    return {answerValid,missingEvidence,hasReason:Boolean(answer.reason?.trim())};
  });
  return {
    watched,answers,
    ready:watched && answers.every(a=>a.answerValid && a.missingEvidence===0 && a.hasReason)
  };
}
