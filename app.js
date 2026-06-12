const DATA_URL = "data/pool-data.json";
const STORAGE_KEY = "worldcup-pool-results-v1";

const state = {
  data: null,
  matchesById: new Map(),
  predictionsByMatch: new Map(),
  predictionsByPerson: new Map(),
  results: {},
  activeView: "overview",
  groupFilter: "all",
  matchSearch: "",
};

const refs = {};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  cacheRefs();
  attachListeners();

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`Unable to load ${DATA_URL}: ${response.status}`);
    }

    state.data = await response.json();
    state.results = loadResults();
    indexData();
    populateControls();
    renderAll();
  } catch (error) {
    document.body.innerHTML = `<main class="panel"><h1>Unable to load pool data</h1><p>${escapeHtml(error.message)}</p></main>`;
  }
}

function cacheRefs() {
  refs.sourceLink = document.querySelector("#sourceLink");
  refs.summaryStats = document.querySelector("#summaryStats");
  refs.resultMatchSelect = document.querySelector("#resultMatchSelect");
  refs.resultHomeInput = document.querySelector("#resultHomeInput");
  refs.resultAwayInput = document.querySelector("#resultAwayInput");
  refs.saveResultButton = document.querySelector("#saveResultButton");
  refs.clearResultsButton = document.querySelector("#clearResultsButton");
  refs.groupFilter = document.querySelector("#groupFilter");
  refs.matchSearch = document.querySelector("#matchSearch");
  refs.matchCards = document.querySelector("#matchCards");
  refs.entrantSelect = document.querySelector("#entrantSelect");
  refs.entrantSummary = document.querySelector("#entrantSummary");
  refs.entrantPredictionsBody = document.querySelector("#entrantPredictionsBody");
  refs.leaderboardBody = document.querySelector("#leaderboardBody");
  refs.leaderboardPreview = document.querySelector("#leaderboardPreview");
  refs.consensusSummary = document.querySelector("#consensusSummary");
  refs.closeCallsBody = document.querySelector("#closeCallsBody");
  refs.scoredMatchesLabel = document.querySelector("#scoredMatchesLabel");
  refs.emptyStateTemplate = document.querySelector("#emptyStateTemplate");
}

function attachListeners() {
  document.querySelectorAll("[data-view-button]").forEach((button) => {
    button.addEventListener("click", () => setActiveView(button.dataset.viewButton));
  });

  document.querySelectorAll("[data-scroll-to]").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelector(`#${button.dataset.scrollTo}`)?.scrollIntoView({ behavior: "smooth" });
    });
  });

  refs.resultMatchSelect.addEventListener("change", hydrateQuickResultInputs);
  refs.saveResultButton.addEventListener("click", saveQuickResult);
  refs.clearResultsButton.addEventListener("click", clearResults);

  refs.groupFilter.addEventListener("change", () => {
    state.groupFilter = refs.groupFilter.value;
    renderMatches();
  });

  refs.matchSearch.addEventListener("input", () => {
    state.matchSearch = refs.matchSearch.value.trim().toLowerCase();
    renderMatches();
  });

  refs.matchCards.addEventListener("click", (event) => {
    const saveButton = event.target.closest("[data-save-match]");
    const clearButton = event.target.closest("[data-clear-match]");

    if (saveButton) {
      saveInlineResult(Number(saveButton.dataset.saveMatch));
    }

    if (clearButton) {
      delete state.results[clearButton.dataset.clearMatch];
      persistResults();
      renderAll();
    }
  });

  refs.entrantSelect.addEventListener("change", renderEntrant);
}

function indexData() {
  state.matchesById = new Map(state.data.matches.map((match) => [match.id, match]));
  state.predictionsByMatch = new Map(state.data.matches.map((match) => [match.id, []]));
  state.predictionsByPerson = new Map(state.data.participants.map((person) => [person, []]));

  state.data.predictions.forEach((prediction) => {
    state.predictionsByMatch.get(prediction.matchId)?.push(prediction);
    state.predictionsByPerson.get(prediction.person)?.push(prediction);
  });

  state.predictionsByMatch.forEach((predictions) => {
    predictions.sort((a, b) => a.person.localeCompare(b.person));
  });
}

function populateControls() {
  refs.sourceLink.href = state.data.source.url;

  refs.resultMatchSelect.innerHTML = state.data.matches.map((match) => optionHtml(match.id, matchLabel(match))).join("");

  const groups = [...new Set(state.data.matches.map((match) => match.group))];
  refs.groupFilter.innerHTML = [optionHtml("all", "All groups"), ...groups.map((group) => optionHtml(group, group))].join("");

  refs.entrantSelect.innerHTML = state.data.participants.map((person) => optionHtml(person, person)).join("");
  hydrateQuickResultInputs();
}

function renderAll() {
  renderStats();
  renderLeaderboard();
  renderOverview();
  renderMatches();
  renderEntrant();
  hydrateQuickResultInputs();
}

function renderStats() {
  const values = [
    state.data.participants.length,
    state.data.matches.length,
    state.data.predictions.length.toLocaleString(),
    `${completedMatchIds().length}/${state.data.matches.length}`,
  ];

  refs.summaryStats.querySelectorAll(".stat-value").forEach((node, index) => {
    node.textContent = values[index];
  });

  refs.scoredMatchesLabel.textContent = `${completedMatchIds().length} matches scored`;
}

function renderLeaderboard() {
  const standings = computeStandings();

  refs.leaderboardBody.innerHTML = standings
    .map((entrant) => {
      return `
        <tr>
          <td><span class="rank">${entrant.rank}</span></td>
          <td><strong>${escapeHtml(entrant.person)}</strong></td>
          <td><span class="points-pill ${entrant.points === 0 ? "zero" : ""}">${entrant.points}</span></td>
          <td>${entrant.exacts}</td>
          <td>${entrant.resultOnly}</td>
          <td>${entrant.played}</td>
          <td>${entrant.average.toFixed(2)}</td>
        </tr>
      `;
    })
    .join("");

  if (completedMatchIds().length === 0) {
    refs.leaderboardPreview.innerHTML = refs.emptyStateTemplate.innerHTML;
    return;
  }

  refs.leaderboardPreview.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Entrant</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          ${standings
            .slice(0, 5)
            .map(
              (entrant) => `
                <tr>
                  <td><span class="rank">${entrant.rank}</span></td>
                  <td><strong>${escapeHtml(entrant.person)}</strong></td>
                  <td><span class="points-pill">${entrant.points}</span></td>
                </tr>
              `,
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderOverview() {
  const totalPredictedGoals = state.data.predictions.reduce((sum, prediction) => {
    return sum + prediction.homeGoals + prediction.awayGoals;
  }, 0);
  const exactScores = countBy(state.data.predictions, (prediction) => scoreText(prediction.homeGoals, prediction.awayGoals));
  const [mostCommonScore, mostCommonScoreCount] = topEntries(exactScores, 1)[0];
  const predictedWins = countPredictedWins();
  const [mostBackedTeam, mostBackedTeamWins] = topEntries(predictedWins, 1)[0];
  const strongestConsensus = consensusRows().sort((a, b) => b.topShare - a.topShare)[0];

  refs.consensusSummary.innerHTML = [
    miniCard((totalPredictedGoals / state.data.predictions.length).toFixed(2), "Average predicted goals per team"),
    miniCard(`${mostCommonScore}`, `Most common exact score (${mostCommonScoreCount} picks)`),
    miniCard(mostBackedTeam, `${mostBackedTeamWins} predicted wins across all cards`),
    miniCard(
      `${Math.round(strongestConsensus.topShare * 100)}%`,
      `Strongest call: ${strongestConsensus.fixture} (${strongestConsensus.topLabel})`,
    ),
  ].join("");

  refs.closeCallsBody.innerHTML = consensusRows()
    .sort((a, b) => a.topShare - b.topShare || a.match.id - b.match.id)
    .slice(0, 8)
    .map(
      (row) => `
        <tr>
          <td>#${row.match.id}<br><span class="muted">${escapeHtml(row.match.group)}</span></td>
          <td><strong>${escapeHtml(row.fixture)}</strong><br><span class="muted">${escapeHtml(row.match.dateCapeTown)} ${escapeHtml(row.match.kickoffCapeTown)}</span></td>
          <td><span class="outcome-pill">${escapeHtml(row.topLabel)}</span></td>
          <td>
            <div>${row.homeCount} home &middot; ${row.drawCount} draw &middot; ${row.awayCount} away</div>
            <div class="bar" aria-hidden="true"><span style="width: ${Math.round(row.topShare * 100)}%"></span></div>
          </td>
        </tr>
      `,
    )
    .join("");
}

function renderMatches() {
  const search = state.matchSearch;
  const matches = state.data.matches.filter((match) => {
    if (state.groupFilter !== "all" && match.group !== state.groupFilter) {
      return false;
    }

    if (!search) {
      return true;
    }

    const haystack = [
      match.id,
      match.group,
      match.homeTeam,
      match.awayTeam,
      ...state.predictionsByMatch.get(match.id).map((prediction) => prediction.person),
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(search);
  });

  refs.matchCards.innerHTML =
    matches.length > 0
      ? matches.map((match) => renderMatchCard(match)).join("")
      : `<div class="empty-state"><strong>No matches found.</strong><span>Try another group or search term.</span></div>`;
}

function renderMatchCard(match) {
  const predictions = state.predictionsByMatch.get(match.id);
  const outcomes = outcomeCounts(match, predictions);
  const exactScores = topEntries(countBy(predictions, (prediction) => scoreText(prediction.homeGoals, prediction.awayGoals)), 3);
  const result = state.results[match.id];

  return `
    <article class="match-card">
      <div class="match-meta">
        <span>#${match.id} &middot; ${escapeHtml(match.group)}</span>
        <span>${escapeHtml(match.dateCapeTown)} &middot; ${escapeHtml(match.kickoffCapeTown)} CAT</span>
      </div>
      <div class="fixture">
        <span>${escapeHtml(match.homeTeam)}</span>
        <strong>vs</strong>
        <span>${escapeHtml(match.awayTeam)}</span>
      </div>
      <div class="result-tools">
        <label>
          Actual home
          <input type="number" min="0" inputmode="numeric" data-home-result="${match.id}" value="${result?.homeGoals ?? ""}" />
        </label>
        <label>
          Actual away
          <input type="number" min="0" inputmode="numeric" data-away-result="${match.id}" value="${result?.awayGoals ?? ""}" />
        </label>
        <button type="button" data-save-match="${match.id}">Save</button>
        <button class="quiet-button" type="button" data-clear-match="${match.id}">Clear</button>
      </div>
      <div class="mini-card">
        <strong>${outcomes.home} &middot; ${outcomes.draw} &middot; ${outcomes.away}</strong>
        <span>${escapeHtml(match.homeTeam)} win &middot; draw &middot; ${escapeHtml(match.awayTeam)} win</span>
      </div>
      <div>
        <p class="muted">Top exact scores: ${exactScores
          .map(([score, count]) => `<span class="score-pill">${escapeHtml(score)} (${count})</span>`)
          .join(" ")}</p>
      </div>
      <div class="prediction-list">
        ${predictions
          .map((prediction) => {
            const scored = scorePrediction(prediction, result);
            return `
              <div class="prediction-row">
                <span>${escapeHtml(prediction.person)}</span>
                <span>
                  <span class="score-pill">${scoreText(prediction.homeGoals, prediction.awayGoals)}</span>
                  ${scored ? `<span class="points-pill ${scored.points === 0 ? "zero" : ""}">${scored.points}</span>` : ""}
                </span>
              </div>
            `;
          })
          .join("")}
      </div>
    </article>
  `;
}

function renderEntrant() {
  const person = refs.entrantSelect.value || state.data.participants[0];
  const predictions = state.predictionsByPerson.get(person) || [];
  const standings = computeStandings();
  const entrant = standings.find((item) => item.person === person);
  const totalGoals = predictions.reduce((sum, prediction) => sum + prediction.homeGoals + prediction.awayGoals, 0);
  const predictedWins = countPredictedWins(predictions);
  const topTeam = topEntries(predictedWins, 1)[0] || ["No winners", 0];

  refs.entrantSummary.innerHTML = [
    miniCard(`#${entrant.rank}`, `${entrant.points} points from ${entrant.played} scored matches`),
    miniCard(entrant.exacts, "Exact scores"),
    miniCard(entrant.resultOnly, "Correct result, wrong score"),
    miniCard(topTeam[0], `${topTeam[1]} predicted wins - ${totalGoals} total goals predicted`),
  ].join("");

  refs.entrantPredictionsBody.innerHTML = predictions
    .sort((a, b) => a.matchId - b.matchId)
    .map((prediction) => {
      const match = state.matchesById.get(prediction.matchId);
      const result = state.results[match.id];
      const scored = scorePrediction(prediction, result);

      return `
        <tr>
          <td>#${match.id}<br><span class="muted">${escapeHtml(match.group)}</span></td>
          <td><strong>${escapeHtml(match.homeTeam)} vs ${escapeHtml(match.awayTeam)}</strong><br><span class="muted">${escapeHtml(match.dateCapeTown)} ${escapeHtml(match.kickoffCapeTown)} CAT</span></td>
          <td><span class="score-pill">${scoreText(prediction.homeGoals, prediction.awayGoals)}</span></td>
          <td>${result ? `<span class="score-pill">${scoreText(result.homeGoals, result.awayGoals)}</span>` : '<span class="muted">Pending</span>'}</td>
          <td>${scored ? `<span class="points-pill ${scored.points === 0 ? "zero" : ""}">${scored.points}</span>` : '<span class="muted">--</span>'}</td>
        </tr>
      `;
    })
    .join("");
}

function computeStandings() {
  const played = completedMatchIds().length;
  const standings = state.data.participants.map((person) => {
    const score = {
      person,
      points: 0,
      exacts: 0,
      resultOnly: 0,
      played,
      average: 0,
      rank: 0,
    };

    (state.predictionsByPerson.get(person) || []).forEach((prediction) => {
      const result = state.results[prediction.matchId];
      const scored = scorePrediction(prediction, result);
      if (!scored) {
        return;
      }
      score.points += scored.points;
      score.exacts += scored.exact ? 1 : 0;
      score.resultOnly += scored.resultOnly ? 1 : 0;
    });

    score.average = played > 0 ? score.points / played : 0;
    return score;
  });

  standings.sort((a, b) => {
    return (
      b.points - a.points ||
      b.exacts - a.exacts ||
      b.resultOnly - a.resultOnly ||
      a.person.localeCompare(b.person)
    );
  });

  standings.forEach((entrant, index) => {
    const previous = standings[index - 1];
    entrant.rank =
      previous &&
      previous.points === entrant.points &&
      previous.exacts === entrant.exacts &&
      previous.resultOnly === entrant.resultOnly
        ? previous.rank
        : index + 1;
  });

  return standings;
}

function saveQuickResult() {
  const matchId = Number(refs.resultMatchSelect.value);
  const homeGoals = refs.resultHomeInput.value;
  const awayGoals = refs.resultAwayInput.value;
  saveResult(matchId, homeGoals, awayGoals);
}

function saveInlineResult(matchId) {
  const homeInput = refs.matchCards.querySelector(`[data-home-result="${matchId}"]`);
  const awayInput = refs.matchCards.querySelector(`[data-away-result="${matchId}"]`);
  saveResult(matchId, homeInput.value, awayInput.value);
}

function saveResult(matchId, homeValue, awayValue) {
  if (homeValue === "" && awayValue === "") {
    delete state.results[matchId];
    persistResults();
    renderAll();
    return;
  }

  if (!isValidGoal(homeValue) || !isValidGoal(awayValue)) {
    window.alert("Enter non-negative whole numbers for both teams.");
    return;
  }

  state.results[matchId] = {
    homeGoals: Number(homeValue),
    awayGoals: Number(awayValue),
  };
  persistResults();
  renderAll();
}

function clearResults() {
  if (completedMatchIds().length === 0 || window.confirm("Clear all saved results from this browser?")) {
    state.results = {};
    persistResults();
    renderAll();
  }
}

function hydrateQuickResultInputs() {
  if (!state.data) {
    return;
  }

  const result = state.results[refs.resultMatchSelect.value];
  refs.resultHomeInput.value = result?.homeGoals ?? "";
  refs.resultAwayInput.value = result?.awayGoals ?? "";
}

function setActiveView(view) {
  state.activeView = view;
  document.querySelectorAll("[data-view]").forEach((section) => {
    section.classList.toggle("is-active", section.dataset.view === view);
  });
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.viewButton === view);
  });
  document.querySelector(".tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function loadResults() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(([, result]) => isValidGoal(result?.homeGoals) && isValidGoal(result?.awayGoals))
        .map(([matchId, result]) => [
          matchId,
          {
            homeGoals: Number(result.homeGoals),
            awayGoals: Number(result.awayGoals),
          },
        ]),
    );
  } catch {
    return {};
  }
}

function persistResults() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.results));
}

function completedMatchIds() {
  return Object.entries(state.results)
    .filter(([, result]) => isValidGoal(result.homeGoals) && isValidGoal(result.awayGoals))
    .map(([matchId]) => Number(matchId));
}

function scorePrediction(prediction, result) {
  if (!result) {
    return null;
  }

  const exact = prediction.homeGoals === result.homeGoals && prediction.awayGoals === result.awayGoals;
  if (exact) {
    return { points: 3, exact: true, resultOnly: false };
  }

  const resultOnly = outcome(prediction.homeGoals, prediction.awayGoals) === outcome(result.homeGoals, result.awayGoals);
  return { points: resultOnly ? 1 : 0, exact: false, resultOnly };
}

function outcome(homeGoals, awayGoals) {
  if (homeGoals > awayGoals) {
    return "home";
  }
  if (awayGoals > homeGoals) {
    return "away";
  }
  return "draw";
}

function outcomeCounts(match, predictions) {
  return predictions.reduce(
    (counts, prediction) => {
      counts[outcome(prediction.homeGoals, prediction.awayGoals)] += 1;
      return counts;
    },
    { home: 0, draw: 0, away: 0, match },
  );
}

function consensusRows() {
  return state.data.matches.map((match) => {
    const predictions = state.predictionsByMatch.get(match.id);
    const counts = outcomeCounts(match, predictions);
    const labels = {
      home: `${match.homeTeam} win`,
      draw: "Draw",
      away: `${match.awayTeam} win`,
    };
    const [topOutcome, topCount] = topEntries(
      new Map([
        ["home", counts.home],
        ["draw", counts.draw],
        ["away", counts.away],
      ]),
      1,
    )[0];

    return {
      match,
      fixture: `${match.homeTeam} vs ${match.awayTeam}`,
      homeCount: counts.home,
      drawCount: counts.draw,
      awayCount: counts.away,
      topLabel: labels[topOutcome],
      topShare: topCount / predictions.length,
    };
  });
}

function countPredictedWins(predictions = state.data.predictions) {
  const counts = new Map();
  predictions.forEach((prediction) => {
    const match = state.matchesById.get(prediction.matchId);
    const pick = outcome(prediction.homeGoals, prediction.awayGoals);
    if (pick === "draw") {
      return;
    }
    const team = pick === "home" ? match.homeTeam : match.awayTeam;
    counts.set(team, (counts.get(team) || 0) + 1);
  });
  return counts;
}

function countBy(items, getKey) {
  const counts = new Map();
  items.forEach((item) => {
    const key = getKey(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return counts;
}

function topEntries(counts, limit) {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, limit);
}

function miniCard(value, label) {
  return `
    <div class="mini-card">
      <strong>${escapeHtml(value)}</strong>
      <span>${escapeHtml(label)}</span>
    </div>
  `;
}

function matchLabel(match) {
  return `#${match.id} ${match.homeTeam} vs ${match.awayTeam} (${match.dateCapeTown} ${match.kickoffCapeTown})`;
}

function scoreText(homeGoals, awayGoals) {
  return `${homeGoals}-${awayGoals}`;
}

function optionHtml(value, label) {
  return `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
}

function isValidGoal(value) {
  if (value === null || value === undefined || value === "") {
    return false;
  }
  const number = Number(value);
  return Number.isInteger(number) && number >= 0;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
