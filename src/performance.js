// Read-only analytics derived from completed workout snapshots.
export function analyzePerformance(history, now = new Date()) {
  const start = new Date(now);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  start.setHours(0,0,0,0);
  const previous = new Date(start); previous.setDate(previous.getDate()-7);
  const end = new Date(start); end.setDate(end.getDate()+7);
  const elapsed = new Date(now); elapsed.setDate(elapsed.getDate()-7);
  const weeks = {current:{sets:0,volume:0,sessions:0},previous:{sets:0,volume:0,sessions:0}};
  const muscles = new Map(), exercises = new Map();
  const sessions = history.filter(s=>s.status==='completed' && Number.isFinite(Date.parse(s.completedAt))).slice().sort((a,b)=>Date.parse(a.completedAt)-Date.parse(b.completedAt));
  for (const session of sessions) {
    const date = new Date(session.completedAt);
    const week = date>=start && date<end && date<=now ? weeks.current : date>=previous && date<start && date<=elapsed ? weeks.previous : null;
    if(week) week.sessions++;
    for(const e of session.exercises || []) {
      const sets=(e.logs || []).filter(s=>s.completed && Number.isFinite(s.reps) && s.reps>0);
      if(!sets.length) continue;
      const weighted=e.weightMode!=='bodyweight' && e.unit!=='seconds';
      const valid=sets.filter(s=>Number.isFinite(s.weight)&&s.weight>=0);
      const multiplier=['per-dumbbell','per-side'].includes(e.weightMode)?2:1;
      const volume=weighted?valid.reduce((sum,s)=>sum+s.weight*s.reps*multiplier,0):0;
      if(week){week.sets+=sets.length;week.volume+=volume;}
      if(week===weeks.current) muscles.set(e.muscle||'Other',(muscles.get(e.muscle||'Other')||0)+sets.length);
      const key=JSON.stringify([e.id,e.weightMode,e.unit]);
      if(!exercises.has(key)) exercises.set(key,{name:e.name,weightMode:e.weightMode,unit:e.unit,weighted,points:[],bestWeight:null,bestReps:null});
      const record=exercises.get(key);
      const weight=weighted&&valid.length?Math.max(...valid.map(s=>s.weight)):null;
      const reps=Math.max(...sets.map(s=>s.reps));
      const repsAtWeight=weight===null?reps:Math.max(...valid.filter(s=>s.weight===weight).map(s=>s.reps));
      const loggedSets=(e.logs || []).flatMap((s,index) =>
        s.completed && Number.isFinite(s.reps) && s.reps>0
          ? [{number:index+1,reps:s.reps,weight:Number.isFinite(s.weight)&&s.weight>=0?s.weight:null}] : []);
      record.points.push({date:session.completedAt,weight,reps:repsAtWeight,volume,sets:sets.length,loggedSets});
      if(weight!==null) record.bestWeight=record.bestWeight===null?weight:Math.max(record.bestWeight,weight);
      record.bestReps=record.bestReps===null?reps:Math.max(record.bestReps,reps);
    }
  }
  return {weeks,muscles:[...muscles].sort((a,b)=>b[1]-a[1]),exercises:[...exercises.values()].sort((a,b)=>a.name.localeCompare(b.name)),sessions:sessions.length};
}
