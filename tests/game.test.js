import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game, LEVELS } from '../js/game.js';

// Repeats the same games in every run.
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const indexesOf = (game, check) => game.cells.flatMap((cell, index) => (check(cell) ? [index] : []));

test('every level gets its mines, and the first cell and its neighbors are clear', () => {
  for (const { portrait, ...level } of Object.values(LEVELS)) {
    for (const size of [level, { ...level, ...portrait }]) {
      for (let seed = 0; seed < 50; seed += 1) {
        const game = new Game(size, seeded(seed));
        const first = (seed * 37) % game.cells.length;
        game.open(first);
        assert.equal(indexesOf(game, (cell) => cell.mine).length, size.mines);
        for (const index of [first, ...game.neighbors(first)]) assert.equal(game.cells[index].mine, false);
        assert.notEqual(game.status, 'lost');
      }
    }
  }
});

test('the first cell is safe even when only one cell has no mine', () => {
  const game = new Game({ rows: 3, cols: 3, mines: 8 });
  game.open(4);
  assert.equal(game.status, 'won');
  assert.throws(() => new Game({ rows: 3, cols: 3, mines: 9 }), RangeError);
});

test('neighbors stay inside the board', () => {
  const game = new Game({ rows: 3, cols: 4, mines: 1 });
  assert.deepEqual(game.neighbors(0), [1, 4, 5]);
  assert.deepEqual(game.neighbors(7), [2, 3, 6, 10, 11]);
  assert.equal(game.neighbors(5).length, 8);
});

test('each number is the count of mines around it', () => {
  const game = new Game(LEVELS.hard, seeded(7));
  game.open(0);
  game.cells.forEach((cell, index) => {
    assert.equal(cell.around, game.neighbors(index).filter((other) => game.cells[other].mine).length);
  });
});

test('an empty area opens up to its numbers, and flagged cells stay closed', () => {
  const game = new Game({ rows: 1, cols: 6, mines: 1 }, () => 0.999);
  game.toggleFlag(2);
  assert.deepEqual(game.open(0), [0, 1]);
  assert.equal(game.cells[2].open, false);
  game.toggleFlag(2);
  assert.deepEqual(game.open(2), [2, 3, 4]);
  assert.equal(game.status, 'won');
});

test('a flag blocks opening, counts, and cannot go on an open cell', () => {
  const game = new Game(LEVELS.easy, seeded(1));
  assert.equal(game.toggleFlag(80), true);
  assert.equal(game.flags, 1);
  assert.deepEqual(game.open(80), []);
  assert.equal(game.status, 'ready');
  game.open(0);
  assert.equal(game.toggleFlag(0), false);
  game.toggleFlag(80);
  assert.equal(game.flags, 0);
});

test('a mine ends the game and nothing moves after that', () => {
  const game = new Game(LEVELS.easy, seeded(2));
  game.open(0);
  const [mine] = indexesOf(game, (cell) => cell.mine);
  assert.deepEqual(game.open(mine), [mine]);
  assert.equal(game.status, 'lost');
  const [closed] = indexesOf(game, (cell) => !cell.open);
  assert.deepEqual(game.open(closed), []);
  assert.equal(game.toggleFlag(closed), false);
});

test('opening every safe cell wins and flags the mines', () => {
  const game = new Game(LEVELS.medium, seeded(3));
  game.open(0);
  for (const index of indexesOf(game, (cell) => !cell.mine)) game.open(index);
  assert.equal(game.status, 'won');
  assert.equal(game.flags, 40);
  assert.ok(game.cells.every((cell) => cell.mine === cell.flagged));
});

test('a number with all its flags opens the rest, and a wrong flag there loses', () => {
  const play = (rightFlags) => {
    const game = new Game(LEVELS.easy, seeded(4));
    game.open(40);
    const number = indexesOf(game, (cell) => cell.open && cell.around === 1).find((index) =>
      game.neighbors(index).some((other) => !game.cells[other].open && !game.cells[other].mine),
    );
    assert.deepEqual(game.open(number), [], 'no flags yet');
    const closed = game.neighbors(number).filter((other) => !game.cells[other].open);
    game.toggleFlag(closed.find((other) => game.cells[other].mine === rightFlags));
    const opened = game.open(number);
    assert.ok(opened.length >= 1);
    return game.status;
  };
  assert.notEqual(play(true), 'lost');
  assert.equal(play(false), 'lost');
});
