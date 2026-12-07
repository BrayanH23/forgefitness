import { trainingConfig } from './program.js';

export const dumbbellWeights = [
  5, 7.5, 10, 12.5,
  15, 17.5, 20, 22.5,
  25, 27.5, 30, 35,
  40, 45, 50, 52.5,
];

function nextWeight(weight) {
  return dumbbellWeights.find(
    value =>
      value > weight &&
      value <= trainingConfig.maxDumbbellWeight
  ) ?? null;
}

function previousWeight(weight) {
  return [...dumbbellWeights]
    .reverse()
    .find(value => value < weight) ?? null;
}

function getPerformance(
  exercise,
  history,
  workoutId
) {
  const performances = [];

  const sessions = history
    .filter(session =>
      session.status === 'completed' &&
      session.workoutId === workoutId
    )
    .sort((a, b) =>
      new Date(b.completedAt) -
      new Date(a.completedAt)
    );

  for (const session of sessions) {
    const recorded = session.exercises.find(
      item => item.id === exercise.id
    );

    if (!recorded) continue;

    const sets = recorded.logs.filter(
      set =>
        set.completed &&
        Number.isFinite(set.reps) &&
        set.reps > 0
    );

    if (!sets.length) continue;

    performances.push({
      date: session.completedAt,
      sets,
      plannedSets: recorded.logs.length,
    });
  }

  return performances;
}

function recommendation(
  type,
  title,
  message,
  weight = null,
  target = null
) {
  return {
    type,
    title,
    message,
    weight,
    target,
  };
}

export function getRecommendation(
  exercise,
  history,
  workoutId
) {
  const performances = getPerformance(
    exercise,
    history,
    workoutId
  );

  const latest = performances[0];

  const minimum = exercise.minReps;
  const maximum = exercise.maxReps;

  const bodyweight =
    exercise.weightMode === 'bodyweight';

  const seconds =
    exercise.unit === 'seconds';

  const unit = seconds ? 'seconds' : 'reps';

  if (!latest) {
    return recommendation(
      'baseline',
      'Establish baseline',
      bodyweight
        ? `Aim for ${minimum}–${maximum} ${unit} with good form.`
        : `Choose a comfortable weight for ${minimum}–${maximum} reps. Leave 1–3 reps in reserve.`,
      null,
      minimum
    );
  }

  const sets = latest.sets;

  const lowest = Math.min(
    ...sets.map(set => set.reps)
  );

  const allSetsCompleted =
    sets.length === latest.plannedSets &&
    sets.length === exercise.sets;

  const reachedMaximum =
    allSetsCompleted &&
    sets.every(set => set.reps >= maximum);

  const target = Math.min(
    maximum,
    Math.max(
      minimum,
      lowest + (seconds ? 5 : 1)
    )
  );

  if (bodyweight) {
    if (!allSetsCompleted) {
      return recommendation(
        'maintain',
        'Complete all sets',
        `Focus on completing all planned sets before progressing.`,
        null,
        minimum
      );
    }

    if (reachedMaximum) {
      return recommendation(
        'limit',
        'Target achieved',
        seconds
          ? 'You reached your hold target. Maintain controlled form or consider a harder variation.'
          : 'You reached your rep target. Consider slower, controlled repetitions or a harder variation.',
        null,
        maximum
      );
    }

    return recommendation(
      'reps',
      seconds
        ? 'Increase hold duration'
        : 'Build repetitions',
      `Aim for ${target} ${unit} per set while maintaining good form.`,
      null,
      target
    );
  }

  const weights = sets.map(set => set.weight);

  if (
    weights.some(weight =>
      !Number.isFinite(weight) ||
      weight < 0
    )
  ) {
    return recommendation(
      'baseline',
      'Establish working weight',
      'Record a consistent working weight to unlock progression recommendations.'
    );
  }

  const weight = weights[0];

  const consistentWeight = weights.every(
    value => value === weight
  );

  if (!consistentWeight) {
    return recommendation(
      'maintain',
      'Build consistency',
      'Your previous sets used different weights. Establish a consistent working weight before increasing the load.'
    );
  }

  if (!allSetsCompleted) {
    return recommendation(
      'maintain',
      'Complete all sets',
      'Keep your current weight and complete all planned sets before progressing.',
      weight,
      minimum
    );
  }

  if (reachedMaximum) {
    const next = nextWeight(weight);

    if (next === null) {
      return recommendation(
        'limit',
        'Equipment limit reached',
        'Maintain your current weight. Focus on controlled repetitions, technique and range of motion.',
        weight,
        maximum
      );
    }

    const increasePercent =
      weight > 0
        ? ((next - weight) / weight) * 100
        : Infinity;

    if (increasePercent > 10) {
      return recommendation(
        'increase',
        'Ready for a weight increase',
        `Try ${next} lb only if you can maintain good form and reach the minimum rep target. This is a relatively large increase.`,
        next,
        minimum
      );
    }

    return recommendation(
      'increase',
      'Increase weight',
      `You reached the maximum rep target on every set. Try ${next} lb with controlled form.`,
      next,
      minimum
    );
  }

  const belowTarget = sets.every(
    set => set.reps < minimum
  );

  if (belowTarget) {
    const previous = performances[1];

    const repeatedUnderperformance =
      previous &&
      previous.sets.length === exercise.sets &&
      previous.sets.length === previous.plannedSets &&
      previous.sets.every(set =>
        set.weight === weight &&
        set.reps < minimum
      );

    const lighter = previousWeight(weight);

    if (
      repeatedUnderperformance &&
      lighter !== null
    ) {
      return recommendation(
        'reduce',
        'Consider reducing weight',
        `Two consecutive workouts were below the minimum rep target. Consider ${lighter} lb and reassess your recovery.`,
        lighter,
        minimum
      );
    }

    return recommendation(
      'reassess',
      'Reassess your working weight',
      'Your sets were below the target range. Check your recovery, rest periods and technique before progressing.',
      weight,
      minimum
    );
  }

  return recommendation(
    'reps',
    'Build repetitions',
    `Maintain ${weight} lb and aim to improve your repetitions without sacrificing form.`,
    weight,
    target
  );
}
