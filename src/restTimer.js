const MAX_REST=30*60*1000;
const DEFAULT_REST=120000;
export const startRest=(now=Date.now())=>({endsAt:now+DEFAULT_REST,durationMs:DEFAULT_REST});
export function restMs(rest,now=Date.now()){
 const ms=rest?.pausedMs??(Number.isFinite(rest?.endsAt)?rest.endsAt-now:0);
 return Number.isFinite(ms)?Math.min(MAX_REST,Math.max(0,ms)):0;
}
export function restFraction(rest,now=Date.now()){
 const ms=restMs(rest,now);
 return ms/restScale(rest,ms);
}
function restScale(rest,ms){
 const saved=Number.isFinite(rest?.durationMs)?rest.durationMs:DEFAULT_REST;
 return Math.max(1,ms,Math.min(MAX_REST,saved));
}
export function changeRestState(rest,action,now=Date.now()){
 if(!rest||action==='skip')return null;
 const ms=restMs(rest,now);
 const paused=Number.isFinite(rest?.pausedMs);
 if(action==='pause')return ms===0?rest:paused?{endsAt:now+ms,durationMs:restScale(rest,ms)}:{pausedMs:ms,durationMs:restScale(rest,ms)};
 if(action!=='plus'&&action!=='minus')return rest;
 const next=Math.min(MAX_REST,Math.max(0,ms+(action==='plus'?15000:-15000)));
 const durationMs=restScale(rest,next);
 return paused?{pausedMs:next,durationMs}:{endsAt:now+next,durationMs};
}

let panel=null,mount=null,rest=null,interval=null,status='';
function paint(){
 if(!panel)return;
 const now=Date.now();
 const seconds=Math.ceil(restMs(rest,now)/1000),ready=seconds===0,paused=Number.isFinite(rest?.pausedMs);
 panel.dataset.restState=ready?'ready':paused?'paused':'running';
 panel.dataset.hasRest=String(Boolean(rest));
 panel.querySelector('.rest-ring-fill').style.strokeDashoffset=String(1-restFraction(rest,now));
 mount?.closest('#app')?.classList.toggle('is-resting',!ready);
 const text=ready?(mount?'Ready to lift':'Ready for your next set'):paused?'Rest paused':'Rest timer';
 if(status!==text){panel.querySelector('[role=status]').textContent=text;status=text;}
 panel.querySelector('#forge-rest-time').textContent=mount&&ready?'✓':Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 panel.querySelector('#forge-rest-time').setAttribute('aria-label',mount&&ready?'Ready':seconds+' seconds of rest left');
 panel.querySelector('[data-rest="pause"]').textContent=paused?'Resume':'Pause';
 panel.querySelector('[data-rest="pause"]').disabled=ready;
 const skip=panel.querySelector('[data-rest="skip"]');
 if(skip)skip.textContent=ready?'Dismiss':'Skip rest';
}
export function mountRestTimer(node=null,next=null,onAction=null,show=false){
 clearInterval(interval);panel?.remove();
 mount?.closest('#app')?.classList.remove('is-resting');
 panel=null;mount=node;rest=next;status='';
 if(!show||(!rest&&!mount))return;
 panel=document.createElement('aside');panel.id='forge-rest-timer';panel.setAttribute('aria-label','Rest timer');
 const controls=`<div class="rest-controls">
   <button class="secondary-button" data-rest="minus" aria-label="Subtract 15 seconds">−15s</button>
   <button class="secondary-button" data-rest="pause">Pause</button>
   <button class="secondary-button" data-rest="plus" aria-label="Add 15 seconds">+15s</button>
  </div>`;
 panel.innerHTML=`<div class="rest-main"><div><p class="eyebrow accent" role="status"></p><p class="rest-next"></p></div><div class="rest-gauge"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle class="rest-ring-track" cx="32" cy="32" r="27" pathLength="1"/><circle class="rest-ring-fill" cx="32" cy="32" r="27" pathLength="1" transform="rotate(-90 32 32)"/></svg><div id="forge-rest-time" aria-label="Time left"></div></div></div>`+
  (mount?`<details class="rest-settings"><summary aria-label="Adjust rest timer">Adjust</summary>${controls}</details>`:
   `${controls}<button class="secondary-button rest-dismiss" data-rest="skip">Skip rest</button>`);
 if(mount)panel.querySelector('.rest-next').textContent=mount.dataset.next;
 panel.addEventListener('click',event=>{
  const action=event.target.closest('button')?.dataset.rest;
  if(action){event.stopPropagation();onAction?.(action);}
 });
 (mount||document.body).appendChild(panel);
 paint();
 if(rest)interval=setInterval(paint,250);
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',paint);
