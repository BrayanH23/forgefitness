
import { program } from './program.js';

import {
  saveSession,
  getActiveSession,
  getCompletedSessions,
  deleteSession,
} from './db.js';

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
    return getCurrentWorkout();
  });
}

export function getCurrentWorkout() {
  return activeSession
    ? structuredClone(activeSession)
    : null;
}

export async function getPreviousPerformance(
  exerciseId
) {
  const sessions = await getCompletedSessions();

  for (const session of sessions) {
    const exercise = session.exercises.find(
      item => item.id === exerciseId
    );

    if (!exercise) continue;

    const completedSets = exercise.logs.filter(
      set => set.completed
    );

    if (completedSets.length) {
      return {
        date: session.completedAt,
        sets: completedSets,
      };
    }
  }

  return null;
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

    const exercises = await Promise.all(
      template.exercises.map(async exercise => {
        const previous =
          await getPreviousPerformance(exercise.id);

        return {
          ...exercise,
          previous,
          logs: Array.from(
            { length: exercise.sets },
            (_, index) => {
              const lastSet = previous?.sets.find(
                set => set.number === index + 1
              );

              const reference =
                lastSet ??
                previous?.sets.at(-1);

              return {
                number: index + 1,
                weight:
                  exercise.weightMode === 'bodyweight'
                    ? 0
                    : reference?.weight ??
                      exercise.weight ??
                      null,
                reps:
                  lastSet?.reps ??
                  exercise.minReps,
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
      restEndsAt: null,
      exercises,
    };

    activeSession = await saveSession(session);

    return getCurrentWorkout();
  });
}

function validateWeight(weight) {
  if (
    weight === null ||
    !Number.isFinite(weight) ||
    weight < 0 ||
    weight > 52.5
  ) {
    throw new Error(
      'Enter a valid dumbbell weight between 0 and 52.5 lb.'
    );
  }
}

function validateSet(exercise, set) {
  if (exercise.weightMode !== 'bodyweight') {
    validateWeight(set.weight);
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

export function getRecommendedRest(exercise) {
  if (
    exercise.unit === 'seconds' ||
    exercise.muscle === 'Core'
  ) {
    return 60;
  }

  const compoundExercises = [
    'flat-press',
    'incline-press',
    'shoulder-press',
    'single-arm-row',
    'chest-supported-row',
    'goblet-squat',
    'romanian-deadlift',
    'split-squat',
    'hip-thrust',
  ];

  return compoundExercises.includes(exercise.id)
    ? 120
    : 90;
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

    if ('weight' in changes) {
      const weight =
        changes.weight === '' ||
        changes.weight === null
          ? null
          : Number(changes.weight);

      if (weight !== null) {
        validateWeight(weight);
      }

      set.weight = weight;

      // Fill only subsequent empty sets.
      if (
        weight !== null &&
        exercise.weightMode !== 'bodyweight'
      ) {
        for (
          let i = setIndex + 1;
          i < exercise.logs.length;
          i++
        ) {
          const followingSet = exercise.logs[i];

          if (
            !followingSet.completed &&
            followingSet.weight == null
          ) {
            followingSet.weight = weight;
          }
        }
      }
    }

    if ('reps' in changes) {
      set.reps =
        changes.reps === '' ||
        changes.reps === null
          ? null
          : Number(changes.reps);
    }

    if ('completed' in changes) {
      const wasCompleted = set.completed;

      set.completed = Boolean(
        changes.completed
      );

      set.completedAt = set.completed
        ? new Date().toISOString()
        : null;

      if (set.completed && !wasCompleted) {
        const progress = getWorkoutProgress(next);

        next.restEndsAt =
          progress.completed < progress.total
            ? Date.now() +
              getRecommendedRest(exercise) * 1000
            : null;
      }

      if (!set.completed) {
        next.restEndsAt = null;
      }
    }

    if (set.completed) {
      validateSet(exercise, set);
    }

    activeSession = await saveSession(next);

    return getCurrentWorkout();
  });
}

export function getRestRemaining(
  session = activeSession
) {
  if (!session?.restEndsAt) return 0;

  return Math.max(
    0,
    Math.ceil(
      (session.restEndsAt - Date.now()) / 1000
    )
  );
}

export function adjustRest(seconds) {
  return enqueue(async () => {
    if (!activeSession) return null;

    if (!Number.isFinite(seconds)) {
      throw new Error('Invalid rest duration.');
    }

    const next = structuredClone(activeSession);

    const remaining = Math.max(
      0,
      getRestRemaining(next) + seconds
    );

    next.restEndsAt = remaining > 0
      ? Date.now() + remaining * 1000
      : null;

    activeSession = await saveSession(next);

    return getCurrentWorkout();
  });
}

export function skipRest() {
  return enqueue(async () => {
    if (!activeSession) return null;

    const next = {
      ...structuredClone(activeSession),
      restEndsAt: null,
    };

    activeSession = await saveSession(next);

    return getCurrentWorkout();
  });
}

export function getWorkoutDuration(
  session = activeSession
) {
  if (!session) return 0;

  const start = new Date(
    session.startedAt
  ).getTime();

  const end = session.completedAt
    ? new Date(session.completedAt).getTime()
    : Date.now();

  return Math.max(
    0,
    Math.floor((end - start) / 1000)
  );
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
      restEndsAt: null,
    };

    completedSession.durationSeconds =
      getWorkoutDuration(completedSession);

    const saved = await saveSession(
      completedSession
    );

    activeSession = null;

    return saved;
  });
}

export function discardWorkout() {
  return enqueue(async () => {
    if (!activeSession) return;

    await deleteSession(activeSession.id);

    activeSession = null;
  });
}
