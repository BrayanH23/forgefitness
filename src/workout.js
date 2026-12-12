import { program, exercises } from './program.js';

import { startRest,changeRestState } from './restTimer.js';
import { getPerformance } from './progression.js';
import { commitActiveWorkout,getActiveSession,getCompletedSessions } from './db.js';

let activeSession = null;

let operationQueue = Promise.resolve();

function enqueue(operation) {
  const result = operationQueue.then(operation);

  operationQueue = result.catch(() => {});

  return result;
}

export function loadWorkout() {
  return enqueue(async () => {
    activeSession = await getActiveSession();
    return activeSession;
  });
}

export function getCurrentWorkout() {
  return activeSession
    ? structuredClone(activeSession)
    : null;
}

export function startWorkout(workoutId) {
  return enqueue(async () => {
    const existing = await getActiveSession();

    if (existing) {
      activeSession = existing;
      return getCurrentWorkout();
    }

    const template = program.find(
      workout => workout.id === workoutId
    );

    if (!template) {
      throw new Error('Workout not found.');
    }

    const history = await getCompletedSessions();
    const exercises = await Promise.all(
      template.exercises.map(async exercise => {
        const previous =
          getPerformance(exercise,history,workoutId)[0];

        return {
          ...exercise,
          logs: Array.from(
            { length: exercise.sets },
            (_, index) => {
              const lastSet =
                previous?.sets.find(s=>s.index===index);

              return {
                number: index + 1,
                weight:
                  exercise.weightMode ===
                  'bodyweight'
                    ? 0
                    : lastSet?.weight ??
                      exercise.weight ??
                      null,
                reps:null,
                completed: false,
                completedAt: null,
              };
            }
          ),
        };
      })
    );

    const session = {
      id: crypto.randomUUID(),
      workoutId: template.id,
      name: template.name,
      status: 'active',
      startedAt: new Date().toISOString(),
      completedAt: null,
      exercises,
    };

    activeSession = await commitActiveWorkout(session);

    return getCurrentWorkout();
  });
}

function validateSet(exercise, set) {
  if (exercise.weightMode !== 'bodyweight') {
    if (
      set.weight === null ||
      !Number.isFinite(set.weight) ||
      set.weight < 0 ||
      set.weight > 52.5
    ) {
      throw new Error(
        'Enter a valid dumbbell weight between 0 and 52.5 lb.'
      );
    }
  }

  if (
    !Number.isInteger(set.reps) ||
    set.reps <= 0
  ) {
    throw new Error(
      'Enter a valid number of repetitions or seconds.'
    );
  }
}

export function updateSet(
  exerciseId,
  setIndex,
  changes
) {
  return enqueue(async () => {
    if (!activeSession) {
      throw new Error('No active workout.');
    }

    const next = structuredClone(activeSession);

    const exercise = next.exercises.find(
      item => item.id === exerciseId
    );

    if (!exercise) {
      throw new Error('Exercise not found.');
    }

    const set = exercise.logs[setIndex];

    if (!set) {
      throw new Error('Set not found.');
    }

    const wasCompleted = set.completed;
    const before=structuredClone(exercise.logs);

    if ('weight' in changes) {
      set.weight =
        changes.weight === '' ||
        changes.weight === null
          ? null
          : Number(changes.weight);
    }

    if ('reps' in changes) {
      set.reps =
        changes.reps === '' ||
        changes.reps === null
          ? null
          : Number(changes.reps);
    }

    if ('completed' in changes) {
      set.completed = Boolean(
        changes.completed
      );

      set.completedAt = set.completed
        ? new Date().toISOString()
        : null;
    }

    if (!set.completed) delete set.rir;

    if ('rir' in changes) {
      const value = changes.rir;
      if (value === null) delete set.rir;
      else {
        if (!set.completed || exercise.unit === 'seconds' || !Number.isInteger(value) || value < 0 || value > 5) {
          throw new Error('Choose 0 to 5 reps left for a completed set.');
        }
        set.rir = value;
      }
    }

    if ('weight' in changes && set.weight!==null && (!Number.isFinite(set.weight)||set.weight<0||set.weight>52.5)){
      throw Error('Enter a dumbbell weight between 0 and 52.5 lb.');
    }
    if ('reps' in changes && set.reps!==null && (!Number.isInteger(set.reps)||set.reps<1)){
      throw Error('Enter a whole number greater than zero.');
    }
    if (set.completed) {
      validateSet(exercise, set);

      if (
        setIndex === 0 &&
        changes.completed === true &&
        exercise.weightMode !== 'bodyweight'
      ) {
        for (
          const remaining of exercise.logs.slice(1)
        ) {
          if (
            !remaining.completed &&
            remaining.weight === null
          ) {
            remaining.weight = set.weight;
          }
        }
      }
    }

    if(!wasCompleted&&set.completed){
      next.undoSet={exerciseId,before};
      const progress=getWorkoutProgress(next);
      next.rest=progress.completed<progress.total?startRest():null;
    }else if(wasCompleted&&!set.completed){
      delete next.undoSet;next.rest=null;
      // Re-checking is explicit: a corrected set must be entered again.
      set.reps=null;
    }else if(!('rir' in changes)){
      delete next.undoSet;
    }
    activeSession = await commitActiveWorkout(next,activeSession);

    return getCurrentWorkout();
  });
}

export function undoLastSet() {
  return enqueue(async()=>{
    if(!activeSession?.undoSet)return getCurrentWorkout();
    const next=structuredClone(activeSession),{exerciseId,before}=next.undoSet;
    const exercise=next.exercises.find(e=>e.id===exerciseId);
    if(!exercise||exercise.logs.length!==before.length)throw Error('That set can no longer be undone.');
    exercise.logs=before;
    delete next.undoSet;
    next.rest=null;
    activeSession=await commitActiveWorkout(next,activeSession);
    return getCurrentWorkout();
  });
}

export function changeWorkoutRest(action) {
  return enqueue(async()=>{
    if(!activeSession?.rest)return getCurrentWorkout();
    const next={...activeSession,rest:changeRestState(activeSession.rest,action)};
    activeSession=await commitActiveWorkout(next,activeSession);
    return getCurrentWorkout();
  });
}

export function getWorkoutProgress(
  session = activeSession
) {
  if (!session) {
    return {
      completed: 0,
      total: 0,
      percentage: 0,
    };
  }

  const sets = session.exercises.flatMap(
    exercise => exercise.logs
  );

  const completed = sets.filter(
    set => set.completed
  ).length;

  return {
    completed,
    total: sets.length,
    percentage: sets.length
      ? Math.round(
          completed / sets.length * 100
        )
      : 0,
  };
}

export function finishWorkout() {
  return enqueue(async () => {
    if (!activeSession) {
      throw new Error('No active workout.');
    }

    const progress = getWorkoutProgress();

    if (progress.completed === 0) {
      throw new Error(
        'Complete at least one set before finishing.'
      );
    }

    const completedSession = {
      ...structuredClone(activeSession),
      status: 'completed',
      completedAt: new Date().toISOString(),
    };

    delete completedSession.rest;delete completedSession.undoSet;
    // Unlogged sets are not results; this also neutralizes older invalid drafts.
    for(const exercise of completedSession.exercises)for(const set of exercise.logs){
      if(!set.completed){set.weight=exercise.weightMode==='bodyweight'?0:null;set.reps=null;delete set.rir;}
    }
    const saved=await commitActiveWorkout(completedSession,activeSession);
    activeSession=null;
    return saved;
  });
}

export function discardWorkout() {
  return enqueue(async () => {
    if (!activeSession) return;
    await commitActiveWorkout(null,activeSession);
    activeSession=null;
  });
}

 // Session-only customization. All changes use the existing serialized save queue.
export function customizeWorkout(exerciseId, action, value) {
  return enqueue(async () => {
    if (!activeSession) throw new Error('No active workout.');
    const next = structuredClone(activeSession);
    if (action === 'workout-note') {
      next.notes = String(value ?? '').slice(0,2000);
    } else {
      const index = next.exercises.findIndex(e => e.id === exerciseId);
      if (index < 0) throw new Error('Exercise not found.');
      const e = next.exercises[index];
      if (action === 'exercise-note') {
        e.notes = String(value ?? '').slice(0,1000);
      } else if (action === 'add-set') {
        if (e.logs.length >= 12) throw new Error('Maximum 12 sets per exercise.');
        const last = e.logs[e.logs.length-1];
        e.logs.push({number:e.logs.length+1,weight:e.weightMode==='bodyweight'?0:last?.weight??null,reps:null,completed:false,completedAt:null});
        e.sets=e.logs.length;
      } else if (action === 'remove-set') {
        if(e.logs.length<=1) throw new Error('Keep at least one set.');
        let i=e.logs.length-1; while(i>=0 && e.logs[i].completed) i--;
        if(i<0) throw new Error('Completed sets cannot be removed.');
        e.logs.splice(i,1);
        e.logs.forEach((s,j)=>s.number=j+1);
        e.sets=e.logs.length;
      } else if (action === 'targets') {
        const min=Number(value?.min),max=Number(value?.max);
        if(!Number.isInteger(min)||!Number.isInteger(max)||min<1||max<min||max>(e.unit==='seconds'?600:100)) throw new Error('Invalid target range.');
        e.minReps=min;e.maxReps=max;
      } else if (action === 'substitute') {
        if(e.logs.some(s=>s.completed)) throw new Error('Cannot replace an exercise with completed sets.');
        const replacement=Object.values(exercises).find(x=>x.id===value && x.muscle===e.muscle);
        if(!replacement||next.exercises.some(x=>x.id===replacement.id)) throw new Error('Choose an available exercise for the same muscle group.');
        const previous=getPerformance(replacement,await getCompletedSessions(),next.workoutId)[0];
        next.exercises[index]={...replacement,logs:Array.from({length:replacement.sets},(_,j)=>({number:j+1,weight:replacement.weightMode==='bodyweight'?0:previous?.sets.find(s=>s.index===j)?.weight??null,reps:null,completed:false,completedAt:null}))};
      } else {
        throw new Error('Unknown customization.');
      }
    }
    delete next.undoSet;
    activeSession=await commitActiveWorkout(next,activeSession);
    return getCurrentWorkout();
  });
}
