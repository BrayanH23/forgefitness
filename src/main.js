
import './style.css';

const app = document.querySelector('#app');

const program = [
  {
    day: 'Monday',
    name: 'Push',
    muscles: 'Chest · Shoulders · Triceps',
  },
  {
    day: 'Tuesday',
    name: 'Pull',
    muscles: 'Back · Biceps',
  },
  {
    day: 'Wednesday',
    name: 'Legs',
    muscles: 'Quads · Hamstrings · Calves',
  },
  {
    day: 'Thursday',
    name: 'Upper',
    muscles: 'Chest · Back · Shoulders · Arms',
  },
  {
    day: 'Friday',
    name: 'Lower',
    muscles: 'Quads · Glutes · Hamstrings · Calves',
  },
];

const icons = {
  home: '<path d="m3 10 9-7 9 7v11H3z"/><path d="M9 21v-8h6v8"/>',
  workout: '<path d="m6.5 17.5 11-11M4 14l6 6M14 4l6 6M2 16l6 6M16 2l6 6"/>',
  progress: '<path d="M3 3v18h18M7 15l4-4 4 2 6-7"/>',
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

function getToday() {
  const date = new Date();
  const dayIndex = (date.getDay() + 6) % 7;

  return {
    date,
    dayIndex,
    workout: program[dayIndex] || null,
  };
}

function navigation(active = 'home') {
  const items = [
    ['home', 'Home'],
    ['workout', 'Workout'],
    ['progress', 'Progress'],
    ['profile', 'Profile'],
  ];

  return `
    <nav class="bottom-nav">
      ${items.map(([id, label]) => `
        <button
          class="nav-item ${active === id ? 'active' : ''}"
          data-page="${id}">
          ${icon(id)}
          <span>${label}</span>
        </button>
      `).join('')}
    </nav>
  `;
}

function renderDashboard() {
  const { date, dayIndex, workout } = getToday();

  const formattedDate = date.toLocaleDateString(
    'en-CA',
    {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    }
  );

  app.innerHTML = `
    <header class="header">
      <div>
        <div class="brand">
          FORGE<span class="accent">.</span>
        </div>
        <p class="eyebrow muted"
          style="margin-top:6px">
          Built by discipline
        </p>
      </div>
    </header>

    <p class="muted" style="font-size:14px">
      ${formattedDate}
    </p>

    <h1 style="margin-top:8px">
      Ready to train?
    </h1>

    <section class="section">
      <h2 class="section-title">
        Today's workout
      </h2>

      <div class="card stack">
        <p class="eyebrow accent">
          ${workout ? 'Strength training' : 'Recovery'}
        </p>

        <h1>
          ${workout ? workout.name + ' Day' : 'Rest Day'}
        </h1>

        <p class="muted">
          ${workout
            ? workout.muscles
            : 'Recover, recharge and prepare.'}
        </p>

        <div class="row between"
          style="font-size:13px">
          <span class="muted">
            ${workout ? '45–60 min' : 'Active recovery'}
          </span>
          <span class="muted">
            ${workout ? 'Dumbbells' : 'Optional cardio'}
          </span>
        </div>

        <button class="primary-button"
          data-page="workout">
          ${workout ? 'Start workout →' : 'View training plan →'}
        </button>
      </div>
    </section>

    <section class="section">
      <div class="row between section-title">
        <h2>This week</h2>
        <span class="muted"
          style="font-size:12px">
          0 / 5 workouts
        </span>
      </div>

      <div class="card">
        <div style="
          display:grid;
          grid-template-columns:repeat(7,1fr);
          gap:7px;
          text-align:center;
        ">
          ${['M','T','W','T','F','S','S']
            .map((day, index) => `
              <div>
                <p class="muted"
                  style="font-size:12px;margin-bottom:10px">
                  ${day}
                </p>

                <div style="
                  background:var(--surface-raised);
                  border:1px solid ${
                    index === dayIndex
                      ? 'var(--accent)'
                      : 'var(--border)'
                  };
                  color:${
                    index === dayIndex
                      ? 'var(--accent)'
                      : 'var(--muted)'
                  };
                  border-radius:10px;
                  padding:12px 0;
                ">
                  ${index < 5 ? '○' : '—'}
                </div>
              </div>
            `).join('')}
        </div>
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">
        Training overview
      </h2>

      <div class="stats-grid">
        ${statCard('Workouts', '0')}
        ${statCard('Completed sets', '0')}
        ${statCard('Training volume', '0 lb')}
        ${statCard('Personal records', '0')}
      </div>
    </section>

    <section class="section">
      <h2 class="section-title">
        Recent activity
      </h2>

      <div class="card">
        <h3>No workouts yet</h3>
        <p class="muted"
          style="margin-top:8px;font-size:14px">
          Your training history will appear here
          after your first completed workout.
        </p>
      </div>
    </section>

    ${navigation('home')}
  `;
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

function renderWorkout() {
  app.innerHTML = `
    <header class="header">
      <div class="brand">
        FORGE<span class="accent">.</span>
      </div>
    </header>

    <h1>Training plan</h1>
    <p class="muted" style="margin-top:8px">
      Push · Pull · Legs · Upper · Lower
    </p>

    <section class="section stack">
      ${program.map(workout => `
        <div class="card stack">
          <p class="eyebrow accent">
            ${workout.day}
          </p>
          <h2>${workout.name} Day</h2>
          <p class="muted">${workout.muscles}</p>
          <p class="muted" style="font-size:12px">
            Exercise tracking coming next
          </p>
        </div>
      `).join('')}
    </section>

    ${navigation('workout')}
  `;
}

function renderPlaceholder(page) {
  const title = page === 'progress'
    ? 'Your progress'
    : 'Your profile';

  app.innerHTML = `
    <header class="header">
      <div class="brand">
        FORGE<span class="accent">.</span>
      </div>
    </header>

    <h1>${title}</h1>

    <section class="section">
      <div class="card stack">
        <h3>Coming soon</h3>
        <p class="muted">
          This feature will be added in a future update.
        </p>
      </div>
    </section>

    ${navigation(page)}
  `;
}

app.addEventListener('click', event => {
  const button = event.target.closest('[data-page]');

  if (!button) return;

  const page = button.dataset.page;

  if (page === 'home') {
    renderDashboard();
  } else if (page === 'workout') {
    renderWorkout();
  } else {
    renderPlaceholder(page);
  }

  window.scrollTo(0, 0);
});

renderDashboard();
