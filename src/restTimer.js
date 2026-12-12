const MAX_REST=30*60*1000;
export const startRest=(now=Date.now())=>({endsAt:now+120000});
export function restMs(rest,now=Date.now()){
 const ms=rest?.pausedMs??(Number.isFinite(rest?.endsAt)?rest.endsAt-now:0);
 return Number.isFinite(ms)?Math.min(MAX_REST,Math.max(0,ms)):0;
}
export function changeRestState(rest,action,now=Date.now()){
 if(!rest||action==='skip')return null;
 const ms=restMs(rest,now);
 const paused=Number.isFinite(rest.pausedMs);
 if(action==='pause')return ms===0?rest:paused?{endsAt:now+ms}:{pausedMs:ms};
 if(action!=='plus'&&action!=='minus')return rest;
 const next=Math.min(MAX_REST,Math.max(0,ms+(action==='plus'?15000:-15000)));
 return paused?{pausedMs:next}:{endsAt:now+next};
}

let panel=null,mount=null,rest=null,interval=null,status='';
function paint(){
 if(!panel)return;
 const seconds=Math.ceil(restMs(rest)/1000),ready=seconds===0,paused=Number.isFinite(rest.pausedMs);
 mount?.toggleAttribute('data-resting',!ready);
 const text=ready?'Ready for your next set':paused?'Rest paused':'Rest timer';
 if(status!==text){panel.querySelector('[role=status]').textContent=text;status=text;}
 panel.querySelector('#forge-rest-time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
 panel.querySelector('[data-rest="pause"]').textContent=paused?'Resume':'Pause';
 panel.querySelector('[data-rest="pause"]').disabled=ready;
 panel.querySelector('[data-rest="skip"]').textContent=ready?'Dismiss':'Skip rest';
}
export function mountRestTimer(node=null,next=null,onAction=null,show=false){
 clearInterval(interval);panel?.remove();
 mount?.removeAttribute('data-resting');
 panel=null;mount=node;rest=next;status='';
 if(!show||!rest)return;
 panel=document.createElement('aside');panel.id='forge-rest-timer';panel.setAttribute('aria-label','Rest timer');
 panel.innerHTML=`<p class="eyebrow accent" role="status"></p><div id="forge-rest-time" aria-label="Time left"></div>
  <div class="rest-controls">
   <button class="secondary-button" data-rest="minus" aria-label="Subtract 15 seconds">−15s</button>
   <button class="secondary-button" data-rest="pause">Pause</button>
   <button class="secondary-button" data-rest="plus" aria-label="Add 15 seconds">+15s</button>
   <button class="secondary-button" data-rest="skip">Skip rest</button>
  </div>`;
 panel.addEventListener('click',event=>{
  const action=event.target.closest('button')?.dataset.rest;
  if(action){event.stopPropagation();onAction?.(action);}
 });
 (mount||document.body).appendChild(panel);
 paint();
 interval=setInterval(paint,250);
}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',paint);
