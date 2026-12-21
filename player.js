import { t as msg } from "./i18n.js?v=4";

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

export function mediaCard(episode, label, esc, reviewing=false) {
  return `<section class="panel media-panel" data-episode="${episode.id}">
  <div class="media-top"><strong>${esc(label)}${episode.views.length>1?msg(" · 同步视角"):""}</strong><span data-watched class="badge" ${reviewing?"hidden":""}>${msg("待观看")}</span></div>
  <div class="${episode.views.length>1?"paired":""}">${episode.views.map(asset=>`<div class="media-box"><video src="./media/${asset.id}.webm" poster="./media/${asset.id}.jpg" preload="auto" muted playsinline aria-label="${esc(label+" "+asset.label)}"></video>${episode.views.length>1?`<span class="angle">${esc(asset.label)}</span>`:""}</div>`).join("")}</div>
  <div class="toolbar"><button type="button" data-play class="btn tiny">${msg("播放")}</button><div class="track"><input class="timeline" type="range" min="0" max="6" step=".05" value="0" aria-label="${esc(label)}${msg("进度")}" data-seek></div><small class="metric" data-time>00:00 / 00:06</small></div>
  <div class="toolbar player-tools">
    <div class="inline"><button type="button" class="btn tiny" data-step="-0.5" aria-label="${msg("退后 0.5 秒")}">${msg("−0.5 秒")}</button><button type="button" class="btn tiny" data-step="0.5" aria-label="${msg("前进 0.5 秒")}">${msg("+0.5 秒")}</button></div>
    <small class="metric" data-plays ${reviewing?"hidden":""}>${msg("播放 0 次")}</small>
  </div></section>`;
}

export function attachPlayer(host, episode, label, watches, onChange, announce, onPlay=()=>{}) {
  const videos=[...host.querySelectorAll("video")];
  const play=host.querySelector("[data-play]");
  const seek=host.querySelector("[data-seek]");
  const time=host.querySelector("[data-time]");
  const status=host.querySelector("[data-watched]");
  const counter=host.querySelector("[data-plays]");
  const master=videos[0];
  const previousTime=Number(watches[episode.views[0].id]?.position)||0;
  let restored=previousTime===0;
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
      if(index===0 && restored) view.position=video.currentTime;
      const played=[];
      for(let i=0;i<video.played.length;i++) played.push([video.played.start(i),video.played.end(i)]);
      view.ranges=mergeRanges([...view.ranges,...played],view.duration);
    });
    const all=episode.views.every(view=>finished(watches[view.id]));
    const min=Math.min(...episode.views.map(view=>watchPercent(watches[view.id])));
    if(!failed){
      status.textContent=all?msg("已看完"):(min>0?(msg("已看 ")+Math.min(99,Math.floor(min))+"%"):msg("待观看"));
      status.className="badge "+(all?"ok":"");
    }
    counter.textContent=episode.views.length===1
      ? msg("播放 ")+(watches[episode.views[0].id]?.plays??0)+msg(" 次")
      : episode.views.map(view=>view.label+" "+(watches[view.id]?.plays??0)+msg(" 次")).join(" · ");
    if(Number.isFinite(master.duration)){
      seek.max=String(master.duration);
      if(!seek.matches(":active")) seek.value=String(master.currentTime);
      time.textContent=stamp(master.currentTime)+" / "+stamp(master.duration);
    }
    play.textContent=master.paused?msg("播放"):msg("暂停");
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
      announce(msg("视频正在加载，请稍后播放。"));
      return;
    }
    if(master.ended || master.duration-master.currentTime<.04) jump(0);
    onPlay();
    pendingPlay=new Set(videos);
    try {await Promise.all(videos.map(video=>video.play()));}
    catch {pause();announce(msg("播放未开始，请再点一次播放。"));}
  }

  on(play,"click",()=>{
    previewEnd=null;
    if(master.paused) begin(); else pause();
  });
  on(seek,"input",()=>{previewEnd=null;jump(Number(seek.value));});
  host.querySelectorAll("[data-step]").forEach(step=>on(step,"click",()=>{
    previewEnd=null;pause();jump(master.currentTime+Number(step.dataset.step));harvest(true);
  }));
  on(document,"visibilitychange",()=>{if(document.hidden) pause();});

  videos.forEach((video,index)=>{
    on(video,"loadedmetadata",()=>{
      if(!restored && videos.every(v=>Number.isFinite(v.duration))){
        jump(previousTime);restored=true;
      }
      harvest();
    });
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
      failed=true;status.className="badge alert";status.textContent=msg("视频加载失败");
      play.disabled=true;announce(label+msg("加载失败，可在任务页报告问题。"));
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
      const start=Math.round(clamp(master.currentTime-.5,0,Math.max(0,master.duration-2))*10)/10;
      return {episodeId:episode.id,start,end:Math.min(master.duration,start+2)};
    },
    async preview(cue){
      pause();
      if(!Number.isFinite(master.duration)){
        announce(msg("视频正在加载，请稍后回放。"));return;
      }
      jump(cue.start);
      // A seek can briefly make a loaded clip unready on a slower connection.
      for(let i=0;i<25 && !closed && videos.some(video=>video.seeking || video.readyState<2);i++){
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      if(closed)return;
      previewEnd=cue.end;
      begin();
    },
    dispose(){
      pause();closed=true;clearInterval(interval);events.abort();
    }
  };
}
