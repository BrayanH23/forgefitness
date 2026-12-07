
import {
  getCurrentWorkout,
  getRestRemaining,
  getWorkoutDuration,
  adjustRest,
  skipRest,
} from './workout.js';

const style = document.createElement('style');

style.textContent = `
  #forge-rest-timer {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: calc(82px + env(safe-area-inset-bottom));
    z-index: 100;
    padding: 16px;
    border: 1px solid #454e35;
    border-radius: 20px;
    background: #1c1c1e;
    box-shadow: 0 8px 30px #0008;
    color: #f5f5f5;
  }

  #forge-rest-timer[hidden] {
    display: none !important;
  }

  .forge-timer-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .forge-timer-label {
    color: #c6fa79;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 2px;
  }

  #forge-rest-countdown {
    font-size: 34px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    margin-top: 4px;
  }

  .forge-timer-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 12px;
  }

  #forge-rest-timer button {
    background: #2c2c2e;
    color: #f5f5f5;
    border: 1px solid #38383a;
    border-radius: 10px;
    min-height: 44px;
    padding: 10px 16px;
    font-size: 13px;
    font-weight: 600;
  }

  #forge-rest-timer button:active {
    opacity: .7;
  }

  #forge-workout-duration {
    display: inline-block;
    color: #a1a1a6;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    margin-top: 10px;
  }

  input[data-field]:disabled {
    opacity: 1 !important;
    color: #d1d1d6 !important;
    -webkit-text-fill-color: #d1d1d6;
  }

  input[data-field] {
    font-size: 16px !important;
  }

  body.forge-rest-visible #app {
    padding-bottom: calc(
      260px + env(safe-area-inset-bottom)
    );
  }
`;

document.head.appendChild(style);

const timer = document.createElement('aside');

timer.id = 'forge-rest-timer';
timer.hidden = true;
timer.setAttribute('aria-label', 'Rest timer');

timer.innerHTML = `
  <div class="forge-timer-top">
    <div>
      <div class="forge-timer-label">
        REST & RECOVER
      </div>
      <div id="forge-rest-countdown">
        02:00
      </div>
    </div>

    <button data-rest-action="skip">
      Skip rest
    </button>
  </div>

  <div class="forge-timer-actions">
    <button data-rest-action="minus">
      −15 sec
    </button>

    <button data-rest-action="plus">
      +15 sec
    </button>
  </div>
`;

document.body.appendChild(timer);

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return (
    String(minutes).padStart(2, '0') +
    ':' +
    String(remaining).padStart(2, '0')
  );
}

function isWorkoutPage() {
  return Boolean(
    document.querySelector(
      '.nav-item.active[data-page="workout"]'
    )
  );
}

function updateDuration(session) {
  if (!session || !isWorkoutPage()) return;

  let duration = document.querySelector(
    '#forge-workout-duration'
  );

  if (!duration) {
    const heading = document.querySelector(
      '#app h1'
    );

    if (!heading) return;

    duration = document.createElement('span');
    duration.id = 'forge-workout-duration';

    heading.insertAdjacentElement(
      'afterend',
      duration
    );
  }

  duration.textContent =
    'Elapsed time · ' +
    formatTime(getWorkoutDuration(session));
}

let previousSession = null;

function synchronizeWeights(session) {
  if (!session) {
    previousSession = null;
    return;
  }

  if (
    previousSession &&
    previousSession.id === session.id
  ) {
    for (const exercise of session.exercises) {
      const previousExercise =
        previousSession.exercises.find(
          item => item.id === exercise.id
        );

      if (!previousExercise) continue;

      exercise.logs.forEach((set, index) => {
        const oldSet =
          previousExercise.logs[index];

        if (!oldSet) return;

        if (
          oldSet.weight == null &&
          set.weight != null &&
          !set.completed
        ) {
          const input = document.querySelector(
            `[data-exercise="${exercise.id}"]` +
            `[data-index="${index}"]` +
            `[data-field="weight"]`
          );

          if (
            input &&
            input !== document.activeElement &&
            input.value === ''
          ) {
            input.value = set.weight;
          }
        }
      });
    }
  }

  previousSession = session;
}

function refreshEnhancements() {
  const session = getCurrentWorkout();

  synchronizeWeights(session);
  updateDuration(session);

  const remaining = getRestRemaining(session);

  const visible = Boolean(
    session &&
    isWorkoutPage() &&
    remaining > 0
  );

  timer.hidden = !visible;

  document.body.classList.toggle(
    'forge-rest-visible',
    visible
  );

  if (visible) {
    document.querySelector(
      '#forge-rest-countdown'
    ).textContent = formatTime(remaining);
  }
}

let timerBusy = false;

timer.addEventListener('click', async event => {
  const button = event.target.closest(
    '[data-rest-action]'
  );

  if (!button || timerBusy) return;

  timerBusy = true;
  button.disabled = true;

  try {
    switch (button.dataset.restAction) {
      case 'minus':
        await adjustRest(-15);
        break;

      case 'plus':
        await adjustRest(15);
        break;

      case 'skip':
        await skipRest();
        break;
    }

    refreshEnhancements();
  } catch (error) {
    console.error(error);
    alert('Unable to update the rest timer.');
  } finally {
    timerBusy = false;
    button.disabled = false;
  }
});

setInterval(refreshEnhancements, 250);

document.addEventListener(
  'visibilitychange',
  refreshEnhancements
);

refreshEnhancements();
