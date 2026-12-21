import { ROUND, TASKS, taskQueue, SCORE_RUBRIC, axisComplete } from "./rubric.js?v=8";
import { t } from "./i18n.js?v=8";
import { isQaTask, qaStatus } from "./qa.js?v=8";
import { finished } from "./player.js?v=4";

const KEY = "robot-annotation-demo-v1";
const SESSION = "robot-annotation-demo-user";
export const admin = {id:"demo-admin",name:"演示管理员"};
const day = "2026-01-15T09:00:00+08:00";
const timestamp = () => new Date().toISOString();
const newId = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);

const seedPeople = [
  {id:"demo-member",name:"体验标注员",training:"passed",trainingAt:day,status:"active",qc:"clear",createdAt:day},
  {id:"demo-a",name:"林小舟",training:"passed",trainingAt:day,status:"active",qc:"clear",createdAt:day},
  {id:"demo-b",name:"许言",training:"passed",trainingAt:day,status:"active",qc:"flagged",createdAt:day},
  {id:"demo-c",name:"程禾",training:"passed",trainingAt:day,status:"paused",qc:"clear",createdAt:day},
  {id:"demo-d",name:"周晴",training:"pending",status:"active",qc:"clear",createdAt:day}
];
function seed() {
  const example = (userId,taskId,answers) => {
    const task=TASKS.find(task=>task.id===taskId);
    return {
      userId,taskId,status:"submitted",createdAt:day,submittedAt:day,round:ROUND.id,
      order:task.episodes.map(episode=>episode.id),
      watches:Object.fromEntries(task.episodes.flatMap(ep=>ep.views.map(view=>[view.id,{plays:1,ranges:[[0,6]],duration:6}]))),
      answers
    };
  };
  const score = (physics, instruction, reason) => ({
    physics:{value:physics,reason:"方块随夹爪移动，过程中未见穿透。"},
    instruction:{value:instruction,reason}
  });
  return {
    people: structuredClone(seedPeople), roundStatus:"open",
    reviewed: Object.fromEntries(TASKS.map(task=>[task.id,true])),
    assignments: [
      example("demo-a","S-01",score(5,5,"红方块最后平放在托盘中央，夹爪已经松开。")),
      example("demo-b","S-01",score(5,5,"红方块放入托盘。")),
      example("demo-c","S-01",score(4,5,"在片尾看到方块留在盘内。")),
      example("demo-a","S-02",score(5,2,"夹爪把蓝方块放进托盘，红方块仍在桌上。")),
      example("demo-a","C-01",{preference:{value:"e01",reason:"A 放入正确的红方块，B 放入了蓝方块。",cue:{episodeId:"e01",start:4,end:6}}}),
      {userId:"demo-b",taskId:"C-02",status:"draft",createdAt:day,round:ROUND.id,order:["e03","e04"],watches:{},answers:{}}
    ],
    training:{},qaReferences:{},
    audits:[{userId:"demo-b",kind:"标记待核实",reason:"演示记录：两份理由疑似重复，等待查看原始证据。",createdAt:day,actor:admin.id}]
  };
}
export const state = (() => {
  try {
    const saved = localStorage.getItem(KEY);
    const data=saved ? JSON.parse(saved) : seed();
    data.qaReferences??={};
    // These two authored demo questions are ready to try in existing browsers.
    for(const task of TASKS.filter(isQaTask)){
      if(!Object.hasOwn(data.reviewed,task.id))data.reviewed[task.id]=true;
    }
    return data;
  } catch {return seed();}
})();
export function persist() {
  try {localStorage.setItem(KEY,JSON.stringify(state));return true;} catch {return false;}
}
export function userId() {
  try {return sessionStorage.getItem(SESSION);} catch {return null;}
}
export function signIn(id) {sessionStorage.setItem(SESSION,id);}
export function signOut() {sessionStorage.removeItem(SESSION);}
export function register(name) {
  const display = name.trim();
  if (!display || display.length > 30) throw new Error(t("昵称需要 1–30 个字符。"));
  if (display === admin.name || state.people.some(p=>p.name.toLowerCase()===display.toLowerCase())) {
    throw new Error(t("已有同名账号，请登录或换一个昵称。"));
  }
  const person={id:newId(),name:display,training:"pending",status:"active",qc:"clear",createdAt:timestamp()};
  state.people.push(person);
  if (!persist()) {state.people.pop();throw new Error(t("浏览器无法保存演示账号。"));}
  signIn(person.id);
  return person;
}
export function personFor(id) {return state.people.find(person=>person.id===id);}
export function personal(id) {return state.assignments.filter(a=>a.userId===id);}
export function accepted(taskId) {
  return [...new Map(state.assignments.filter(a=>{
    const person=personFor(a.userId);
    return a.taskId===taskId && a.status==="submitted" && person && person.qc!=="excluded";
  }).map(assignment=>[assignment.userId,assignment])).values()];
}
export function reserve(id,type,preferredTaskId,qaOnly=false) {
  const person=personFor(id);
  if (state.roundStatus!=="open" || !person || person.status!=="active" || person.qc==="excluded") return null;
  const allowed=TASKS.filter(t=>taskQueue(t)===type && state.reviewed[t.id] && (!qaOnly || isQaTask(t)));
  const rows=personal(id);
  const drafts=rows.filter(a=>a.status==="draft" && allowed.some(t=>t.id===a.taskId));
  const resumed=drafts.find(a=>a.taskId===preferredTaskId)??drafts[0];
  if (resumed) return resumed;
  const candidates=allowed.map(task=>({
    task, effective:accepted(task.id).length,
    pending:state.assignments.filter(a=>a.taskId===task.id && a.status==="draft" && personFor(a.userId)?.status==="active" && personFor(a.userId)?.qc!=="excluded").length
  })).filter(({task,effective})=>effective<ROUND.target && !rows.some(a=>a.taskId===task.id));
  if (!candidates.length) return null;
  const chosen=candidates.map(entry=>({...entry,tie:Math.random()})).sort((a,b)=>
    Number(isQaTask(a.task))-Number(isQaTask(b.task)) ||
    Number(a.task.type==="stages")-Number(b.task.type==="stages") ||
    a.effective-b.effective || a.pending-b.pending || a.tie-b.tie)[0].task;
  const order=chosen.episodes.map(episode=>episode.id);
  for (let i=order.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];
  }
  const assignment={userId:id,taskId:chosen.id,status:"draft",createdAt:timestamp(),round:ROUND.id,order,answers:{},watches:{}};
  state.assignments.push(assignment);
  persist();
  return assignment;
}
export function practice(id) {
  return state.training[id] ??= {userId:id,taskId:"training",order:["practice"],answers:{},watches:{},status:"draft"};
}
export function updatePerson(id, field, next, reason) {
  const person=personFor(id);
  const labels={active:"恢复领题",paused:"暂停领题",clear:"QC 恢复",flagged:"标记待核实",excluded:"QC 剔除"};
  if (!person || !reason.trim() || !labels[next]) throw new Error(t("请写明操作依据。"));
  const previous=person[field];
  if(previous===next)throw new Error(t("当前已经是该状态。"));
  person[field]=next;
  state.audits.push({userId:id,actor:admin.id,kind:labels[next],previous,next,reason:reason.trim(),createdAt:timestamp()});
  if(!persist()){
    state.audits.pop();person[field]=previous;
    throw new Error(t("未能保存人员操作，请重试。"));
  }
}
function canScore(task,assignment) {
  return task?.type==="score" && task.episodes.every(episode=>
    episode.views.every(view=>finished(assignment.watches[view.id])));
}
export function confirmPhysics(assignment) {
  const task=TASKS.find(item=>item.id===assignment.taskId);
  if(!canScore(task,assignment) || !axisComplete(task.questions[0],assignment.answers.physics)){
    throw new Error(t("无法保存当前评分。"));
  }
  const previousLock=assignment.physicsLocked;
  const previousRubric=assignment.scoreRubric;
  assignment.physicsLocked=true;
  assignment.scoreRubric=SCORE_RUBRIC;
  if(!persist()){
    assignment.physicsLocked=previousLock;
    assignment.scoreRubric=previousRubric;
    throw new Error(t("无法保存当前评分。"));
  }
}
export function finish(assignment,status) {
  const task=TASKS.find(item=>item.id===assignment.taskId);
  if(status==="submitted" && isQaTask(task) && !qaStatus(task,assignment).ready){
    throw new Error(t("请看完视频，补齐答案、证据和理由。"));
  }
  if(status==="submitted" && task?.type==="score" &&
    (!canScore(task,assignment) || !assignment.physicsLocked || assignment.scoreRubric!==SCORE_RUBRIC ||
      !task.questions.every(q=>axisComplete(q,assignment.answers[q.id])))){
    throw new Error(t("请确认物理评分，并填齐两组评分和理由。"));
  }
  const before={...assignment};
  assignment.status=status;
  assignment.submittedAt=timestamp();
  if (!persist()) {Object.assign(assignment,before);delete assignment.submittedAt;throw new Error(t("草稿未能保存，请保留当前页面。"));}
}
