import { dayKey } from './recovery.js';
export const CARDIO_GOAL=3;
export function validateCardio(v){
 if(!v||!['treadmill','bike'].includes(v.type))throw Error('Choose treadmill or bike.');
 if(typeof v.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date)throw Error('Invalid cardio date.');
 if(typeof v.minutes!=='number'||!Number.isFinite(v.minutes)||v.minutes<=0||v.minutes>1440)throw Error('Duration must be greater than 0 and at most 1440 minutes.');
 const out={type:v.type,date:v.date,minutes:v.minutes};
 for(const [k,min,max] of [['distance',0,1000],['speed',0,100],['incline',-30,40],['resistance',0,1000]]){
 const n=v[k]??null;if(n!==null&&(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max))throw Error('Invalid '+k+'.');out[k]=n;}
 if(v.type==='bike')out.incline=null;else out.resistance=null;
 out.intensity=v.intensity??'';if(!['','easy','moderate','hard'].includes(out.intensity))throw Error('Invalid intensity.');
 return out;
}
export function cardioHistory(settings){return settings.filter(s=>/^cardio:[a-f0-9-]{36}$/.test(s.key)).flatMap(s=>{try{return [{id:s.key.slice(7),...validateCardio(s.value)}]}catch{return []}}).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));}
export function cardioWeek(records,now=new Date()){const start=new Date(now);start.setDate(start.getDate()-(start.getDay()+6)%7);const from=dayKey(start),to=dayKey(now);const rows=records.filter(x=>x.date>=from&&x.date<=to);return {count:rows.length,minutes:rows.reduce((s,x)=>s+x.minutes,0)};}
export function elapsedMinutes(start,now=Date.now()){return Math.max(0,Math.round((now-start)/6000)/10);}
