const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labelDate=v=>new Date(v).toLocaleDateString('en-CA',{month:'short',day:'numeric',year:'numeric'});
export function progressRecords(history, now=Date.now()){
 const groups=new Map();
 const sorted=history.filter(s=>s.status==='completed'&&Number.isFinite(Date.parse(s.completedAt))&&Date.parse(s.completedAt)<=now).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt));
 for(const s of sorted)for(const e of s.exercises??[]){
  const weighted=e.weightMode!=='bodyweight'&&e.unit!=='seconds';
  const valid=x=>x.completed&&Number.isInteger(x.reps)&&x.reps>0&&(!weighted||Number.isFinite(x.weight)&&x.weight>=0);
  const logged=(e.logs??[]).filter(valid);
  if(!logged.length)continue;
  const key=JSON.stringify([e.id,e.weightMode,e.unit]);
  if(!groups.has(key))groups.set(key,{key,name:e.name,weighted,hold:e.unit==='seconds',mode:e.weightMode,rows:[]});
  groups.get(key).rows.push({s,e,logged,full:Number.isInteger(e.sets)&&e.sets>0&&e.sets===e.logs.length&&logged.length===e.sets});
 }
 return [...groups.values()];
}
export function progressComparison(group){
 const [current,...earlier]=group.rows;
 const best=current.logged.reduce((a,b)=>group.weighted?(b.weight>a.weight||(b.weight===a.weight&&b.reps>a.reps)?b:a):(b.reps>a.reps?b:a));
 const {e,s}=current;
 if(!current.full)return {best,current,delta:null,note:'This lift has unfinished sets, so there’s no comparison for this session.'};
 const previous=earlier.find(r=>r.full&&r.s.workoutId===s.workoutId&&e.sets===r.e.sets&&Number.isInteger(e.minReps)&&Number.isInteger(e.maxReps)&&e.minReps===r.e.minReps&&e.maxReps===r.e.maxReps);
 if(!previous)return {best,current,delta:null,note:'Log another full session with the same routine and targets to compare.'};
 const atLoad=previous.logged.filter(x=>!group.weighted||x.weight===best.weight);
 if(!atLoad.length)return {best,current,previous,delta:null,note:'Load changed. There’s no rep comparison at this weight.'};
 return {best,current,previous,delta:best.reps-Math.max(...atLoad.map(x=>x.reps))};
}
export function renderProgressSpotlight(history,selectedKey=null){
 const records=progressRecords(history);
 if(!records.length)return '<section class="card progress-spotlight"><p class="eyebrow accent">Exercise progress</p><h2>Your first baseline</h2><p class="muted">Finish a workout to see your first logged lift here.</p><button class="primary-button" data-page="workout">View training plan</button></section>';
 const g=records.find(x=>x.key===selectedKey)??records[0];
 const {best,current,previous,delta,note}=progressComparison(g);
 const unit=g.hold?'sec':best.reps===1?'rep':'reps';
 const result=g.weighted?best.weight+' lb × '+best.reps+' '+unit:best.reps+' '+unit;
 const diffUnit=g.hold?'seconds':Math.abs(delta)===1?'rep':'reps';
 const change=delta===null?'No like-for-like comparison yet':delta===0?'Matched the previous best set':Math.abs(delta)+(delta>0?' more ':' fewer ')+diffUnit+' than last comparable session';
 const load=g.mode==='per-dumbbell'?' · per dumbbell':g.mode==='per-side'?' · per side':'';
 const context='Best logged set'+load+' · '+(current.s.name??'Workout')+' · '+labelDate(current.s.completedAt);
 return '<section class="card progress-spotlight" aria-label="Exercise progress"><label class="progress-picker">Exercise<select data-progress-exercise aria-label="Exercise">'+[...records].sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(x=>'<option value="'+safe(x.key)+'"'+(x===g?' selected':'')+'>'+safe(x.name)+'</option>').join('')+'</select></label><p class="progress-metric">'+safe(result)+'</p><p class="progress-delta"'+(delta>0?' data-improved':'')+'>'+safe(change)+'</p><p class="progress-context muted">'+safe(context)+'</p><p class="progress-context muted">'+safe(note??('Compared with '+labelDate(previous.s.completedAt)+'.'))+'</p></section>';
}
