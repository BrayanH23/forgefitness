import { dayKey } from './recovery.js';
import { program } from './program.js';

export const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const defaultWeek=[...program.map(w=>w.id),null,null];
export const weekdayIndex=(date=new Date())=>(date.getDay()+6)%7;
export function weekId(date=new Date()){
 const monday=new Date(date);
 monday.setDate(monday.getDate()-weekdayIndex(monday));
 return dayKey(monday);
}
export function validWeek(value){
 return Array.isArray(value)&&value.length===7&&
  value.filter(v=>v===null).length===2&&program.every(w=>value.filter(v=>v===w.id).length===1);
}
export function shiftWorkout(week,from,to,{today=0,done=[],active=null}={}){
 if(!validWeek(week)||!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>6||to<today||to>6||to<=from||!week[from])return null;
 const locked=new Set([...done,active]);
 if(locked.has(week[from]))return null;
 const result=week.slice();
 const queue=week.slice(from).map((id,i)=>({id,slot:i+from})).filter(({id})=>id&&!locked.has(id));
 for(const {slot} of queue)result[slot]=null;
 let next=to;
 for(const {id,slot} of queue){
  next=Math.max(next,slot);
  while(next<7&&result[next]!==null)next++;
  if(next>6)return null;
  result[next++]=id;
 }
 return result[to]===week[from]?result:null;
}
