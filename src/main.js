import { renderProgressSpotlight } from './progressSpotlight.js';
import { mountRestTimer, restMs } from './restTimer.js';
import { weekdays, trainingPlans, planForWeek, validPlan, scheduleKey, weekProgress, weekdayIndex, weekId, validWeek, shiftWorkout } from './trainingWeek.js';
import { weeklySummary } from './weeklyReview.js';
import { buildCoach, coachHighlights } from './coach.js';
import { MEASUREMENTS, ANGLES, MAX_PHOTOS, validatePhysique, validatePhoto, physiqueHistory, photoHistory, physiqueStats, compressPhoto } from './physique.js';
import { validateCardio, cardioHistory, cardioWeek, elapsedMinutes, CARDIO_GOAL } from './cardio.js';
import { dayKey, groups, validateRecovery, recoveryHistory, guidance } from './recovery.js';
import { analyzePerformance } from './performance.js';

import { allWorkouts, exercises } from './program.js';

import {
  getRecommendation,
  getPerformance,
} from './progression.js';

import {
  openDatabase,
  getCompletedSessions,
  correctCompletedSet,
  deleteSession,
  getSetting,
  getAllSettings,
  saveSetting,
  deleteRecovery,
  deleteCardio,
  deletePhysique,
} from './db.js';

import {
  downloadBackup,
  readBackupFile,
  restoreBackup,
} from './backup.js';

import {
  customizeWorkout,
  loadWorkout,
  getCurrentWorkout,
  startWorkout,
  updateSet,
  undoLastSet,
  changeWorkoutRest,
  getWorkoutProgress,
  finishWorkout,
  discardWorkout,
} from './workout.js';

const app = document.querySelector('#app');

let history = [];
let recovery = [];
let cardio=[];
let physique=[],photos=[],physiqueDate=null;
async function refreshPhysique(){const settings=await getAllSettings();physique=physiqueHistory(settings);photos=photoHistory(settings);}
async function refreshHealthRecords(){const settings=await getAllSettings();recovery=recoveryHistory(settings);cardio=cardioHistory(settings);physique=physiqueHistory(settings);photos=photoHistory(settings);}
let cardioEdit=null;
let cardioTimer=null;
let currentPage = 'home';
let busy = false;
let lastBackup = null;
let scheduleSettings = new Map();
let showAllSets = false;
let progressSelection=null;
let recapSessionId=null,historyFromRecap=false;
const focusPickKey='stryvex-exercise-pick-v1';
let focusPick=null;
try{focusPick=JSON.parse(sessionStorage.getItem(focusPickKey)||'null');}catch{}
function setFocusPick(session,exerciseId){
 focusPick=exerciseId?{sessionId:session.id,exerciseId}:null;
 try{if(focusPick)sessionStorage.setItem(focusPickKey,JSON.stringify(focusPick));else sessionStorage.removeItem(focusPickKey);}catch{}
}
const weekPlan=(id=weekId())=>planForWeek(scheduleSettings,id);
const weekKey=(plan=weekPlan(),id=weekId())=>scheduleKey(plan.id,id);
const nextWeekId=()=>{const date=new Date();date.setDate(date.getDate()+7);return weekId(date);};
const displayWorkout=workout=>String(workout.name??'Workout')+(String(workout.workoutId??workout.id).startsWith('full-body-')?'':' Day');
function thisWeek(){
 const id=weekId(),plan=weekPlan(id),saved=scheduleSettings.get(weekKey(plan,id));
 return validWeek(saved,plan.id)?saved:plan.week;
}
async function loadSchedules(){
 scheduleSettings=new Map((await getAllSettings())
  .filter(({key,value})=>/^training-plan:\d{4}-\d{2}-\d{2}$/.test(key)?validPlan(value):
    /^training-schedule:(full-body:)?\d{4}-\d{2}-\d{2}$/.test(key)&&validWeek(value,key.includes('full-body:')?'full-body':'pplul'))
  .map(({key,value})=>[key,value]));
}
function scheduleShiftContext(){
 return {today:weekdayIndex(),done:getWeeklyHistory().map(x=>x.workoutId),active:getCurrentWorkout()?.workoutId};
}

function formatDuration(startedAt, completedAt = null) {
  const start = new Date(startedAt).getTime();

  const end = completedAt
    ? new Date(completedAt).getTime()
    : Date.now();

  if (!startedAt || !Number.isFinite(start) ||
      !Number.isFinite(end)) {
    return '—';
  }

  const seconds = Math.max(
    0,
    Math.floor((end - start) / 1000)
  );

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const pad = value =>
    String(value).padStart(2, '0');

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(secs)}`
    : `${pad(minutes)}:${pad(secs)}`;
}

function updateWorkoutDuration() {
  const display = document.querySelector(
    '#workout-duration'
  );

  if (!display) return;

  const session = getCurrentWorkout();

  if (!session) return;

  display.textContent = formatDuration(
    session.startedAt
  );
}

setInterval(updateWorkoutDuration, 1000);


const icons = {
  home: '<path d="m3 10 9-7 9 7v11H3z"/><path d="M9 21v-8h6v8"/>',
  workout: '<path d="m6.5 17.5 11-11M4 14l6 6M14 4l6 6M2 16l6 6M16 2l6 6"/>',
  progress: '<path d="M3 3v18h18M7 15l4-4 4 2 6-7"/>',
  physique: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 10a5 5 0 0 1 10 0M12 10l2-3"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
};

function icon(name) {
  return `
    <svg viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true">
      ${icons[name]}
    </svg>
  `;
}

function header(action='') {
  return `<header class="header"><div class="brand">STRYVEX<span class="accent">.</span></div>${action}</header>`;
}

function navigation(active) {
  const items = [
    ['home', 'Home'],
    ['workout', 'Workout'],
    ['progress', 'Progress'],
    ['physique', 'Physique'],
    ['profile', 'Profile'],
  ];

  return `
    <nav class="bottom-nav" aria-label="Main navigation">
      ${items.map(([id, label]) => `
        <button
          class="nav-item ${active === id ? 'active' : ''}"
          data-page="${id}" ${active === id ? 'aria-current="page"' : ''}>
          ${icon(id)}
          <span>${label}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(
    'en-CA',
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }
  );
}

function getToday() {
  const date = new Date(),dayIndex=weekdayIndex(date);
  const workout=allWorkouts.find(w=>w.id===thisWeek()[dayIndex])??null;
  return {date,dayIndex,workout};
}

function getWeekStart() {
  const date = new Date();
  const offset = (date.getDay() + 6) % 7;

  date.setDate(date.getDate() - offset);
  date.setHours(0, 0, 0, 0);

  return date;
}

function getWeeklyHistory() {
  const start = getWeekStart();
  const end = new Date(start);

  end.setDate(end.getDate() + 7);

  return history.filter(session => {
    const date = new Date(session.completedAt);
    return date >= start && date < end;
  });
}

function sessionStats(session) {
  let sets = 0;
  let volume = 0;

  for (const exercise of session.exercises) {
    for (const set of exercise.logs) {
      if (!set.completed) continue;

      sets++;

      if (exercise.unit === 'seconds') continue;
      if (exercise.weightMode === 'bodyweight') continue;

      const multiplier =
        exercise.weightMode === 'per-dumbbell' ||
        exercise.weightMode === 'per-side'
          ? 2
          : 1;

      volume +=
        (set.weight || 0) *
        set.reps *
        multiplier;
    }
  }

  return { sets, volume };
}

function getStats(sessions) {
  return sessions.reduce(
    (total, session) => {
      const stats = sessionStats(session);

      total.sets += stats.sets;
      total.volume += stats.volume;

      return total;
    },
    { sets: 0, volume: 0 }
  );
}

function statCard(label, value) {
  return `
    <div class="card">
      <p class="stat-label">${label}</p>
      <div class="stat-value"
        style="margin-top:10px">
        ${value}
      </div>
    </div>
  `;
}

function progressBar(percentage) {
  return `
    <div role="progressbar" aria-label="Completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage}" style="
      height:7px;
      background:var(--surface-raised);
      border-radius:20px;
      overflow:hidden;
    ">
      <div style="
        width:${percentage}%;
        height:100%;
        background:var(--accent);
        border-radius:20px;
        transition:width .2s ease;
      "></div>
    </div>
  `;
}

function recoveryCard(){
 const today=recovery.find(x=>x.date===dayKey());
 const select=(key,label,low,high)=>'<label>'+label+'<select data-recovery="'+key+'" style="width:100%;padding:10px;background:var(--surface-raised);color:inherit">'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+((today?.[key]??3)===n?'selected':'')+'>'+n+(n===1?' — '+low:n===5?' — '+high:'')+'</option>').join('')+'</select></label>';
 return `<section class="section"><details class="card" id="recovery-card"><summary style="color:var(--accent);padding:8px 0">Daily recovery · ${today?'Logged':'Optional check-in'}</summary><div class="stack" style="margin-top:12px"><p class="muted">${guidance(today)}</p><label>Sleep (hours)<input data-recovery="sleep" type="number" min="0" max="24" step="0.25" value="${today?.sleep??''}" style="width:100%;padding:10px"></label>${select('quality','Sleep quality','Poor','Excellent')}${select('energy','Energy','Low','High')}${select('stress','Stress','Low','High')}<p>Sore muscle groups</p>${groups.map(g=>`<label><input type="checkbox" data-sore="${g}" ${today?.soreness.includes(g)?'checked':''}> ${g}</label>`).join('')}<button class="primary-button" data-action="save-recovery">Save check-in</button><button class="secondary-button" data-action="clear-recovery">Clear today's check-in</button><p class="muted">Self-reported guidance, not a medical assessment.</p></div></details></section>`;
}
function recoveryTrends(){
 const recent=recovery.slice(0,7);
 if(!recent.length)return '<div class="card muted">No recovery check-ins yet.</div>';
 const avg=k=>(recent.reduce((s,x)=>s+x[k],0)/recent.length).toFixed(1);
 return `<details class="card" id="recovery-history"><summary>Recovery · ${recovery.length} check-ins</summary><div class="stack" style="margin-top:12px"><p>Last ${recent.length} check-ins · Average sleep: ${avg('sleep')} h · Energy: ${avg('energy')}/5</p>${recovery.map(x=>`<p class="muted">${x.date} · ${x.sleep} h · Quality ${x.quality}/5 · Energy ${x.energy}/5 · Stress ${x.stress}/5 · Sore: ${x.soreness.join(', ')||'None'}</p><button class="secondary-button" data-action="delete-recovery" data-date="${x.date}">Delete ${x.date}</button>`).join('')}<button class="secondary-button" data-action="clear-all-recovery">Clear all recovery history</button></div></details>`;
}
function physiqueSummary(){
 const s=physiqueStats(physique);
 return `<section class="section"><div class="card stack"><p class="eyebrow accent">Physique</p><h2>${s.latest===null?'Log your first weigh-in':s.latest+' lb'}</h2><p class="muted">Target: 160–165 lb · ${s.average===null?'No trend yet':'7-day average '+s.average.toFixed(1)+' lb'}</p><button class="secondary-button" data-page="physique">Physique dashboard →</button></div></section>`;
}
function renderPhysique(){
 const date=physiqueDate||dayKey(),x=physique.find(v=>v.date===date),s=physiqueStats(physique);
 const field=(k,label)=>`<label>${label}<input data-physique="${k}" type="number" min="0" step="0.1" value="${x?.[k]??''}" style="width:100%;padding:10px"></label>`;
 const weights=s.weights.slice(0,60).reverse(),min=Math.min(...weights.map(v=>v.weight)),max=Math.max(...weights.map(v=>v.weight));
 const points=weights.map((v,i)=>[12+i*296/Math.max(1,weights.length-1),90-(max===min?40:(v.weight-min)/(max-min)*76)]);
 const chart=weights.length>1?`<svg viewBox="0 0 320 100" width="100%" role="img" aria-label="Weight trend, oldest to newest"><polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${points.map(p=>p.join(',')).join(' ')}"/></svg><p class="muted">${weights[0].date}: ${weights[0].weight} lb → ${weights.at(-1).date}: ${weights.at(-1).weight} lb</p>`:'<p class="muted">Log two weigh-ins to see a trend.</p>';
 app.innerHTML=`${header()}<div class="studio-page-heading"><p class="eyebrow accent">Body metrics</p><h1>Physique</h1></div><section class="section"><div class="card stack"><p class="eyebrow accent">Weight trend · target 160–165 lb</p><h2>${s.latest===null?'No weigh-ins':s.latest+' lb'}</h2><p>7-day average: ${s.average===null?'—':s.average.toFixed(1)+' lb'} · Overall change: ${s.change===null?'—':s.change.toFixed(1)+' lb'}</p>${chart}</div></section><section class="section"><div class="card stack"><h2>Daily measurements</h2><label>Date<input id="physique-date" type="date" value="${date}" style="width:100%;padding:10px"></label>${field('weight','Bodyweight (lb)')}<details><summary>Optional measurements (inches)</summary><div class="stack">${MEASUREMENTS.map(k=>field(k,k[0].toUpperCase()+k.slice(1))).join('')}</div></details><button class="primary-button" data-action="save-physique">Save measurements</button></div></section><details class="progress-details" id="physique-changes"><summary>Measurement changes</summary><div class="studio-detail-body stack">${MEASUREMENTS.map(k=>{const rows=physique.filter(v=>v[k]!==null);return `<p>${k}: ${rows.length?rows[0][k]+' in':'—'} ${rows.length>1?' · Change '+(rows[0][k]-rows.at(-1)[k]).toFixed(1)+' in':''}</p>`}).join('')}</div></details><details class="progress-details" id="physique-history"><summary>Measurement history · ${physique.length}</summary><div class="studio-detail-body stack">${physique.map(v=>`<div class="card stack"><p>${v.date} · ${v.weight===null?'No weight':v.weight+' lb'}</p><p class="muted">${MEASUREMENTS.filter(k=>v[k]!==null).map(k=>k+' '+v[k]+' in').join(' · ')}</p><button class="secondary-button" data-action="edit-physique" data-date="${v.date}">Edit</button><button class="secondary-button" data-action="delete-physique" data-date="${v.date}">Delete</button></div>`).join('')||'<p class="muted">No measurements yet.</p>'}</div></details><details class="progress-details" id="physique-photos"><summary>Progress photos · ${photos.length}</summary><div class="studio-detail-body stack"><p class="muted">Local only. Photos are included in unencrypted backups. ${photos.length}/${MAX_PHOTOS} photos stored.</p><label>Date<input id="photo-date" type="date" value="${date}" style="width:100%;padding:10px"></label><label>Angle<select id="photo-angle" style="width:100%;padding:10px;background:var(--surface-raised);color:inherit">${ANGLES.map(a=>'<option>'+a+'</option>').join('')}</select></label><input id="photo-file" type="file" accept="image/*"><button class="primary-button" data-action="save-photo">Save photo</button><div class="stack">${photos.map(p=>`<details class="card"><summary>${p.date} · ${p.angle}</summary><img loading="lazy" src="${p.image}" alt="${p.angle} progress photo" style="width:100%;max-height:450px;object-fit:contain"><button class="secondary-button" data-action="delete-photo" data-date="${p.date}" data-angle="${p.angle}">Delete photo</button></details>`).join('')}</div></div></details>${navigation('physique')}`;
}
function cardioSummary(){
 const w=cardioWeek(cardio);
 return `<section class="section"><div class="card stack"><p class="eyebrow accent">Cardio</p><h2>${w.count}/${CARDIO_GOAL} sessions this week</h2>${progressBar(Math.min(100,w.count/CARDIO_GOAL*100))}<p class="muted">${Number(w.minutes.toFixed(1))} minutes this week</p><button class="secondary-button" data-page="cardio">Log cardio →</button></div></section>`;
}
function renderCardio(){
 const x=cardio.find(v=>v.id===cardioEdit);
 const field=(k,label,step='0.1')=>`<label>${label}<input data-cardio="${k}" type="number" step="${step}" value="${x?.[k]??''}" style="width:100%;padding:10px"></label>`;
 const w=cardioWeek(cardio);
 app.innerHTML=`${header('<button class="quiet-button" data-page="home">Back to Home</button>')}<div class="studio-page-heading"><p class="eyebrow accent">Conditioning</p><h1>Cardio</h1></div><section class="section"><div class="card stack"><p class="accent">${w.count}/${CARDIO_GOAL} weekly sessions · ${Number(w.minutes.toFixed(1))} min</p><h2>${x?'Edit session':'Log session'}</h2><label>Activity<select data-cardio="type" style="width:100%;padding:10px;background:var(--surface-raised);color:inherit"><option value="treadmill">Treadmill</option><option value="bike" ${x?.type==='bike'?'selected':''}>Stationary bike</option></select></label><label>Date<input data-cardio="date" type="date" value="${x?.date??dayKey()}" style="width:100%;padding:10px"></label>${field('minutes','Duration (minutes)')}<div class="row between"><button class="secondary-button" data-action="cardio-timer">${cardioTimer?'Stop timer':'Start timer'}</button><span id="cardio-clock" class="muted">${cardioTimer?elapsedMinutes(cardioTimer)+' min':'Optional timer'}</span></div><details><summary>Optional details</summary><div class="stack">${field('distance','Distance (km)')}${field('speed','Average speed (km/h)')}${field('incline','Treadmill incline (%)')}${field('resistance','Bike resistance (machine level)')}<label>Intensity<select data-cardio="intensity" style="width:100%;padding:10px;background:var(--surface-raised);color:inherit">${['','easy','moderate','hard'].map(v=>`<option value="${v}" ${(x?.intensity??'')===v?'selected':''}>${v||'Not recorded'}</option>`).join('')}</select></label></div></details><button class="primary-button" data-action="save-cardio">Save session</button>${x?'<button class="secondary-button" data-action="cancel-cardio">Cancel edit</button>':''}</div></section><section class="section stack"><h2>Cardio history</h2>${cardio.map(v=>`<div class="card stack"><h3>${v.type==='bike'?'Stationary bike':'Treadmill'}</h3><p class="muted">${v.date} · ${v.minutes} min ${v.distance!==null?' · '+v.distance+' km':''} ${v.intensity?' · '+v.intensity:''}</p><p class="muted">${v.speed!==null?'Speed '+v.speed+' km/h · ':''}${v.incline!==null?'Incline '+v.incline+'%':''}${v.resistance!==null?'Resistance '+v.resistance:''}</p><button class="secondary-button" data-action="edit-cardio" data-id="${v.id}">Edit</button><button class="secondary-button" data-action="delete-cardio" data-id="${v.id}">Delete</button></div>`).join('')||'<p class="muted">No cardio sessions yet.</p>'}</section>`;
}
setInterval(()=>{const el=document.querySelector('#cardio-clock');if(el&&cardioTimer)el.textContent=elapsedMinutes(cardioTimer)+' min';},1000);
function coachCard(weekly=false){
 const advice=buildCoach({history,recovery,cardio,physique,workout:getToday().workout});
 const plan=weekPlan(),done=weekProgress(plan,getWeeklyHistory()).completed;
 return `<section class="section"><details class="card"><summary style="color:var(--accent)">STRYVEX Coach · ${weekly?'Weekly review':safeNote(advice.title)}</summary><div class="stack" style="margin-top:14px">${weekly?`<p>Strength: ${done}/${plan.days} (${plan.label}) · Cardio: ${advice.weekly.cardio}/3</p><p>Recovery: ${advice.weekly.recovery} check-ins</p><p>${safeNote(advice.weekly.weight)}</p><label>Summary period<select id="review-period" style="width:100%;padding:10px;background:var(--surface-raised);color:inherit"><option value="current">This week</option><option value="previous">Last completed week</option></select></label><button class="secondary-button" data-action="copy-weekly-review">Copy weekly summary</button><p id="review-copy-status" class="muted" role="status"></p><p class="muted" style="font-size:12px">Paste into ChatGPT for recommendations. No photos or automatic sharing.</p><textarea id="review-copy-fallback" hidden readonly style="width:100%;min-height:160px"></textarea>`:coachHighlights(advice).map(p=>'<p>'+safeNote(p)+'</p>').join('')}<p class="muted" style="font-size:12px">Advisory only · No automatic changes</p></div></details></section>`;
}
// Decorative and local: the plate never affects layout or input targets.
function studioPlate(){
  return `<svg class="studio-plate" viewBox="0 0 248 248" fill="none" aria-hidden="true" focusable="false">
    <defs><radialGradient id="plate-metal"><stop stop-color="#536b40" stop-opacity=".29"/><stop offset=".77" stop-color="#32442b" stop-opacity=".46"/><stop offset="1" stop-color="#93b875" stop-opacity=".15"/></radialGradient></defs>
    <circle cx="124" cy="124" r="113" fill="url(#plate-metal)" stroke="#a7cc84" stroke-opacity=".27"/>
    <circle cx="124" cy="124" r="104" stroke="#a7cc84" stroke-opacity=".19"/>
    <circle cx="124" cy="124" r="91" stroke="#c8fa75" stroke-opacity=".13" stroke-dasharray="1 5"/>
    <g class="plate-grips" stroke="#a2c882" stroke-opacity=".31" stroke-width="2">
      <path d="M96 58a72 72 0 0 1 56 0l-8 17a53 53 0 0 0-40 0z"/>
      <path d="M96 58a72 72 0 0 1 56 0l-8 17a53 53 0 0 0-40 0z" transform="rotate(120 124 124)"/>
      <path d="M96 58a72 72 0 0 1 56 0l-8 17a53 53 0 0 0-40 0z" transform="rotate(240 124 124)"/>
    </g>
    <circle cx="124" cy="124" r="27" stroke="#bfdba5" stroke-opacity=".33"/>
    <circle cx="124" cy="124" r="18" fill="#141d14" stroke="#b0ca99" stroke-opacity=".28"/>
    <path class="plate-arc" d="M124 11a113 113 0 0 1 113 113" pathLength="1" stroke="#c8fa75" stroke-width="1.65" stroke-linecap="round"/>
  </svg>`;
}

function setMeter({completed,total,percentage}){
  if(total<1||total>32)return progressBar(percentage);
  return `<div class="set-meter" role="progressbar" aria-label="Sets logged" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${completed}">${Array.from({length:total},(_,i)=>`<span class="${i<completed?'is-logged':''}" aria-hidden="true"></span>`).join('')}</div>`;
}

let setFeedbackTimer;
function confirmSetSaved(){
  const status=document.querySelector('#set-live-status');
  if(status) status.textContent='Set saved.';
  const dock=app.querySelector('.workout-dock');
  if(!dock)return;
  app.querySelector('#forge-rest-timer')?.classList.add('rest-just-started');
  const note=document.createElement('span');note.className='set-feedback';note.setAttribute('aria-hidden','true');
  note.textContent='✓ Set saved';dock.append(note);
  const ticks=app.querySelectorAll('.set-meter .is-logged');
  ticks[ticks.length-1]?.classList.add('set-milestone');
  clearTimeout(setFeedbackTimer);
  setFeedbackTimer=setTimeout(()=>{note.remove();if(status)status.textContent='';},1600);
}

function renderDashboard() {
  const { date, dayIndex, workout } = getToday();
  const active = getCurrentWorkout();
  const weekly = getWeeklyHistory();
  const stats = getStats(weekly);
  const plan=weekPlan(),planProgress=weekProgress(plan,weekly);
  const progress = getWorkoutProgress(active);
  const alreadyDone=workout&&weekly.some(s=>s.workoutId===workout.id);
  const completedDays = new Set(weekly.map(s=>(new Date(s.completedAt).getDay()+6)%7));
  const mode=active?'Workout in progress':alreadyDone?'Completed this week':workout?'Strength training':'Recovery day';
  const name=active||workout?displayWorkout(active||workout):'Rest Day';
  const action=active?'Resume workout':workout&&!alreadyDone?'Start workout':'View training plan';
  const actionAttr=active||!workout||alreadyDone?'data-page="workout"':`data-start="${safeNote(workout.id)}"`;
  const cardioStats=cardioWeek(cardio);
  const schedule=thisWeek();
  app.innerHTML = `
    ${header()}
    <div class="studio-home">
      <section class="studio-today" aria-labelledby="today-title">
        <div class="today-hero">
          ${studioPlate()}
          <div class="today-date"><span>Today</span><span>${formatDate(date)}</span></div>
          <div class="studio-hero-copy">
            <p class="eyebrow accent">${mode}</p>
            <h1 id="today-title">${safeNote(name)}</h1>
            <p class="muted">${active?`${progress.completed} of ${progress.total} sets logged`:workout?safeNote(workout.muscles):'Take a break or keep it light.'}</p>
            ${active?progressBar(progress.percentage):workout?`<p class="today-meta"><span>${workout.exercises.length} exercises</span><span>${plan.duration}</span></p>`:''}
          </div>
          <button class="primary-button" ${actionAttr}>${action}<span aria-hidden="true">→</span></button>
        </div>
        <section class="studio-week" aria-labelledby="studio-week-title">
          <div class="row between"><h2 id="studio-week-title">This week</h2><span class="muted">${planProgress.completed} / ${plan.days} workouts</span></div>
          <p class="week-plan-label muted">${plan.label}${planProgress.other?' · '+planProgress.other+' from another plan also logged':''}</p>
          <ol class="studio-week-days">${['M','T','W','T','F','S','S'].map((label,index)=>{
            const done=completedDays.has(index), current=index===dayIndex, planned=!!schedule[index];
            return `<li class="${done?'day-done':''}" ${current?'aria-current="date"':''}><span aria-hidden="true">${label}</span><span class="studio-day-mark" aria-hidden="true">${done?'✓':planned?'•':'–'}</span><span class="sr-only">${weekdays[index]}, ${done?'workout logged':planned?'scheduled':'rest'}</span></li>`;
          }).join('')}</ol>
          <div class="studio-week-stats"><span><strong>${stats.sets}</strong> sets</span><span><strong>${stats.volume.toLocaleString()}</strong> lb volume</span><button class="quiet-button" data-page="progress">Progress <span aria-hidden="true">↗</span></button></div>
        </section>
      </section>
      <div class="studio-secondary">
        <section class="studio-group" aria-labelledby="training-tools">
          <h2 id="training-tools">Training tools</h2>
          <div class="today-support">${recoveryCard()}${coachCard()}</div>
          <button class="studio-link" data-page="cardio"><span>Cardio</span><span class="muted">${cardioStats.count} / ${CARDIO_GOAL} sessions <span aria-hidden="true">›</span></span></button>
        </section>
        <section class="studio-group" aria-labelledby="recent-title">
          <div class="row between"><h2 id="recent-title">Recent workouts</h2>${history.length?'<button class="quiet-button" data-page="progress">See all</button>':''}</div>
          <div class="history-list">${history.length?history.slice(0,3).map(historyCard).join(''):'<p class="muted studio-empty">Your completed workouts will show up here.</p>'}</div>
        </section>
      </div>
    </div>
    ${navigation('home')}
  `;
}

function renderWorkout() {
  const active=getCurrentWorkout();
  if(active){renderActiveWorkout(active);return;}
  const {dayIndex}=getToday(),schedule=thisWeek(),ctx=scheduleShiftContext(),plan=weekPlan(),nextPlan=weekPlan(nextWeekId());
  app.innerHTML = `
    ${header()}
    <div class="studio-page-heading"><p class="eyebrow accent">This week</p><h1>Training plan</h1><p class="muted">${plan.description}</p></div>
    <fieldset class="routine-switch"><legend>Plan for this week</legend>
      <div class="routine-options">${Object.values(trainingPlans).map(option=>`<button type="button" class="secondary-button" data-week-plan="${option.id}" aria-pressed="${plan.id===option.id}"><strong>${option.label}</strong><span>${option.days} days</span></button>`).join('')}</div>
      <p class="muted">${plan.id==='full-body'?'Full Body starts on Mon, Wed, Fri. Future weeks default to PPLUL unless you change them.':'Choose Full Body when you have less time.'} Changing plans keeps your workout history.</p>
    </fieldset>
    <section class="studio-plan" aria-label="Weekly workouts">
      ${schedule.map((workoutId,day)=>{
        const workout=allWorkouts.find(w=>w.id===workoutId);
        if(!workout)return '';
        const done=ctx.done.includes(workoutId);
        const options=weekdays.flatMap((name,to)=>shiftWorkout(schedule,day,to,ctx)?[`<option value="${to}">${name}</option>`]:[]);
        return `<details class="studio-plan-item" name="weekly-workouts" ${day===dayIndex&&!done?'open':''}>
          <summary><span class="plan-day">${weekdays[day].slice(0,3)}</span><span><strong>${displayWorkout(workout)}</strong><small>${done?'Completed':day===dayIndex?'Scheduled today':day<dayIndex?'Earlier this week':workout.exercises.length+' exercises'}</small></span></summary>
          <div class="studio-plan-body stack"><p class="muted">${workout.muscles} · ${workout.exercises.reduce((sum,e)=>sum+e.sets,0)} sets</p>
          <button class="${done?'secondary':'primary'}-button" data-start="${workout.id}">${done?'Repeat':'Start'} ${workout.name} <span aria-hidden="true">→</span></button>
          ${options.length?`<details class="plan-reschedule"><summary>Reschedule</summary><div class="week-move"><select aria-label="Move ${workout.name} to" data-week-day="${day}"><option value="">Choose a day</option>${options.join('')}</select><button class="secondary-button" data-move-workout="${day}">Move</button></div></details>`:''}</div>
        </details>`;
      }).join('')}
    </section>
    <p class="studio-plan-note muted">Moving a workout shifts later sessions. Completed workouts stay put.</p>
    ${scheduleSettings.has(weekKey())?'<button class="secondary-button" data-action="reset-week">Reset schedule</button>':''}
    <details class="progress-details next-week-picker" id="next-week-plan">
      <summary>Next week’s plan · ${nextPlan.label}</summary>
      <fieldset class="routine-switch"><legend>Plan for next week</legend><div class="routine-options">
      ${Object.values(trainingPlans).map(option=>`<button type="button" class="secondary-button" data-week-plan="${option.id}" data-plan-period="next" aria-pressed="${nextPlan.id===option.id}"><strong>${option.label}</strong><span>${option.days} days</span></button>`).join('')}
      </div></fieldset>
    </details>
    ${navigation('workout')}`;
}

function weightLabel(exercise) {
  switch (exercise.weightMode) {
    case 'bodyweight':
      return 'Bodyweight';
    case 'single-dumbbell':
      return 'Single dumbbell';
    case 'per-side':
      return 'Weight per side';
    default:
      return 'Weight per dumbbell';
  }
}
function renderRecommendation(exercise, workoutId) {
  const advice = getRecommendation(
    exercise,
    history,
    workoutId
  );

  const colors = {
    baseline: '#9ca3af',
    increase: 'var(--accent)',
    reps: 'var(--accent)',
    maintain: '#f5c76b',
    reassess: '#f5a36b',
    reduce: '#f5a36b',
    limit: 'var(--accent)',
  };

  const symbols = {
    baseline: '◎',
    increase: '↗',
    reps: '↗',
    maintain: '→',
    reassess: '!',
    reduce: '↘',
    limit: '✓',
  };

  const color =
    colors[advice.type] || 'var(--accent)';

  const symbol =
    symbols[advice.type] || '◎';

  const targetLabel =
    exercise.unit === 'seconds'
      ? 'Target duration'
      : 'Target reps';

  return `
    <div style="
      background:var(--surface-raised);
      border:1px solid var(--border);
      border-left:3px solid ${color};
      border-radius:12px;
      padding:14px;
    ">

      <div class="row" style="
        gap:8px;
        align-items:center;
        color:${color};
        margin-bottom:10px;
      ">
        <span style="
          font-size:18px;
          font-weight:700;
        ">
          ${symbol}
        </span>

        <span style="
          font-size:10px;
          font-weight:700;
          letter-spacing:1.3px;
        ">
          TRAINING GUIDANCE
        </span>
      </div>

      <h3 style="
        font-size:16px;
        line-height:1.4;
      ">
        ${advice.title}
      </h3>

      ${advice.weight !== null ||
        advice.target !== null ? `
        <div style="
          display:grid;
          grid-template-columns:repeat(
            ${advice.weight !== null &&
              advice.target !== null ? 2 : 1},
            minmax(0,1fr)
          );
          gap:12px;
          margin:14px 0;
        ">

          ${advice.weight !== null ? `
            <div>
              <p class="muted" style="
                font-size:11px;
                margin-bottom:5px;
              ">
                Suggested weight
              </p>

              <div style="
                font-size:24px;
                font-weight:700;
                color:${color};
              ">
                ${advice.weight}
                <span style="font-size:13px">
                  lb
                </span>
              </div>

              <p class="muted" style="
                font-size:10px;
                margin-top:4px;
              ">
                ${weightLabel(exercise)}
              </p>
            </div>
          ` : ''}

          ${advice.plan ? `<div class="focus-target">Set targets<br><strong>${advice.plan.join(' / ')}</strong></div>` : advice.target !== null ? `
            <div>
              <p class="muted" style="
                font-size:11px;
                margin-bottom:5px;
              ">
                ${targetLabel}
              </p>

              <div style="
                font-size:24px;
                font-weight:700;
              ">
                ${advice.target}
                <span style="font-size:13px">
                  ${exercise.unit === 'seconds'
                    ? 'sec'
                    : 'reps'}
                </span>
              </div>

              <p class="muted" style="
                font-size:10px;
                margin-top:4px;
              ">
                Per set
              </p>
            </div>
          ` : ''}

        </div>
      ` : ''}

      <p class="muted" style="
        font-size:12px;
        line-height:1.6;
        margin-top:8px;
      ">
        ${advice.message}
      </p>

      <p style="
        font-size:10px;
        color:var(--muted);
        border-top:1px solid var(--border);
        padding-top:10px;
        margin-top:12px;
      ">
        Based on your previous performance
        on this training day. Adjust according
        to your recovery and technique.
      </p>

    </div>
  `;
}

function safeNote(value) {
  return String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function customizationControls(exercise) {
  const session=getCurrentWorkout();
  const options=Object.values(exercises).filter(e=>e.muscle===exercise.muscle&&!session.exercises.some(x=>x.id===e.id));
  const id=safeNote(exercise.id);
  return `<details><summary style="padding:12px 0;color:var(--accent)">Customize exercise</summary>
  <div class="stack">
  <button class="secondary-button" data-custom="add-set" data-exercise="${id}">+ Add set</button>
  <button class="secondary-button" data-custom="remove-set" data-exercise="${id}">− Remove unfinished set</button>
  <button class="secondary-button" data-custom="targets" data-exercise="${id}">Change target range</button>
  ${!exercise.logs.some(s=>s.completed)&&options.length ? `<label>Substitute<select data-substitute="${id}" style="width:100%;padding:12px;background:var(--surface-raised);color:inherit"><option value="">Choose alternative</option>${options.map(e=>`<option value="${safeNote(e.id)}">${safeNote(e.name)}</option>`).join('')}</select></label><button class="secondary-button" data-custom="substitute" data-exercise="${id}">Apply substitution</button>`:''}
  <button class="secondary-button" data-custom="exercise-note" data-exercise="${id}">Edit exercise note</button>
  ${exercise.notes?`<p style="white-space:pre-wrap;overflow-wrap:anywhere">${safeNote(exercise.notes)}</p>`:''}
  </div></details>`;
}

// Unlogged numbers belong to this tab and never count as a performed set.
const draftKey='stryvex-set-drafts-v1';
let setDrafts=Object.create(null);
try{
 const saved=JSON.parse(sessionStorage.getItem(draftKey)||'{}');
 if(saved&&typeof saved==='object'&&!Array.isArray(saved))Object.assign(setDrafts,saved);
}catch{}
const draftId=(session,exercise,index)=>JSON.stringify([session.id,exercise.id,index]);
function getDraft(session,exercise,index){
 const value=setDrafts[draftId(session,exercise,index)];
 return {weight:typeof value?.weight==='string'?value.weight:'',reps:typeof value?.reps==='string'?value.reps:''};
}
function saveDrafts(){try{sessionStorage.setItem(draftKey,JSON.stringify(setDrafts));}catch{}}
function rememberDraft(session,exercise,index,field,value){
 if(!session||!exercise||!exercise.logs[index]||exercise.logs[index].completed||!['reps','weight'].includes(field))return;
 const id=draftId(session,exercise,index);
 setDrafts[id]={...getDraft(session,exercise,index),[field]:String(value).slice(0,20)};
 saveDrafts();
}
function clearDrafts(session,exercise=null,index=null){
 if(!session)return;
 if(exercise&&index!==null)delete setDrafts[draftId(session,exercise,index)];
 else for(const id of Object.keys(setDrafts)){
  try{
   const [sid,eid]=JSON.parse(id);
   if(sid===session.id&&(!exercise||eid===exercise.id))delete setDrafts[id];
  }catch{}
 }
 saveDrafts();
}
function actualEntry(scope,exercise){
 const weight=scope.querySelector('[data-field="weight"]'),reps=scope.querySelector('[data-field="reps"]');
 if(!reps?.value||!reps.validity.valid)return {invalid:reps,message:'Enter the actual '+(exercise.unit==='seconds'?'seconds':'reps')+' before logging.'};
 if(exercise.weightMode!=='bodyweight'&&(!weight?.value||!weight.validity.valid))return {invalid:weight,message:'Enter the weight you used, between 0 and 52.5 lb.'};
 return {changes:{...(weight?{weight:weight.value}:{}),reps:reps.value,completed:true}};
}

function renderExercise(exercise, session) {
  const {workoutId}=session;
  const completed = exercise.logs.filter(
    set => set.completed
  ).length;

  const bodyweight =
    exercise.weightMode === 'bodyweight';

  const unit =
    exercise.unit === 'seconds' ? 'SEC' : 'REPS';

  const comparison=getPerformance(exercise,history,workoutId)[0];
  const previous=comparison?.sets??[];

  return `
    <div class="card stack exercise-card"
      style="padding:16px">

      <div class="row between">
        <p class="eyebrow accent">
          ${exercise.muscle}
        </p>

        <span class="muted"
          style="font-size:12px">
          ${completed}/${exercise.logs.length}
        </span>
      </div>

      <h2 style="font-size:19px">
        ${safeNote(exercise.name)}
      </h2>

      <p class="muted" style="font-size:13px">
        ${exercise.sets} sets ×
        ${exercise.minReps}–${exercise.maxReps}
        ${exercise.unit}
      </p>

      <p class="muted" style="font-size:12px">
        ${weightLabel(exercise)}
        ${exercise.id === 'split-squat' ||
          exercise.weightMode === 'per-side'
            ? ' · Reps per side'
            : ''}
      </p>

      <div style="
        border-top:1px solid var(--border);
        padding-top:12px;
        font-size:12px;
        color:var(--muted);
      ">
        ${previous.length
          ? 'Comparable session ('+formatDate(comparison.date)+'): ' + previous.map(set =>
              bodyweight
                ? `${set.reps} ${exercise.unit}`
                : `${set.weight} lb × ${set.reps}`
            ).join(' · ')
          : 'No matching session yet. Establish your baseline.'}
      </div>

            ${renderRecommendation(exercise, workoutId)}
      ${customizationControls(exercise)}

      <div style="
        display:grid;
        grid-template-columns:26px 1fr 1fr 44px;
        gap:8px;
        text-align:center;
        font-size:10px;
        color:var(--muted);
      ">
        <span>SET</span>
        <span>${bodyweight ? 'LOAD' : 'LB'}</span>
        <span>${unit}</span>
        <span>DONE</span>
      </div>

      ${exercise.logs.map((set, index) => `
        <div class="set-row ${set.completed?'set-complete':''}" style="
          display:grid;
          grid-template-columns:26px 1fr 1fr 44px;
          gap:8px;
          align-items:center;
          text-align:center;
        ">

          <span style="
            color:${set.completed
              ? 'var(--accent)'
              : 'var(--muted)'};
            font-size:14px;
          ">
            ${index + 1}
          </span>

          ${bodyweight
            ? '<span class="muted" style="font-size:12px">BW</span>'
            : `
              <input
                type="number"
                inputmode="decimal"
                min="0"
                max="52.5"
                step="any"
                placeholder="—"
                aria-label="${safeNote(exercise.name)} set ${index + 1} weight"
                data-exercise="${safeNote(exercise.id)}"
                data-index="${index}"
                data-field="weight"
                value="${set.completed?(set.weight??''):safeNote(getDraft(session,exercise,index).weight)}"
                ${set.completed ? 'disabled' : ''}
              />
            `}

          <input
            type="number"
            inputmode="numeric"
            min="1"
            step="1"
            aria-label="${safeNote(exercise.name)} set ${index + 1} ${exercise.unit}"
            data-exercise="${safeNote(exercise.id)}"
            data-index="${index}"
            data-field="reps"
            value="${set.completed?(set.reps??''):safeNote(getDraft(session,exercise,index).reps)}"
            ${set.completed ? 'disabled' : ''}
          />

          <button
            aria-label="${set.completed
              ? 'Uncheck'
              : 'Complete'} set ${index + 1}"
            aria-pressed="${set.completed}"
            data-check="${safeNote(exercise.id)}"
            data-index="${index}"
            style="
              width:44px;
              height:44px;
              background:${set.completed
                ? 'var(--accent)'
                : 'var(--surface-raised)'};
              color:${set.completed
                ? 'var(--bg)'
                : 'var(--muted)'};
              font-size:21px;
              font-weight:700;
            ">
            ✓
          </button>
        </div>
      `).join('')}
    </div>
  `;
}

function focusSet(session){
 if(!session)return null;
 const picked=focusPick?.sessionId===session.id?session.exercises.find(e=>e.id===focusPick.exerciseId):null;
 const order=picked?[picked,...session.exercises.filter(e=>e!==picked)]:session.exercises;
 for(const exercise of order){
  const index=exercise.logs.findIndex(set=>!set.completed);
  if(index>=0)return {exercise,index};
 }
 return null;
}
function exercisePicker(session,current){
 if(!current||session.exercises.length<2)return '';
 return `<button type="button" class="quiet-button queue-button" data-action="open-queue" aria-haspopup="dialog" aria-label="Open exercise queue"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 5h12M4 10h12M4 15h7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><span>Lifts</span></button>
 <dialog class="lift-queue" id="lift-queue" aria-labelledby="lift-queue-title">
  <div class="queue-sheet">
   <div class="queue-grip" aria-hidden="true"></div>
   <header class="row between"><div><p class="eyebrow accent">In this workout</p><h2 id="lift-queue-title">Exercise queue</h2></div><button type="button" class="quiet-button queue-close" data-action="close-queue" aria-label="Close exercise queue" autofocus>×</button></header>
   <p class="muted queue-help">Pick any unfinished lift. Your entry stays saved.</p>
   <ol>${session.exercises.map((exercise,idx)=>{
    const done=exercise.logs.filter(set=>set.completed).length,total=exercise.logs.length,selected=current.exercise.id===exercise.id;
    return `<li><button type="button" class="queue-choice" data-pick-exercise="${safeNote(exercise.id)}" ${selected?'aria-current="true"':''} ${done===total?'disabled':''}>
      <span class="queue-number" aria-hidden="true">${done===total?'✓':String(idx+1).padStart(2,'0')}</span>
      <span class="queue-lift"><strong>${safeNote(exercise.name)}</strong><small>${done===total?'Done':selected?'Current lift · '+done+'/'+total+' sets':done+'/'+total+' sets'}</small></span>
      ${done===total?'':'<span class="queue-arrow" aria-hidden="true">›</span>'}
    </button></li>`;
   }).join('')}</ol>
  </div>
 </dialog>`;
}

function latestEffortSet(session){
 const candidates=session.exercises
  .filter(e=>e.unit!=='seconds'&&e.logs.length&&e.logs.every(s=>s.completed))
  .map(exercise=>({exercise,index:exercise.logs.length-1}))
  .sort((a,b)=>Date.parse(b.exercise.logs[b.index].completedAt)-Date.parse(a.exercise.logs[a.index].completedAt));
 const last=session.exercises.flatMap(e=>e.logs).filter(s=>s.completed)
  .sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt))[0];
 return candidates.find(({exercise,index})=>exercise.logs[index]===last)??null;
}

function renderFocusSet(session){
 const current=focusSet(session),effort=latestEffortSet(session);
 const effortMarkup=effort?`<details class="focus-effort"><summary>${effort.exercise.logs[effort.index].rir==null?'Log effort (optional)':'Effort: '+effort.exercise.logs[effort.index].rir+' reps left'}</summary>
  <p class="muted">How many more good reps could you have done on your last set of ${safeNote(effort.exercise.name)}?</p>
  <div class="effort-buttons">${[0,1,2,3,4,5].map(n=>`<button class="secondary-button" data-rir="${n}" aria-label="${n} reps left" aria-pressed="${effort.exercise.logs[effort.index].rir===n}">${n}</button>`).join('')}</div>
  ${effort.exercise.logs[effort.index].rir==null?'':'<button class="secondary-button" data-rir="clear">Clear effort</button>'}</details>`:'';
 if(!current)return `<section class="focus-card stack all-logged"><p class="eyebrow accent">Session complete</p><h2 id="focus-heading" tabindex="-1">All sets logged</h2>${effortMarkup}</section>`;
 const {exercise,index}=current,draft=getDraft(session,exercise,index);
 const bodyweight=exercise.weightMode==='bodyweight',unit=exercise.unit==='seconds'?'Seconds':'Reps';
 const comparison=getPerformance(exercise,history,session.workoutId)[0];
 const previous=comparison?.sets.find(s=>s.index===index);
 const again=exercise.logs.slice(0,index).findLast(s=>s.completed&&Number.isFinite(s.weight));
 const advice=getRecommendation(exercise,history,session.workoutId);
 const field=(name,label,value,options)=>`<label>${label}<input type="number" data-actual="${name}" data-field="${name}" data-exercise="${safeNote(exercise.id)}" data-index="${index}" value="${safeNote(value)}" placeholder="—" ${options}></label>`;
 const check=recovery.find(x=>x.date===dayKey());
 const cautious=check&&(check.sleep<6||check.energy<=2||check.quality<=2||check.stress>=4);
 const hint=cautious?'Your recovery check-in suggests taking it easier today.':advice.plan?.[index]!=null
  ?`${advice.plan[index]} ${unit.toLowerCase()} for this set · ${advice.plan.join(' / ')} overall`
  :advice.message;
 const prescription=exercise.minReps===exercise.maxReps?String(exercise.minReps):`${exercise.minReps}–${exercise.maxReps}`;
 return `<section class="section focus-card training-stage" aria-label="Current set">
  <div class="stage-label"><span class="eyebrow stage-live">Current set</span><span class="eyebrow stage-next">Up next</span><span class="stage-set">${index+1}<span> / ${exercise.logs.length}</span></span></div>
  <h2 id="focus-heading" tabindex="-1">${safeNote(exercise.name)}</h2>
  <p class="stage-prescription">${prescription} ${unit.toLowerCase()}<span aria-hidden="true"> / </span><span>${bodyweight?'Bodyweight':'Target range'}</span></p>
  <div id="focus-rest" data-next="Set ${index+1} of ${exercise.logs.length}"></div>
  <div class="focus-entry stack">
    <div class="stage-entry-label"><span>Log this set</span>${previous?`<span>Last: <strong>${bodyweight?'':previous.weight+' lb × '}${previous.reps} ${unit.toLowerCase()}</strong></span>`:''}</div>
    <div class="focus-fields">${bodyweight?'':field('weight',exercise.weightMode==='per-dumbbell'?'Weight (lb each)':exercise.weightMode==='per-side'?'Weight (lb per side)':'Weight (lb)',draft.weight,'inputmode="decimal" min="0" max="52.5" step="any"')}${field('reps',unit,draft.reps,'inputmode="numeric" min="1" step="1" required')}</div>
    <div class="set-shortcuts">
    ${!bodyweight&&again?`<button class="secondary-button" data-action="same-set-weight">Use ${again.weight} lb again</button>`:''}
    ${previous&&(bodyweight||Number.isFinite(previous.weight))?'<button class="secondary-button" data-action="match-last-set">Match last time</button>':''}
    </div>
    <p class="focus-error" role="alert" hidden></p>
  </div>
  <details class="stage-notes"><summary>Last time &amp; coaching</summary>
    <p class="focus-last muted">${previous?`Last time <strong>${bodyweight?'':previous.weight+' lb × '}${previous.reps} ${unit.toLowerCase()}</strong><small>${safeNote(session.name)} · ${formatDate(comparison.date)}</small>`:comparison?'No comparable result for this set.':'First session with this setup.'}</p>
    <p class="focus-target">${safeNote(hint)}</p>
  </details>
  ${effortMarkup}
 </section>`;
}

function renderActiveWorkout(session) {
  const progress=getWorkoutProgress(session),current=focusSet(session);
  const undo='<button class="secondary-button workout-undo" data-action="undo-set" '+(session.undoSet?'':'disabled')+'>Undo<span class="sr-only"> last set</span></button>';
  app.innerHTML=`
    <div class="workout-brand">${header('<button class="quiet-button workout-exit" data-page="home">Back to Home</button>')}</div>
    <section class="workout-status" aria-labelledby="workout-title">
      <div class="row between">
        <div><p class="eyebrow accent">Live session</p><h1 id="workout-title">${safeNote(displayWorkout(session))}</h1></div>
        <span class="workout-clock" id="workout-duration" aria-label="Elapsed workout time">${formatDuration(session.startedAt)}</span>
      </div>
      <div class="row workout-total"><span>${progress.completed}/${progress.total} sets</span>${setMeter(progress)}</div>
    </section>
    ${showAllSets?'':renderFocusSet(session)}
    ${showAllSets&&session.undoSet?`<div class="set-undo row between"><span>Set saved</span>${undo}</div>`:''}
    <div class="workout-tools">
      <button class="quiet-button focus-toggle" data-action="toggle-workout-view">${showAllSets?'Back to current set':'All sets & edits'}</button>
    </div>
    ${showAllSets?`<section class="section stack">${session.exercises.map(exercise=>renderExercise(exercise,session)).join('')}</section>`:''}
    <details class="session-options">
      <summary>Workout options</summary>
      <div class="stack">
        <button class="secondary-button" data-custom="workout-note">Edit workout note</button>
        ${session.notes?`<p class="workout-note">${safeNote(session.notes)}</p>`:''}
        ${(showAllSets||current)&&progress.completed?`<button class="secondary-button" data-action="finish">Finish workout</button>`:''}
        <button class="secondary-button" data-page="home">Save &amp; return home</button>
        <button class="workout-discard" data-action="discard">Discard workout</button>
      </div>
    </details>
    ${showAllSets?'':`<div class="workout-dock" role="group" aria-label="Set actions">
      ${exercisePicker(session,current)}
      ${undo}
      ${current?`<button class="primary-button workout-dock-log" data-focus-log>Log set &amp; rest</button>
        <button class="primary-button workout-dock-rest" data-action="workout-skip-rest">Skip rest</button>`:
        '<button class="primary-button" data-action="finish">Finish workout</button>'}
    </div>`}
    ${navigation('workout')}
  `;
}

function historyCard(session) {
  const stats=sessionStats(session);
  return `<button class="studio-history-row" data-history="${safeNote(session.id)}">
    <span><strong>${safeNote(displayWorkout(session))}</strong><small>${formatDate(session.completedAt)}</small></span>
    <span class="history-row-meta"><span>${stats.sets} sets · ${formatDuration(session.startedAt,session.completedAt)}</span><span class="history-row-arrow" aria-hidden="true">›</span></span>
  </button>`;
}

function renderWorkoutRecap(session){
 if(!session){renderDashboard();return;}
 const stats=sessionStats(session),progress=getWorkoutProgress(session),missing=progress.total-progress.completed;
 app.innerHTML=`
  ${header()}
  <section class="today-hero workout-recap" aria-labelledby="recap-title">
   <div class="recap-badge" aria-hidden="true">
     <svg viewBox="0 0 64 64" fill="none" focusable="false">
       <circle class="recap-outline" cx="32" cy="32" r="28" pathLength="1"/>
       <path class="recap-check" d="M20 32l8 8 16-17" pathLength="1"/>
     </svg>
   </div>
   <p class="eyebrow accent">Saved on this device</p>
   <h1 id="recap-title" tabindex="-1">Workout saved</h1>
   <p class="muted">${safeNote(displayWorkout(session))} · ${formatDuration(session.startedAt,session.completedAt)}</p>
   <div class="recap-numbers"><div><strong>${progress.completed}/${progress.total}</strong><span>Sets logged</span></div><div><strong>${stats.volume.toLocaleString('en-CA')} lb</strong><span>Logged volume</span></div></div>
   <p class="${missing?'recap-unfinished':'muted'}">${missing?`${missing} unfinished ${missing===1?'set wasn’t':'sets weren’t'} counted as work.`:'All planned sets were logged.'}</p>
   <button class="primary-button" data-page="home">Back to Today</button>
   <button class="quiet-button" data-history="${safeNote(session.id)}">Review sets <span aria-hidden="true">↗</span></button>
  </section>
  <section class="section recap-lifts" aria-label="Exercises logged">
   <h2>Exercise recap</h2>
   <ul>${session.exercises.map((e,i)=>{
    const done=e.logs.filter(s=>s.completed).length;
    return `<li style="--motion-index:${Math.min(i,5)}"><span>${safeNote(e.name)}</span><span class="${done===e.logs.length?'accent':'muted'}">${done}/${e.logs.length} sets</span></li>`;
   }).join('')}</ul>
  </section>
  ${navigation('workout')}`;
}
function historySetRow(session,exercise,set,index){
 const bodyweight=exercise.weightMode==='bodyweight',unit=exercise.unit==='seconds'?'Seconds':'Reps';
 const label='Set '+(index+1);
 if(!set.completed)return `<div class="history-set-unlogged"><span>${label}</span><span>Not logged</span></div>`;
 const result=(bodyweight?'Bodyweight':(set.weight??'—')+' lb')+' × '+(set.reps??'—')+' '+unit.toLowerCase();
 return `<details class="history-set" data-history-index="${index}" data-history-exercise="${safeNote(exercise.id)}">
  <summary aria-label="Correct ${safeNote(exercise.name)} set ${index+1}"><span>${label}</span><strong>${safeNote(result)}</strong><span class="history-edit-label">Edit</span></summary>
  <form class="history-set-form" data-correction-form data-history-id="${safeNote(session.id)}" data-exercise="${safeNote(exercise.id)}" data-index="${index}" data-revision="${safeNote(session.revision??0)}">
   <div class="focus-fields">
    ${bodyweight?'':`<label>Weight (lb)<input name="weight" type="number" inputmode="decimal" required min="0" max="52.5" step="any" value="${safeNote(set.weight)}"></label>`}
    <label>${unit}<input name="reps" type="number" inputmode="numeric" required min="1" step="1" value="${safeNote(set.reps)}"></label>
   </div>
   ${set.rir!=null?'<p class="muted">Changing the result clears the old effort rating for this set.</p>':''}
   <p class="focus-error" role="alert" hidden></p>
   <div class="row"><button type="submit" class="primary-button">Save correction</button><button type="button" class="secondary-button" data-action="cancel-correction">Cancel</button></div>
  </form>
 </details>`;
}

function renderHistoryDetail(session,{scroll=true,notice=''}={}) {
  const stats = sessionStats(session);
  const progress = getWorkoutProgress(session);

  app.innerHTML = `
    ${header()}

    <button class="secondary-button"
      data-page="${historyFromRecap?'recap':'progress'}"
      style="margin-bottom:20px">
      ${historyFromRecap?'← Workout recap':'← Workout history'}
    </button>

    <p class="eyebrow accent">
      Completed workout
    </p>

    <h1 style="margin-top:8px">
      ${safeNote(displayWorkout(session))}
    </h1>

    <p class="muted" style="margin-top:8px">
      ${formatDate(session.completedAt)}
    </p>

    <section class="section">
      <div class="stats-grid">
        ${statCard(
          'Duration',
          formatDuration(
            session.startedAt,
            session.completedAt
          )
        )}

        ${statCard(
          'Sets completed',
          progress.completed + '/' + progress.total
        )}

        ${statCard(
          'Total volume',
          stats.volume.toLocaleString() + ' lb'
        )}

        ${statCard(
          'Completion',
          progress.percentage + '%'
        )}
      </div>
    </section>

    <p id="correction-status" class="accent" role="status">${safeNote(notice)}</p>
    <section class="section stack">
      ${session.notes ? `<div class="card" style="white-space:pre-wrap;overflow-wrap:anywhere">${safeNote(session.notes)}</div>` : ""}
      <h2 class="section-title">
        Exercise breakdown
      </h2>

      ${session.exercises.map(exercise => {
        const completed = exercise.logs.filter(
          set => set.completed
        ).length;

        return `
          <div class="card stack">
            <div class="row between">
              <p class="eyebrow accent">
                ${exercise.muscle}
              </p>

              <span class="muted"
                style="font-size:12px">
                ${completed}/${exercise.logs.length}
              </span>
            </div>

            <h2 style="font-size:19px">
              ${safeNote(exercise.name)}
            </h2>

            <p class="muted"
              style="font-size:12px">
              ${weightLabel(exercise)}
            </p>
            ${exercise.notes ? `<p style="white-space:pre-wrap;overflow-wrap:anywhere">${safeNote(exercise.notes)}</p>` : ""}

            <div class="history-set-list">${exercise.logs.map((set,index)=>historySetRow(session,exercise,set,index)).join('')}</div>
          </div>
        `;
      }).join('')}
    </section>

    <section class="section">
      <button
        data-delete-history="${session.id}"
        style="
          width:100%;
          padding:16px;
          background:transparent;
          color:var(--danger);
          border:1px solid var(--danger);
          border-radius:12px;
          font-weight:600;
        ">
        Delete workout
      </button>

      <p class="muted" style="
        text-align:center;
        font-size:12px;
        margin-top:10px;
      ">
        Deleting a workout permanently removes
        its recorded sets.
      </p>
    </section>

    ${navigation('progress')}
  `;

  currentPage = 'progress';
  if(scroll)window.scrollTo(0, 0);
}

function renderLiftTrend(exercise){
  const series=exercise.points.slice(-10);
  const valid=series.map((point,index)=>({point,index})).filter(({point})=>!exercise.weighted||point.weight!==null).slice(-5);
  const unit=exercise.unit==='seconds'?'sec':'reps';
  const weightUnit=exercise.weightMode==='per-dumbbell'?'lb each':exercise.weightMode==='per-side'?'lb per side':'lb';
  const amount=n=>Number(n).toLocaleString('en-CA',{maximumFractionDigits:12});
  const summary=point=>point.weight===null?`${amount(point.reps)} ${unit}`:`${amount(point.weight)} ${weightUnit} × ${amount(point.reps)} ${unit}`;
  const detail=point=>`<p class="trend-session-date">${safeNote(formatDate(point.date))}</p><ol class="trend-set-list">${point.loggedSets.map(set=>`<li><span>Set ${set.number}</span><strong>${exercise.weighted?(set.weight===null?'Weight not saved · ':amount(set.weight)+' '+weightUnit+' × '):''}${amount(set.reps)} ${unit}</strong></li>`).join('')}</ol>`;
  const values=valid.map(({point})=>exercise.weighted?point.weight:point.reps);
  const min=Math.min(...values),max=Math.max(...values);
  const coords=values.map((value,index)=>[(index+.5)*320/values.length,max===min?52:83-(value-min)/(max-min)*65]);
  const latest=series.length-1;
  const plot=coords.length?`<div class="trend-plot" style="--trend-count:${coords.length}">
    <svg viewBox="0 0 320 104" preserveAspectRatio="none" aria-hidden="true"><path class="trend-grid" d="M0 18h320M0 52h320M0 83h320"/><polyline points="${coords.map(c=>c.join(',')).join(' ')}"/></svg>
    ${valid.map(({point,index},i)=>`<button type="button" data-trend-point="${index}" aria-pressed="${index===latest}" aria-label="${safeNote(formatDate(point.date))}, session ${index+1}: ${safeNote(summary(point))}" style="--point-y:${coords[i][1]/104*100}%"><span aria-hidden="true"></span></button>`).join('')}
  </div>`:'';
  return `<details class="card lift-trend"><summary>${safeNote(exercise.name)} · ${exercise.points.length} ${exercise.points.length===1?'session':'sessions'}</summary>
  <div class="trend-body">
    <p class="muted">${exercise.weighted&&exercise.bestWeight!==null?'Best weight: '+amount(exercise.bestWeight)+' '+weightUnit+' · ':''}Best ${unit}: ${amount(exercise.bestReps)}</p>
    ${plot}
    ${plot?`<p class="trend-caption muted">${exercise.weighted?'Heaviest set':'Best '+unit} per session · Tap a point for sets</p>`:''}
    <label class="trend-selector">Session<select data-trend-select>${series.map((point,index)=>`<option value="${index}" ${index===latest?'selected':''}>${safeNote(formatDate(point.date))} · ${safeNote(summary(point))}${series.some((other,i)=>i!==index&&formatDate(other.date)===formatDate(point.date))?' (#'+(index+1)+')':''}</option>`).reverse().join('')}</select></label>
    <div class="trend-readout" data-trend-active aria-live="polite">${detail(series[latest])}</div>
    ${series.map((point,index)=>`<template data-trend-record="${index}">${detail(point)}</template>`).join('')}
  </div></details>`;
}
function renderProgress() {
  const stats = getStats(history);
  const data = analyzePerformance(history);
  const escape = safeNote;
  const number = value => Number(value).toLocaleString('en-CA', {maximumFractionDigits:1});
  const current = data.weeks.current;
  const previous = data.weeks.previous;
  const comparison = previous.volume > 0
    ? ((current.volume / previous.volume - 1)*100).toFixed(1) + '% vs same period last week'
    : 'No comparable prior volume yet';
  const exerciseCards = data.exercises.map(renderLiftTrend).join('');
  app.innerHTML = `
    ${header()}
    <div class="progress-heading"><p class="eyebrow accent">Training log</p><h1>Your progress</h1></div>
    ${renderProgressSpotlight(history,progressSelection)}
    <details class="progress-details">
      <summary>Training stats &amp; trends</summary>
    <section class="section stack">
      <div class="stats-grid">
        ${statCard('Total workouts', history.length)}
        ${statCard('Total sets', stats.sets)}
        ${statCard('Weekly sets', current.sets)}
        ${statCard('Weekly volume (lb)', number(current.volume))}
      </div>
      <p class="muted">${comparison}</p>
      <p class="muted" style="font-size:12px">Volume counts external load × reps, including both dumbbells or sides where applicable. Bodyweight and timed sets are excluded from volume.</p>
    </section>
    <section class="section stack">
      <h2 class="section-title">Muscle volume · this week</h2>
      <div class="card stack">
        ${data.muscles.length ? data.muscles.map(([name,count])=>'<div><p>'+escape(name)+' · '+count+' sets</p><div style="height:8px;background:var(--border);border-radius:8px;margin-top:6px"><div style="height:8px;background:#c6fa79;border-radius:8px;width:'+100*count/Math.max(...data.muscles.map(m=>m[1]))+'%"></div></div></div>').join('') : '<p class="muted">No completed sets this week.</p>'}
        <p class="muted" style="font-size:12px">Sets grouped by the recorded primary muscle label.</p>
      </div>
    </section>
    <section class="section stack">
      <h2 class="section-title">Exercise performance</h2>
      ${exerciseCards || '<div class="card muted">Complete a workout to establish your baseline.</div>'}
    </section>
    </details>
    <section class="section">
      <h2 class="section-title">Workout history</h2>
      <div class="history-list">${history.length ? history.map(historyCard).join('') : '<p class="muted studio-empty">No completed workouts yet.</p>'}</div>
    </section>
    <details class="progress-details">
      <summary>Recovery, coach &amp; cardio</summary>
      <section class="section">${recoveryTrends()}</section>
      ${coachCard(true)}
      ${cardioSummary()}
    </details>
    ${navigation('progress')}
  `;
}

function renderProfile() {
  app.innerHTML = `
    ${header()}
    <div class="studio-page-heading"><p class="eyebrow accent">Settings</p><h1>Your profile</h1></div>
    <section class="section card stack profile-data">
      <h2>Backups</h2>
      <p class="muted">Your training log is stored on this device. Export a copy before switching devices.</p>
      <dl><div><dt>Stored workouts</dt><dd>${history.length}</dd></div><div><dt>Last export</dt><dd>${lastBackup?new Date(lastBackup).toLocaleString('en-CA'):'Never'}</dd></div></dl>
      <button class="primary-button" data-action="export-backup">Export backup</button>
      <button class="quiet-button" data-action="restore-backup">Restore backup</button>
      <input id="backup-file" type="file" accept=".json,application/json" hidden>
      <p id="backup-status" class="muted" role="status" tabindex="-1"></p>
      <p class="muted profile-privacy">Keep exports somewhere safe. Backups are not encrypted and include any progress photos you’ve saved.</p>
    </section>
    <details class="progress-details"><summary>Training plan &amp; equipment</summary>
      <div class="profile-equipment stack"><p>Push · Pull · Legs · Upper · Lower</p><p class="muted">5 workouts per week, or switch to 3 full-body sessions in Training plan</p><p class="muted">Adjustable dumbbells (52.5 lb each), adjustable bench, treadmill and bike.</p></div>
    </details>
    ${navigation('profile')}
  `;
}

function render(page = currentPage, scroll = true) {
  const openPhysique = page==='physique'&&currentPage==='physique'
    ? [...app.querySelectorAll('details.progress-details[open][id]')].map(node=>node.id):[];
  const entering=app.dataset.screen!==page;
  currentPage = page;
  app.dataset.screen = page;
  app.classList.toggle('studio-enter',entering);
  app.classList.toggle('quick-workout',page==='workout'&&!!getCurrentWorkout()&&!showAllSets);
  app.classList.remove('is-resting');

  switch (page) {
    case 'physique':
      renderPhysique();break;
    case 'cardio':
      renderCardio();break;
    case 'workout':
      renderWorkout();
      break;
    case 'recap':
      renderWorkoutRecap(history.find(s=>s.id===recapSessionId));
      break;
    case 'progress':
      renderProgress();
      break;
    case 'profile':
      renderProfile();
      break;
    default:
      renderDashboard();
  }

  for(const id of openPhysique) document.getElementById(id)?.setAttribute('open','');
  mountRestTimer(app.querySelector('#focus-rest'),getCurrentWorkout()?.rest,handleRestAction,page==='workout');
  if (scroll) window.scrollTo(0, 0);
}

async function refreshAfterConflict(error){
 if(error?.code!=='stale-workout')return;
 const before=getCurrentWorkout();
 await loadWorkout();
 const after=getCurrentWorkout();
 if(before&&before.id!==after?.id)clearDrafts(before);
 history=await getCompletedSessions();
}
async function handleRestAction(action){
 if(busy)return;
 busy=true;
 try{
  const open=app.querySelector('.rest-settings')?.open;
  await changeWorkoutRest(action);render('workout',false);
  if(open){
   const settings=app.querySelector('.rest-settings');
   if(settings){settings.open=true;(settings.querySelector(`[data-rest="${action}"]:not(:disabled)`)??settings.querySelector('summary'))?.focus({preventScroll:true});}
  }
 }
 catch(error){await refreshAfterConflict(error);render('workout',false);showError(error);}
 finally{busy=false;}
}

function showError(error) {
  console.error(error);

  alert(
    error.message ||
    'Something went wrong. Please try again.'
  );
}

app.addEventListener('input',event=>{
 const input=event.target;
 if(!input.matches('[data-field]'))return;
 const session=getCurrentWorkout();
 const exercise=session?.exercises.find(e=>e.id===input.dataset.exercise);
 rememberDraft(session,exercise,Number(input.dataset.index),input.dataset.field,input.value);
 const error=input.closest('.focus-entry')?.querySelector('.focus-error');
 if(error)error.hidden=true;
});
app.addEventListener('change',event=>{
 const input=event.target;
 if(input.id==='physique-date'){physiqueDate=input.value||dayKey();render('physique',false);}
 if(input.matches('[data-progress-exercise]')){
  progressSelection=input.value;render('progress',false);
  app.querySelector('[data-progress-exercise]')?.focus({preventScroll:true});
 }
});

app.addEventListener('submit',async event=>{
 const form=event.target;
 if(!form.matches('[data-correction-form]'))return;
 event.preventDefault();
 if(busy||!form.reportValidity())return;
 const {historyId,exercise,index,revision}=form.dataset;
 const submit=form.querySelector('[type="submit"]');
 busy=true;submit.disabled=true;
 try{
  await correctCompletedSet(historyId,{exerciseId:exercise,index:Number(index),revision:Number(revision),
    reps:form.elements.reps.valueAsNumber,weight:form.elements.weight?.valueAsNumber});
  history=await getCompletedSessions();
  const latest=history.find(s=>s.id===historyId);
  if(!latest){render('progress');return;}
  renderHistoryDetail(latest,{scroll:false,notice:'Set corrected. Progress now uses the updated result.'});
  const row=[...app.querySelectorAll('details[data-history-index]')].find(el=>el.dataset.historyIndex===index&&el.dataset.historyExercise===exercise);
  row?.querySelector('summary')?.focus({preventScroll:true});
 }catch(error){
  if(error?.code==='stale-history'){
   history=await getCompletedSessions();
   const latest=history.find(s=>s.id===historyId);
   if(latest)renderHistoryDetail(latest,{scroll:false,notice:error.message});else{render('progress');showError(error);}
  }else{
   const hint=form.querySelector('[role="alert"]');hint.textContent=error.message;hint.hidden=false;
  }
 }finally{busy=false;submit.disabled=false;}
});

function selectTrend(card,index){
  const record=card?.querySelector(`[data-trend-record="${index}"]`);
  if(!record)return;
  const picker=card.querySelector('[data-trend-select]');
  if(picker)picker.value=index;
  for(const node of card.querySelectorAll('[data-trend-point]'))
    node.setAttribute('aria-pressed',String(node.dataset.trendPoint===String(index)));
  const active=card.querySelector('[data-trend-active]');
  if(active)active.innerHTML=record.innerHTML;
}
app.addEventListener('change',event=>{
  if(event.target.matches('[data-trend-select]'))selectTrend(event.target.closest('.lift-trend'),Number(event.target.value));
});

app.addEventListener('click', async event => {
  const button = event.target.closest('button');

  if (!button) return;
  if(button.matches('[data-correction-form] [type="submit"]'))return;
  if(button.dataset.action==='copy-weekly-review'){
    const value=weeklySummary({history,cardio,recovery,physique,previous:app.querySelector('#review-period').value==='previous',planByWeek:id=>weekPlan(id)});
    const field=app.querySelector('#review-copy-fallback');
    const status=app.querySelector('#review-copy-status');
    field.value=value;
    try{
      if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      field.hidden=true;status.textContent='Copied — paste into ChatGPT.';
    }catch{
      field.hidden=false;field.focus();field.select();status.textContent='Select and copy the summary below.';
    }
    return;
  }
  if(button.hasAttribute('data-trend-point')){
    selectTrend(button.closest('.lift-trend'),Number(button.dataset.trendPoint));
    return;
  }
  if (busy) return;

  busy = true;
  button.disabled = true;

  try {
    if(button.dataset.action==='toggle-workout-view'){
      showAllSets=!showAllSets;render('workout');return;
    }
    if(button.dataset.action==='cancel-correction'){
      const detail=button.closest('.history-set');
      detail.querySelector('form').reset();
      detail.querySelector('[role="alert"]').hidden=true;
      detail.open=false;detail.querySelector('summary')?.focus();return;
    }
    if(button.dataset.action==='close-queue'){
      app.querySelector('#lift-queue')?.close();
      return;
    }
    if(button.dataset.action==='open-queue'){
      const queue=app.querySelector('#lift-queue');
      if(queue&&!queue.open)queue.showModal();
      return;
    }
    if(button.dataset.pickExercise){
      const session=getCurrentWorkout();
      if(!session?.exercises.some(e=>e.id===button.dataset.pickExercise&&e.logs.some(set=>!set.completed)))return;
      app.querySelector('#lift-queue')?.close();
      setFocusPick(session,button.dataset.pickExercise);
      render('workout');app.querySelector('#focus-heading')?.focus({preventScroll:true});return;
    }
    if(button.dataset.action==='undo-set'){
      const session=getCurrentWorkout(),exerciseId=session?.undoSet?.exerciseId;
      await undoLastSet();
      if(exerciseId)setFocusPick(session,exerciseId);
      render('workout',false);
      app.querySelector('#focus-heading')?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.action==='match-last-set'||button.dataset.action==='same-set-weight'){
      const session=getCurrentWorkout(),current=focusSet(session);
      if(!current)return;
      const {exercise,index}=current;
      const entry=button.closest('.focus-entry'),weight=entry.querySelector('[data-field="weight"]'),reps=entry.querySelector('[data-field="reps"]');
      const again=button.dataset.action==='same-set-weight';
      const prior=again?exercise.logs.slice(0,index).findLast(s=>s.completed&&Number.isFinite(s.weight)):
        getPerformance(exercise,history,session.workoutId)[0]?.sets.find(s=>s.index===index);
      if(!prior)return;
      if(weight&&Number.isFinite(prior.weight)){weight.value=prior.weight;rememberDraft(session,exercise,index,'weight',weight.value);}
      if(!again){reps.value=prior.reps;rememberDraft(session,exercise,index,'reps',reps.value);}
      entry.querySelector('.focus-error').hidden=true;
      return;
    }
    if(button.dataset.action==='workout-skip-rest'){
      await changeWorkoutRest('skip');render('workout',false);
      app.querySelector('#focus-heading')?.focus({preventScroll:true});return;
    }
    if(button.hasAttribute('data-focus-log')){
      const session=getCurrentWorkout(),current=focusSet(session);
      if(!current||restMs(session.rest)>0)return;
      const {exercise,index}=current,section=app.querySelector('.focus-card');
      const result=actualEntry(section,exercise),error=section.querySelector('.focus-error');
      if(!result.changes){
        error.textContent=result.message;error.hidden=false;result.invalid?.focus();return;
      }
      await updateSet(exercise.id,index,result.changes);
      clearDrafts(session,exercise,index);
      render('workout',false);
      confirmSetSaved();
      const destination=app.querySelector('#focus-heading')??app.querySelector('[data-action="finish"]');
      destination?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.rir!==undefined){
      const last=latestEffortSet(getCurrentWorkout());if(!last)return;
      await updateSet(last.exercise.id,last.index,{rir:button.dataset.rir==='clear'?null:Number(button.dataset.rir)});
      render('workout',false);
      return;
    }
    if(button.dataset.weekPlan){
      const upcoming=button.dataset.planPeriod==='next',id=upcoming?nextWeekId():weekId(),choice=button.dataset.weekPlan;
      if(!validPlan(choice)||choice===weekPlan(id).id)return;
      if(await loadWorkout()){render('workout');return;}
      const key='training-plan:'+id;
      await saveSetting(key,choice);scheduleSettings.set(key,choice);
      render('workout',false);
      if(upcoming)app.querySelector('#next-week-plan').open=true;
      app.querySelector(`[data-week-plan="${choice}"]${upcoming?'[data-plan-period=next]':':not([data-plan-period])'}`)?.focus({preventScroll:true});
      return;
    }
    if(button.dataset.moveWorkout!==undefined||button.dataset.action==='reset-week'){
      const key=weekKey();
      if(button.dataset.action==='reset-week'){
        if(!confirm('Reset this week to the usual days? Logged workouts won’t change.'))return;
        await saveSetting(key,null);scheduleSettings.delete(key);
      }else{
        const from=Number(button.dataset.moveWorkout);
        const raw=button.closest('.week-move').querySelector('select').value;
        if(raw==='')return;
        const next=shiftWorkout(thisWeek(),from,Number(raw),scheduleShiftContext());
        if(!next)throw Error('That change no longer fits in this week.');
        await saveSetting(key,next);scheduleSettings.set(key,next);
      }
      render('workout',false);return;
    }
    if(button.dataset.action==='save-physique'){
      const date=app.querySelector('#physique-date').value,v={date};
      for(const k of ['weight',...MEASUREMENTS]){const raw=app.querySelector('[data-physique="'+k+'"]').value;v[k]=raw===''?null:Number(raw);}
      let value;try{value=validatePhysique(v);}catch(error){showError(error);return;}
      await saveSetting('physique:'+date,value);physiqueDate=date;await refreshPhysique();render('physique',false);return;
    }
    if(button.dataset.action==='edit-physique'){physiqueDate=button.dataset.date;render('physique',false);app.querySelector('#physique-date')?.focus();return;}
    if(button.dataset.action==='delete-physique'){if(!confirm('Delete these measurements?'))return;await deletePhysique('physique:'+button.dataset.date);await refreshPhysique();render('physique',false);return;}
    if(button.dataset.action==='save-photo'){
      const date=app.querySelector('#photo-date').value,angle=app.querySelector('#photo-angle').value,file=app.querySelector('#photo-file').files[0];
      const existing=photos.some(p=>p.date===date&&p.angle===angle);
      if(existing&&!confirm('Replace this progress photo?'))return;
      if(!existing&&photos.length>=MAX_PHOTOS){showError(Error('Photo limit reached. Delete an old photo first.'));return;}
      let value;try{value=validatePhoto({date,angle,image:await compressPhoto(file)});}catch(error){showError(error);return;}
      await saveSetting('photo:'+date+':'+angle,value);await refreshPhysique();render('physique',false);return;
    }
    if(button.dataset.action==='delete-photo'){if(!confirm('Delete this progress photo?'))return;await deletePhysique('photo:'+button.dataset.date+':'+button.dataset.angle);await refreshPhysique();render('physique',false);return;}

    if(button.dataset.action==='cardio-timer'){
      if(cardioTimer){const minutes=Math.max(0.1,elapsedMinutes(cardioTimer));app.querySelector('[data-cardio="minutes"]').value=minutes;cardioTimer=null;button.textContent='Start timer';app.querySelector('#cardio-clock').textContent='Timer stopped';}
      else {cardioTimer=Date.now();button.textContent='Stop timer';}
      return;
    }
    if(button.dataset.action==='save-cardio'){
      const read=k=>app.querySelector('[data-cardio="'+k+'"]').value,num=k=>read(k)===''?null:Number(read(k));
      let value;try{value=validateCardio({type:read('type'),date:read('date'),minutes:cardioTimer?Math.max(0.1,elapsedMinutes(cardioTimer)):num('minutes'),distance:num('distance'),speed:num('speed'),incline:num('incline'),resistance:num('resistance'),intensity:read('intensity')});}catch(error){showError(error);return;}
      await saveSetting('cardio:'+(cardioEdit||crypto.randomUUID()),value);cardioEdit=null;cardioTimer=null;await refreshHealthRecords();render('cardio',false);return;
    }
    if(button.dataset.action==='edit-cardio'){if(cardioTimer&&!confirm('Discard running timer?'))return;cardioTimer=null;cardioEdit=button.dataset.id;render('cardio');return;}
    if(button.dataset.action==='cancel-cardio'){cardioEdit=null;cardioTimer=null;render('cardio');return;}
    if(button.dataset.action==='delete-cardio'){if(!confirm('Delete this cardio session?'))return;await deleteCardio(button.dataset.id);if(cardioEdit===button.dataset.id){cardioEdit=null;cardioTimer=null;}await refreshHealthRecords();render('cardio',false);return;}

    if(['clear-recovery','delete-recovery','clear-all-recovery'].includes(button.dataset.action)){
      const action=button.dataset.action,all=action==='clear-all-recovery',date=action==='clear-recovery'?dayKey():button.dataset.date;
      if((all||recovery.some(x=>x.date===date))&&!confirm(all?'Delete all recovery check-ins? Workout history will not change.':'Delete this recovery check-in?'))return;
      await deleteRecovery(all?null:date);await refreshHealthRecords();
      render(action==='clear-recovery'?'home':'progress',false);
      if(action==='clear-recovery')document.querySelector('#recovery-card').open=true;
      else {const details=document.querySelector('#recovery-history');if(details)details.open=true;}
      return;
    }
    if(button.dataset.action==='save-recovery'){
      const card=button.closest('details'),read=k=>card.querySelector('[data-recovery="'+k+'"]').value;
      if(read('sleep')==='')throw new Error('Enter sleep hours.');
      const value=validateRecovery({sleep:Number(read('sleep')),quality:Number(read('quality')),energy:Number(read('energy')),stress:Number(read('stress')),soreness:[...card.querySelectorAll('[data-sore]:checked')].map(x=>x.dataset.sore)});
      await saveSetting('recovery:'+dayKey(),value);await refreshHealthRecords();render('home',false);return;
    }

if (button.dataset.custom) {
  const action=button.dataset.custom,id=button.dataset.exercise;
  const session=getCurrentWorkout(),e=session.exercises.find(x=>x.id===id);
  let value;
  if(action==='workout-note'||action==='exercise-note'){
    value=prompt('Edit note',action==='workout-note'?session.notes||'':e.notes||'');
    if(value===null)return;
  } else if(action==='targets'){
    const min=prompt('Minimum '+e.unit,e.minReps);if(min===null)return;
    const max=prompt('Maximum '+e.unit,e.maxReps);if(max===null)return;
    value={min,max};
  } else if(action==='substitute'){
    value=button.closest('details').querySelector('select').value;
    if(!value)return;
    if(!confirm('Replace this exercise? Unfinished entries will be discarded.'))return;
  } else if(action==='remove-set'){
    if(!confirm('Remove the last unfinished set?'))return;
  }
  await customizeWorkout(id,action,value);
  if(e&&['remove-set','substitute'].includes(action))clearDrafts(session,e);
  render('workout',false);
  return;
}
if (button.dataset.action === 'export-backup') {
  const result = await downloadBackup();

  lastBackup = await getSetting(
    'lastBackup',
    null
  );

  render('profile', false);

  const status = app.querySelector('#backup-status');
  status.textContent = 'Backup created. Check Downloads or Files for ' + result.filename + '.';
  status.focus();

  return;
}

if (button.dataset.action === 'restore-backup') {
  if (getCurrentWorkout()) {
    alert(
      'Finish or discard your active workout before restoring a backup.'
    );

    return;
  }

  const input = document.querySelector(
    '#backup-file'
  );

  input.onchange = async () => {
    const file = input.files?.[0];

    if (!file || busy) return;

    busy = true;

    try {
      const data = await readBackupFile(file);

      const completed = data.sessions.filter(
        session => session.status === 'completed'
      ).length;

      const approved = confirm(
        'Restore STRYVEX backup?\n\n' +
        'Completed workouts in backup: ' +
        completed + '\n\n' +
        'Existing workouts will be preserved. ' +
        'Duplicate records and unfinished workouts ' +
        'will be skipped.'
      );

      if (!approved) return;

      const result = await restoreBackup(data);
      await refreshHealthRecords();
      await loadSchedules();

      history = await getCompletedSessions();

      await loadWorkout();

      render('profile', false);

      alert(
        'RESTORE COMPLETE\n\n' +
        'Workouts imported: ' +
        result.imported + '\n' +
        'Duplicates skipped: ' +
        result.skipped + '\n' +
        'Unfinished workouts skipped: ' +
        result.activeSkipped + '\n' +
        'Settings imported: ' +
        result.settingsImported + '\n\n' +
        'Your existing workouts are safe.'
      );
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
      input.value = '';
    }
  };

  input.value = '';
  input.click();

  return;
}


    if (button.dataset.history) {
  const session = history.find(
    item => item.id === button.dataset.history
  );

  if (!session) {
    throw new Error('Workout not found.');
  }

  historyFromRecap=currentPage==='recap';
  renderHistoryDetail(session);
  return;
}

if (button.dataset.deleteHistory) {
  const session = history.find(
    item => item.id === button.dataset.deleteHistory
  );

  if (!session || session.status !== 'completed') {
    throw new Error('Completed workout not found.');
  }

  if (!confirm(
    'Permanently delete this ' +
    session.name +
    ' workout? This cannot be undone.'
  )) {
    return;
  }

  await deleteSession(session.id);

  history = await getCompletedSessions();

  render('progress');

  return;
}

if (button.dataset.page) {
  if(currentPage==='cardio'&&button.dataset.page!=='cardio'){if(cardioTimer&&!confirm('Leave cardio and discard running timer?'))return;cardioTimer=null;cardioEdit=null;}
  render(button.dataset.page);
  return;
}

    if (button.dataset.start) {
      showAllSets=false;
      await startWorkout(button.dataset.start);
      render('workout');
      return;
    }

    if (button.dataset.check) {
      const exerciseId = button.dataset.check;
      const index = Number(button.dataset.index);

      const session = getCurrentWorkout();

      const exercise = session.exercises.find(
        item => item.id === exerciseId
      );

      const set = exercise.logs[index];

      const result=set.completed?{changes:{completed:false}}:actualEntry(button.closest('.set-row'),exercise);
      if(!result.changes){result.invalid?.focus();showError(new Error(result.message));return;}
      await updateSet(exerciseId,index,result.changes);
      clearDrafts(session,exercise,index);

      render('workout', false);
      return;
    }

    if (button.dataset.action === 'finish') {
      const progress = getWorkoutProgress();

      if (progress.completed === 0) {
        alert('Complete at least one set first.');
        return;
      }

      if (
        progress.completed < progress.total &&
        !confirm(
          'Some sets are unfinished. Finish this workout anyway?'
        )
      ) {
        return;
      }

      const completedSession = await finishWorkout();
      clearDrafts(completedSession);
      setFocusPick(completedSession,null);
      history=await getCompletedSessions();
      recapSessionId=completedSession.id;
      render('recap');
      app.querySelector('#recap-title')?.focus({preventScroll:true});
      return;
    }

    if (button.dataset.action === 'discard') {
      if (!confirm(
        'Discard this workout and delete its recorded sets?'
      )) {
        return;
      }

      const discarded=getCurrentWorkout();
      await discardWorkout();
      clearDrafts(discarded);
      setFocusPick(discarded,null);
      render('workout');
    }
  } catch (error) {
    await refreshAfterConflict(error);
    showError(error);
    render(currentPage, false);
  } finally {
    busy = false;
    button.disabled = false;
  }
});

async function initialize() {
  app.innerHTML = `
    ${header()}
    <p class="muted">Loading your training data...</p>
  `;

  try {
    await openDatabase();
    await refreshHealthRecords();
    await loadSchedules();
await loadWorkout();

lastBackup = await getSetting(
  'lastBackup',
  null
);

    history = await getCompletedSessions();

    render('home');
  } catch (error) {
    console.error(error);

    app.innerHTML = `
      ${header()}
      <div class="card stack">
        <h2>Unable to load STRYVEX</h2>
        <p class="muted">
          Local storage could not be opened.
          Try reopening the application.
        </p>
      </div>
    `;
  }
}

initialize();

