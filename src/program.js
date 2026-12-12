
const exercise = (
  id,
  name,
  muscle,
  sets,
  minReps,
  maxReps,
  weightMode = 'per-dumbbell',
  unit = 'reps'
) => ({
  id,
  name,
  muscle,
  sets,
  minReps,
  maxReps,
  weight: null,
  weightMode,
  unit,
  equipment: weightMode === 'bodyweight'
    ? 'Bodyweight'
    : 'Dumbbells',
});

export const exercises = {
  floorPress: exercise('floor-press','Dumbbell Floor Press','Chest',3,8,12),
  pushUp: exercise('push-up','Push-Up','Chest',3,8,20,'bodyweight'),
  arnoldPress: exercise('arnold-press','Dumbbell Arnold Press','Shoulders',3,8,12),
  frontRaise: exercise('front-raise','Dumbbell Front Raise','Shoulders',3,10,15),
  kickback: exercise('triceps-kickback','Dumbbell Triceps Kickback','Triceps',3,12,20),
  bentRow: exercise('bent-row','Bent-Over Dumbbell Row','Back',3,8,12),
  rearDeltRow: exercise('rear-delt-row','Chest-Supported Rear Delt Row','Rear Delts',3,10,15),
  concentrationCurl: exercise('concentration-curl','Concentration Curl','Biceps',3,10,15,'per-side'),
  reverseLunge: exercise('reverse-lunge','Dumbbell Reverse Lunge','Quads',3,8,12,'per-side'),
  singleLegRdl: exercise('single-leg-rdl','Single-Leg Dumbbell Romanian Deadlift','Hamstrings',3,8,12,'per-side'),
  seatedCalf: exercise('seated-calf','Seated Dumbbell Calf Raise','Calves',3,15,25),
  gluteBridge: exercise('glute-bridge','Dumbbell Glute Bridge','Glutes',3,10,15,'single-dumbbell'),
  deadBug: exercise('dead-bug','Dead Bug','Core',3,8,12,'bodyweight'),

  flatPress: exercise(
    'flat-press',
    'Flat Dumbbell Bench Press',
    'Chest', 4, 8, 12
  ),

  inclinePress: exercise(
    'incline-press',
    'Incline Dumbbell Bench Press',
    'Chest', 3, 8, 12
  ),

  shoulderPress: exercise(
    'shoulder-press',
    'Seated Dumbbell Shoulder Press',
    'Shoulders', 3, 8, 12
  ),

  lateralRaise: exercise(
    'lateral-raise',
    'Dumbbell Lateral Raise',
    'Shoulders', 3, 12, 20
  ),

  tricepsExtension: exercise(
    'triceps-extension',
    'Overhead Dumbbell Triceps Extension',
    'Triceps', 3, 10, 15,
    'single-dumbbell'
  ),

  singleArmRow: exercise(
    'single-arm-row',
    'Single-Arm Dumbbell Row',
    'Back', 4, 8, 12,
    'per-side'
  ),

  chestSupportedRow: exercise(
    'chest-supported-row',
    'Chest-Supported Dumbbell Row',
    'Back', 3, 10, 15
  ),

  reverseFly: exercise(
    'reverse-fly',
    'Dumbbell Reverse Fly',
    'Rear Delts', 3, 12, 20
  ),

  inclineCurl: exercise(
    'incline-curl',
    'Incline Dumbbell Curl',
    'Biceps', 3, 10, 15
  ),

  hammerCurl: exercise(
    'hammer-curl',
    'Dumbbell Hammer Curl',
    'Biceps', 3, 10, 15
  ),

  gobletSquat: exercise(
    'goblet-squat',
    'Dumbbell Goblet Squat',
    'Quads', 4, 10, 15,
    'single-dumbbell'
  ),

  romanianDeadlift: exercise(
    'romanian-deadlift',
    'Dumbbell Romanian Deadlift',
    'Hamstrings', 3, 8, 12
  ),

  splitSquat: exercise(
    'split-squat',
    'Bulgarian Split Squat',
    'Quads', 3, 8, 12
  ),

  calfRaise: exercise(
    'calf-raise',
    'Dumbbell Standing Calf Raise',
    'Calves', 3, 15, 25
  ),

  plank: exercise(
    'plank',
    'Plank',
    'Core', 3, 30, 60,
    'bodyweight', 'seconds'
  ),

  bicepsCurl: exercise(
    'biceps-curl',
    'Dumbbell Biceps Curl',
    'Biceps', 2, 10, 15
  ),

  skullCrusher: exercise(
    'skull-crusher',
    'Dumbbell Skull Crusher',
    'Triceps', 2, 10, 15
  ),

  hipThrust: exercise(
    'hip-thrust',
    'Dumbbell Hip Thrust',
    'Glutes', 3, 10, 15,
    'single-dumbbell'
  ),

  reverseCrunch: exercise(
    'reverse-crunch',
    'Reverse Crunch',
    'Core', 3, 12, 20,
    'bodyweight'
  ),
};

export const program = [
  {
    id: 'push',
    day: 'Monday',
    name: 'Push',
    muscles: 'Chest · Shoulders · Triceps',
    exercises: [
      exercises.flatPress,
      exercises.inclinePress,
      exercises.shoulderPress,
      exercises.lateralRaise,
      exercises.tricepsExtension,
    ],
  },
  {
    id: 'pull',
    day: 'Tuesday',
    name: 'Pull',
    muscles: 'Back · Rear Delts · Biceps',
    exercises: [
      exercises.singleArmRow,
      exercises.chestSupportedRow,
      exercises.reverseFly,
      exercises.inclineCurl,
      exercises.hammerCurl,
    ],
  },
  {
    id: 'legs',
    day: 'Wednesday',
    name: 'Legs',
    muscles: 'Quads · Hamstrings · Glutes · Calves',
    exercises: [
      exercises.gobletSquat,
      exercises.romanianDeadlift,
      exercises.splitSquat,
      exercises.calfRaise,
      exercises.plank,
    ],
  },
  {
    id: 'upper',
    day: 'Thursday',
    name: 'Upper',
    muscles: 'Chest · Back · Shoulders · Arms',
    exercises: [
      exercises.inclinePress,
      {
        ...exercises.chestSupportedRow,
        minReps: 8,
        maxReps: 12,
      },
      {
        ...exercises.flatPress,
        sets: 3,
      },
      exercises.lateralRaise,
      exercises.bicepsCurl,
      exercises.skullCrusher,
    ],
  },
  {
    id: 'lower',
    day: 'Friday',
    name: 'Lower',
    muscles: 'Glutes · Hamstrings · Quads · Core',
    exercises: [
      {
        ...exercises.romanianDeadlift,
        sets: 4,
      },
      exercises.splitSquat,
      exercises.hipThrust,
      exercises.calfRaise,
      exercises.reverseCrunch,
    ],
  },
];

// Same home equipment; short, balanced sessions with distinct history IDs.
export const fullBodyProgram = [
  {id:'full-body-a',day:'Monday',name:'Full Body A',muscles:'Squat · Press · Row · Hinge',exercises:[
    {...exercises.gobletSquat,sets:3}, {...exercises.flatPress,sets:3},
    {...exercises.singleArmRow,sets:2}, {...exercises.romanianDeadlift,sets:2},
  ]},
  {id:'full-body-b',day:'Wednesday',name:'Full Body B',muscles:'Single-leg · Press · Row · Glutes',exercises:[
    {...exercises.splitSquat,sets:2}, {...exercises.shoulderPress,sets:3},
    {...exercises.chestSupportedRow,sets:3}, {...exercises.hipThrust,sets:2},
  ]},
  {id:'full-body-c',day:'Friday',name:'Full Body C',muscles:'Lunge · Press · Row · Hinge',exercises:[
    {...exercises.reverseLunge,sets:2}, {...exercises.inclinePress,sets:3},
    {...exercises.bentRow,sets:3}, {...exercises.romanianDeadlift,sets:2},
  ]},
];
export const allWorkouts=[...program,...fullBodyProgram];

export const trainingConfig = {
  weightUnit: 'lb',
  maxDumbbellWeight: 52.5,
  weeklyWorkoutGoal: 5,
  weeklyCardioGoal: 3,
  restDays: ['Saturday', 'Sunday'],
  workoutDuration: '45–60 min',
};
