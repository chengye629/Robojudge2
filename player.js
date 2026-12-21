const clamp = (n,min,max)=>Math.max(min,Math.min(max,n));
const stamp = (n) => {
  const seconds=Math.max(0,Math.floor(n||0));
  return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
};
export { stamp };

export function mergeRanges(values,duration) {
  const sorted=values.filter(([start,end])=>Number.isFinite(start)&&Number.isFinite(end)&&end>start)
    .map(([start,end])=>[clamp(start,0,duration),clamp(end,0,duration)]).sort((a,b)=>a[0]-b[0]);
  const result=[];
  for(const span of sorted){
    const last=result.at(-1);
    if(last && span[0]<=last[1]+.025) last[1]=Math.max(last[1],span[1]);
    else result.push(span);
  }
  return result;
}

export function watchPercent(view) {
  if(!view?.duration || !view?.plays) return 0;
  const covered=mergeRanges(view.ranges,view.duration).reduce((n,[start,end])=>n+end-start,0);
  return Math.min(100,covered/view.duration*100);
}
export function finished(view) {
  return view?.plays>0 && view.duration>0 && ((1-watchPercent(view)/100)*view.duration)<Math.min(.18,view.duration*.024);
}

export function attachPlayer(host, episode, label, watches, onChange, announce) {
  const videos=[...host.querySelectorAll("video")];
  const play=host.querySelector("[data-play]");
  const seek=host.querySelector("[data-seek]");
  const time=host.querySelector("[data-time]");
  const status=host.querySelector("[data-watched]");
  const counter=host.querySelector("[data-plays]");
  const master=videos[0];
  let interval;
  let pendingPlay=new Set();
  let previewEnd=null;
  let closed=false;
  let failed=false;
  let lastPersist=0;
  const events=new AbortController();
  const on=(el,name,handler)=>el.addEventListener(name,handler,{signal:events.signal});

  function harvest(notify=false){
    if(closed) return;
    videos.forEach((video,index)=>{
      const asset=episode.views[index].id;
      const view=watches[asset]??={plays:0,ranges:[],duration:0};
      if(!Number.isFinite(video.duration)||video.duration<=0) return;
      view.duration=video.duration;
      const played=[];
      for(let i=0;i<video.played.length;i++) played.push([video.played.start(i),video.played.end(i)]);
      view.ranges=mergeRanges([...view.ranges,...played],view.duration);
    });
    const all=episode.views.every(view=>finished(watches[view.id]));
    const min=Math.min(...episode.views.map(view=>watchPercent(watches[view.id])));
    if(!failed){
      status.textContent=all?"已看完":(min>0?("已看 "+Math.min(99,Math.floor(min))+"%"):"待观看");
      status.className="badge "+(all?"ok":"");
    }
    counter.textContent=episode.views.length===1
      ? "播放 "+(watches[episode.views[0].id]?.plays??0)+" 次"
      : episode.views.map(view=>view.label+" "+(watches[view.id]?.plays??0)+" 次").join(" · ");
    if(Number.isFinite(master.duration)){
      seek.max=String(master.duration);
      if(!seek.matches(":active")) seek.value=String(master.currentTime);
      time.textContent=stamp(master.currentTime)+" / "+stamp(master.duration);
    }
    play.textContent=master.paused?"播放":"暂停";
    if(notify || performance.now()-lastPersist>750){
      lastPersist=performance.now();onChange();
    }
  }

  function pause(){
    videos.forEach(video=>video.pause());
    harvest(true);
  }

  function jump(position){
    videos.forEach(video=>{
      if(Number.isFinite(video.duration)) video.currentTime=clamp(position,0,video.duration);
    });
  }

  async function begin() {
    if(videos.some(video=>video.readyState<2)){
      announce("视频正在加载，请稍后播放。");
      return;
    }
    if(master.ended || master.duration-master.currentTime<.04) jump(0);
    pendingPlay=new Set(videos);
    try {await Promise.all(videos.map(video=>video.play()));}
    catch {pause();announce("播放未开始，请再点一次播放。");}
  }

  on(play,"click",()=>{
    previewEnd=null;
    if(master.paused) begin(); else pause();
  });
  on(seek,"input",()=>{previewEnd=null;jump(Number(seek.value));});
  on(document,"visibilitychange",()=>{if(document.hidden) pause();});

  videos.forEach((video,index)=>{
    on(video,"loadedmetadata",()=>harvest());
    on(video,"timeupdate",()=>harvest());
    on(video,"playing",()=>{
      if(pendingPlay.delete(video)){
        const id=episode.views[index].id;
        const data=watches[id]??={plays:0,ranges:[],duration:0};
        data.plays++;
      }
      harvest(true);
    });
    on(video,"pause",()=>harvest(true));
    on(video,"ended",()=>{if(video===master) pause();});
    on(video,"error",()=>{
      failed=true;status.className="badge alert";status.textContent="视频加载失败";
      play.disabled=true;announce(label+"加载失败，可在任务页报告问题。");
    });
  });

  interval=setInterval(()=>{
    if(!master.paused){
      if(videos.some(video=>video.readyState<2)){pause();return;}
      for(const video of videos.slice(1)){
        if(!video.seeking && Math.abs(video.currentTime-master.currentTime)>.12){
          video.currentTime=clamp(master.currentTime,0,video.duration);
        }
      }
      if(previewEnd!==null && master.currentTime>=previewEnd){previewEnd=null;pause();}
    }
    harvest();
  },160);
  harvest();

  return {
    pause,
    evidence(){
      if(!Number.isFinite(master.duration)) return null;
      const start=Math.round(master.currentTime*10)/10;
      return {episodeId:episode.id,start,end:Math.min(master.duration,start+2)};
    },
    preview(cue){
      pause();
      jump(cue.start);
      previewEnd=cue.end;
      begin();
    },
    dispose(){
      pause();closed=true;clearInterval(interval);events.abort();
    }
  };
}
