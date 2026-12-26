import { Game, LEVELS } from './game.js';
import { load, save } from './storage.js';
import { TEXT } from './text.js';

const HOLD_MS = 350;
const HOLD_MOVE_PX = 10;
const MAX_WAVE_MS = 700;

const $ = (selector) => document.querySelector(selector);
const board = $('#board');
const tray = $('#tray');
const result = $('#result');
const portrait = matchMedia('(max-width: 899px)');

let game;
let buttons = [];
let level = LEVELS[load('level')] ? load('level') : 'easy';
let lang = pickLanguage();
let tool = 'open';
let current = 0; // the cell that Tab reaches
let startedAt = 0;
let elapsed = 0;
let ticking;
let isRecord = false;

function pickLanguage() {
  const wanted = new URLSearchParams(location.search).get('lang') ?? load('lang') ?? navigator.language;
  return wanted.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

/* Time */

const formatTime = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

function tick() {
  elapsed = Math.floor((Date.now() - startedAt) / 1000);
  $('#time').textContent = formatTime(elapsed);
}

function startClock() {
  startedAt = Date.now();
  ticking = setInterval(tick, 250);
}

function stopClock() {
  clearInterval(ticking);
  ticking = undefined;
}

const recordKey = () => `best:${level}:${game.rows}x${game.cols}`;

/* Drawing */

function stateOf(index) {
  const { open, mine, flagged, around } = game.cells[index];
  if (game.status === 'lost') {
    if (flagged && !mine) return { state: 'wrong' };
    if (mine && !flagged) return { state: open ? 'exploded' : 'mine' };
  }
  if (flagged) return { state: 'flagged' };
  if (!open) return { state: 'closed' };
  return { state: 'open', around };
}

function draw(index) {
  const button = buttons[index];
  const { state, around } = stateOf(index);
  const text = TEXT[lang];
  button.dataset.state = state;
  button.textContent = around || '';
  if (around) button.dataset.around = around;

  let label = text[state];
  if (state === 'open') label = around ? text.around(around) : text.empty;
  if (state === 'exploded') label = text.mine;
  const row = Math.floor(index / game.cols) + 1;
  button.setAttribute('aria-label', text.cell(row, (index % game.cols) + 1, label));
}

// Cells further from `origin` move later, so a change spreads like a wave.
function drawWave(indexes, origin) {
  const distance = (index) =>
    Math.hypot(
      Math.floor(index / game.cols) - Math.floor(origin / game.cols),
      (index % game.cols) - (origin % game.cols),
    );
  const furthest = Math.max(1, ...indexes.map(distance));
  const step = Math.min(34, MAX_WAVE_MS / furthest);
  for (const index of indexes) {
    buttons[index].style.setProperty('--delay', `${Math.round(distance(index) * step)}ms`);
    draw(index);
  }
}

function drawPanel() {
  const text = TEXT[lang];
  $('#mines').textContent = game.mines - game.flags;
  $('#time').textContent = formatTime(elapsed);
  const best = load(recordKey());
  $('#best').textContent = best === null ? '--:--' : formatTime(Number(best));
  tray.dataset.status = game.status;
  document.body.classList.toggle('over', game.over);

  result.hidden = !game.over;
  if (!game.over) return;
  const won = game.status === 'won';
  $('#result-title').textContent = won ? text.won(formatTime(elapsed)) : text.lost;
  $('#result-more').textContent = won ? (isRecord ? text.record : text.wonMore) : text.lostMore;
}

function drawText() {
  const text = TEXT[lang];
  document.documentElement.lang = text.htmlLang;
  document.title = text.title;
  for (const element of document.querySelectorAll('[data-text]')) {
    element.textContent = text[element.dataset.text];
  }
  for (const element of document.querySelectorAll('[data-label]')) {
    element.setAttribute('aria-label', text[element.dataset.label]);
  }
  const other = lang === 'pt' ? 'en' : 'pt';
  $('#lang').textContent = other === 'en' ? 'English' : 'Português';
  $('#lang').lang = TEXT[other].htmlLang;
}

/* Playing */

function newGame() {
  const { portrait: tall, ...size } = LEVELS[level];
  game = new Game({ ...size, ...(portrait.matches && tall) });
  stopClock();
  elapsed = 0;
  isRecord = false;
  current = 0;

  tray.style.setProperty('--rows', game.rows);
  tray.style.setProperty('--cols', game.cols);
  buttons = game.cells.map((_, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cell';
    button.tabIndex = index === 0 ? 0 : -1;
    button.setAttribute('role', 'gridcell');
    return button;
  });
  board.replaceChildren(
    ...Array.from({ length: game.rows }, (_, row) => {
      const line = document.createElement('div');
      line.className = 'row';
      line.setAttribute('role', 'row');
      line.append(...buttons.slice(row * game.cols, (row + 1) * game.cols));
      return line;
    }),
  );
  buttons.forEach((_, index) => draw(index));
  drawPanel();
}

function finish(origin) {
  stopClock();
  tick();
  if (game.status === 'won') {
    const best = load(recordKey());
    isRecord = best === null || elapsed < Number(best);
    if (isRecord) save(recordKey(), elapsed);
  }
  drawWave(game.cells.flatMap(({ mine, flagged }, index) => (mine || flagged ? [index] : [])), origin);
}

function open(index) {
  const wasReady = game.status === 'ready';
  const opened = game.open(index);
  if (!opened.length) return;
  if (wasReady) startClock();
  drawWave(opened, index);
  if (game.over) finish(opened.find((other) => game.cells[other].mine) ?? index);
  drawPanel();
}

function flag(index) {
  if (!game.toggleFlag(index)) return;
  buttons[index].style.setProperty('--delay', '0ms');
  draw(index);
  drawPanel();
}

function focusCell(index) {
  buttons[current].tabIndex = -1;
  current = index;
  buttons[current].tabIndex = 0;
}

/* Input */

let hold; // timer of a finger that is still down
let holdFrom;
let skipClick = false; // the click that ends a long press must not open the cell
let lastPointer = 'mouse';

const indexOf = (event) => buttons.indexOf(event.target.closest('.cell'));

board.addEventListener('pointerdown', (event) => {
  lastPointer = event.pointerType;
  skipClick = false;
  clearTimeout(hold);
  const index = indexOf(event);
  if (index < 0 || event.pointerType === 'mouse') return;
  holdFrom = event;
  hold = setTimeout(() => {
    skipClick = true;
    navigator.vibrate?.(15);
    flag(index);
  }, HOLD_MS);
});

board.addEventListener('pointermove', (event) => {
  if (holdFrom && Math.hypot(event.x - holdFrom.x, event.y - holdFrom.y) > HOLD_MOVE_PX) clearTimeout(hold);
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
  board.addEventListener(type, () => clearTimeout(hold));
}

board.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  const index = indexOf(event);
  // A long press also asks for the menu on Android, and it already put the flag.
  if (index >= 0 && lastPointer === 'mouse') flag(index);
});

board.addEventListener('click', (event) => {
  const index = indexOf(event);
  if (index < 0 || skipClick) {
    skipClick = false;
    return;
  }
  focusCell(index);
  if (tool === 'flag' && !game.cells[index].open) flag(index);
  else open(index);
});

const MOVES = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

board.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const index = indexOf(event);
  if (index < 0) return;
  if (event.key.toLowerCase() === 'f') {
    flag(index);
  } else if (MOVES[event.key]) {
    event.preventDefault();
    const [down, right] = MOVES[event.key];
    const row = Math.floor(index / game.cols) + down;
    const col = (index % game.cols) + right;
    if (row < 0 || row >= game.rows || col < 0 || col >= game.cols) return;
    focusCell(row * game.cols + col);
    buttons[current].focus();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'n' || event.ctrlKey || event.metaKey || event.altKey) return;
  newGame();
  buttons[0].focus();
});

for (const button of document.querySelectorAll('[data-restart]')) {
  button.addEventListener('click', () => {
    newGame();
    // The button in the result is gone now, so the focus goes to the board.
    if (button.closest('#result')) buttons[0].focus({ preventScroll: true });
  });
}

for (const input of document.querySelectorAll('[name=level]')) {
  input.checked = input.value === level;
  input.addEventListener('change', () => {
    level = input.value;
    save('level', level);
    newGame();
  });
}

for (const input of document.querySelectorAll('[name=tool]')) {
  input.checked = input.value === tool;
  input.addEventListener('change', () => {
    tool = input.value;
  });
}

$('#lang').addEventListener('click', () => {
  lang = lang === 'pt' ? 'en' : 'pt';
  save('lang', lang);
  drawText();
  buttons.forEach((_, index) => draw(index));
  drawPanel();
});

// A turned phone gets the other shape, but never in the middle of a game.
portrait.addEventListener('change', () => {
  if (game.status === 'ready') newGame();
});

drawText();
newGame();
