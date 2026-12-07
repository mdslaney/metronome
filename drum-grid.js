import { DRUM_VOICES } from './settings.js';

class DrumGrid extends HTMLElement {
  beats = 0;
  steps = 0;
  currentStep;
  focusablePad;
  headers = [];
  pads = [];

  constructor() {
    super();
    this.addEventListener('keydown', (event) => this.navigate(event));
    this.addEventListener('focusin', (event) => {
      if (event.target.matches('.drum-pad')) this.setFocusable(event.target);
    });
  }

  setPattern({ steps, tracks }, beats) {
    if (this.beats !== beats || this.steps !== steps) this.build(beats, steps);
    this.pads.forEach((row, index) => {
      const { id } = DRUM_VOICES[index];
      row.forEach((pad, position) => {
        const beat = Math.floor(position / steps);
        const step = position % steps;
        const pressed = String(Boolean(tracks[id][beat] & (1 << step)));
        if (pad.getAttribute('aria-pressed') !== pressed) pad.setAttribute('aria-pressed', pressed);
      });
    });
  }

  build(beats, steps) {
    this.beats = beats;
    this.steps = steps;
    this.currentStep = undefined;
    const table = document.createElement('table');
    table.setAttribute('aria-label', 'Drum pattern');
    const head = table.createTHead().insertRow();
    const corner = document.createElement('th');
    corner.textContent = 'Drum';
    corner.scope = 'col';
    head.append(corner);
    const columns = Array.from({ length: beats * steps }, (_, index) => ({
      beat: Math.floor(index / steps),
      step: index % steps,
    }));
    this.headers = columns.map(({ beat, step }) => {
      const header = document.createElement('th');
      header.scope = 'col';
      header.setAttribute('aria-label', `Beat ${beat + 1}, step ${step + 1}`);
      header.textContent = step === 0 ? String(beat + 1) : '·';
      header.classList.toggle('beat-start', step === 0);
      head.append(header);
      return header;
    });

    const body = table.createTBody();
    this.pads = DRUM_VOICES.map(({ id, name }, rowIndex) => {
      const row = body.insertRow();
      row.dataset.voice = id;
      const title = document.createElement('th');
      title.scope = 'row';
      title.textContent = name;
      row.append(title);
      return columns.map(({ beat, step }, columnIndex) => {
        const cell = row.insertCell();
        cell.classList.toggle('beat-start', step === 0);
        const pad = document.createElement('button');
        pad.type = 'button';
        pad.className = 'drum-pad';
        pad.tabIndex = -1;
        pad.dataset.row = rowIndex;
        pad.dataset.column = columnIndex;
        pad.setAttribute('aria-label', `${name}, beat ${beat + 1}, step ${step + 1}`);
        pad.addEventListener('click', () => {
          this.dispatchEvent(new CustomEvent('hit-change', { detail: { id, beat, step } }));
        });
        cell.append(pad);
        return pad;
      });
    });
    this.replaceChildren(table);
    this.setFocusable(this.pads[0][0]);
  }

  setFocusable(pad) {
    if (this.focusablePad === pad) return;
    if (this.focusablePad) this.focusablePad.tabIndex = -1;
    this.focusablePad = pad;
    pad.tabIndex = 0;
  }

  navigate(event) {
    if (!event.target.matches('.drum-pad') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { row, column } = event.target.dataset;
    let nextRow = Number(row);
    let nextColumn = Number(column);
    switch (event.key) {
      case 'ArrowLeft': nextColumn -= 1; break;
      case 'ArrowRight': nextColumn += 1; break;
      case 'ArrowUp': nextRow -= 1; break;
      case 'ArrowDown': nextRow += 1; break;
      case 'Home': nextColumn = 0; break;
      case 'End': nextColumn = this.headers.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const target = this.pads[nextRow]?.[nextColumn];
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  showStep(beat, step) {
    const column = beat === undefined ? undefined : beat * this.steps + step;
    if (column === this.currentStep) return;
    this.headers[this.currentStep]?.classList.remove('current-step');
    this.headers[column]?.classList.add('current-step');
    this.currentStep = column;
  }
}

customElements.define('drum-grid', DrumGrid);
