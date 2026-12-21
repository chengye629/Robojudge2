import { t as msg } from "./i18n.js?v=8";
import { questionOptions, SCORE_RUBRIC, SUBSCORE_OPTIONS } from "./rubric.js?v=8";

export function agreement(tasks, accepted) {
  const metrics=new Map();
  function add(id,label,choices,values){
    const ordinal=typeof choices[0].value==="number";
    if(!metrics.has(id)){
      metrics.set(id,{id,label,ordinal,items:0,pairs:0,exact:0,adjacent:0,notApplicable:0,answers:0});
    }
    const result=metrics.get(id);
    const valid=values.filter(value=>value!=null && choices.some(choice=>String(choice.value)===String(value))).map(String);
    result.answers+=valid.length;
    result.notApplicable+=valid.filter(value=>value==="na").length;
    if(valid.length<2)return;
    result.items++;
    for(let i=0;i<valid.length;i++){
      for(let j=i+1;j<valid.length;j++){
        result.pairs++;
        if(valid[i]===valid[j])result.exact++;
        if(ordinal && Math.abs(Number(valid[i])-Number(valid[j]))<=1)result.adjacent++;
      }
    }
  }
  for(const task of tasks){
    const rows=accepted(task.id);
    const order=task.episodes.map(episode=>episode.id);
    for(const q of task.questions){
      const choices=questionOptions(q,order);
      if(!q.diagnostics){
        add(q.id,q.label,choices,rows.map(row=>row.answers[q.id]?.value));
        continue;
      }
      const current=rows.filter(row=>row.scoreRubric===SCORE_RUBRIC);
      const previous=rows.filter(row=>row.scoreRubric!==SCORE_RUBRIC);
      add(q.id,q.label,choices,current.map(row=>row.answers[q.id]?.value));
      if(previous.length){
        add(q.id+"-legacy",q.label+" · "+msg("旧版量表"),choices,previous.map(row=>row.answers[q.id]?.value));
      }
      for(const item of q.diagnostics){
        const values=current.map(row=>row.answers[q.id]?.subscores?.[item.id]);
        add(q.id+"."+item.id,item.label,SUBSCORE_OPTIONS,values);
      }
    }
  }
  return [...metrics.values()];
}
