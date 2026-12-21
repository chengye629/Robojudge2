import { questionOptions } from "./rubric.js?v=4";

export function agreement(tasks, accepted) {
  const metrics=new Map();
  for(const task of tasks){
    const rows=accepted(task.id);
    const order=task.episodes.map(episode=>episode.id);
    for(const q of task.questions){
      const options=questionOptions(q,order);
      const ordinal=typeof options[0].value==="number";
      if(!metrics.has(q.id)){
        metrics.set(q.id,{id:q.id,label:q.label,ordinal,items:0,pairs:0,exact:0,adjacent:0,notApplicable:0,answers:0});
      }
      const result=metrics.get(q.id);
      const values=rows.map(row=>row.answers[q.id]?.value).filter(value=>
        value!=null && options.some(choice=>String(choice.value)===String(value))).map(String);
      result.answers+=values.length;
      result.notApplicable+=values.filter(value=>value==="na").length;
      if(values.length<2)continue;
      result.items++;
      for(let i=0;i<values.length;i++){
        for(let j=i+1;j<values.length;j++){
          result.pairs++;
          if(values[i]===values[j])result.exact++;
          if(ordinal && Math.abs(Number(values[i])-Number(values[j]))<=1)result.adjacent++;
        }
      }
    }
  }
  return [...metrics.values()];
}
