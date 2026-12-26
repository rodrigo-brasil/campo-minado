// Rules of the game. Nothing here touches the page, so it can be tested in Node.

export const LEVELS = {
  easy: { rows: 9, cols: 9, mines: 10 },
  medium: { rows: 16, cols: 16, mines: 40, portrait: { rows: 21, cols: 12 } },
  hard: { rows: 16, cols: 30, mines: 99, portrait: { rows: 40, cols: 12 } },
};

export class Game {
  #random;
  #closedSafe;

  constructor({ rows, cols, mines }, random = Math.random) {
    if (mines > rows * cols - 1) throw new RangeError('Too many mines for this board');
    this.rows = rows;
    this.cols = cols;
    this.mines = mines;
    this.status = 'ready'; // ready | playing | won | lost
    this.flags = 0;
    this.cells = Array.from({ length: rows * cols }, () => ({
      mine: false,
      open: false,
      flagged: false,
      around: 0,
    }));
    this.#random = random;
    this.#closedSafe = rows * cols - mines;
  }

  get over() {
    return this.status === 'won' || this.status === 'lost';
  }

  neighbors(index) {
    const row = Math.floor(index / this.cols);
    const col = index % this.cols;
    const found = [];
    for (let r = Math.max(0, row - 1); r <= Math.min(this.rows - 1, row + 1); r += 1) {
      for (let c = Math.max(0, col - 1); c <= Math.min(this.cols - 1, col + 1); c += 1) {
        const other = r * this.cols + c;
        if (other !== index) found.push(other);
      }
    }
    return found;
  }

  /**
   * Opens a cell. On an open number with enough flags around it, opens the other neighbors.
   * Returns the indexes that opened.
   */
  open(index) {
    const cell = this.cells[index];
    if (this.over || cell.flagged) return [];

    if (cell.open) {
      const around = this.neighbors(index);
      const flags = around.filter((other) => this.cells[other].flagged).length;
      if (!cell.around || flags !== cell.around) return [];
      return this.#reveal(around.filter((other) => !this.cells[other].flagged));
    }

    if (this.status === 'ready') {
      this.#placeMines(index);
      this.status = 'playing';
    }
    return this.#reveal([index]);
  }

  /** Puts or removes a flag. Returns whether anything changed. */
  toggleFlag(index) {
    const cell = this.cells[index];
    if (this.over || cell.open) return false;
    cell.flagged = !cell.flagged;
    this.flags += cell.flagged ? 1 : -1;
    return true;
  }

  // The first cell never has a mine, nor do its neighbors when the board has room for that.
  #placeMines(first) {
    const all = this.cells.map((_, index) => index);
    const clear = new Set([first, ...this.neighbors(first)]);
    let options = all.filter((index) => !clear.has(index));
    if (options.length < this.mines) options = all.filter((index) => index !== first);

    for (let placed = 0; placed < this.mines; placed += 1) {
      const pick = placed + Math.floor(this.#random() * (options.length - placed));
      [options[placed], options[pick]] = [options[pick], options[placed]];
      this.cells[options[placed]].mine = true;
      for (const other of this.neighbors(options[placed])) this.cells[other].around += 1;
    }
  }

  #reveal(start) {
    const opened = [];
    const queue = [...start];
    for (const index of queue) {
      const cell = this.cells[index];
      if (cell.open || cell.flagged) continue;
      cell.open = true;
      opened.push(index);
      if (cell.mine) {
        this.status = 'lost';
        continue;
      }
      this.#closedSafe -= 1;
      if (cell.around === 0) queue.push(...this.neighbors(index));
    }
    if (this.status !== 'lost' && this.#closedSafe === 0) {
      this.status = 'won';
      for (const cell of this.cells) if (cell.mine) cell.flagged = true;
      this.flags = this.mines;
    }
    return opened;
  }
}
