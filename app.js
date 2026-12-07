import './pwa.js';
import './drum-grid.js';
import { MetronomeAudio } from './audio.js';
import { ACCENTS, changeDrumSteps, clampBpm, defaultAccents, drumPattern, isCompound, normalize } from './settings.js';
import { deletePreset, listPresets, readSettings, renamePreset, savePreset, saveSettings } from './storage.js';

const $ = (id) => document.getElementById(id);
const PRACTICE_FIELDS = {
  trainer: ['step', 'bars', 'target'],
  gap: ['audibleBars', 'silentBars'],
};

function tempoName(bpm) {
  if (bpm < 45) return 'Grave';
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  if (bpm < 200) return 'Presto';
  return 'Prestissimo';
}

class AppRoot extends HTMLElement {
  settings = readSettings();
  taps = [];
  session = 'idle';
  transportRequest = 0;
  activePad;
  presetBusy = false;
  editingPreset;
  initialized = false;

  connectedCallback() {
    if (this.initialized) return;
    this.initialized = true;
    this.audio = new MetronomeAudio((position) => this.showPosition(position), () => {
      this.stop();
      this.showAudioMessage('Audio was interrupted. Press Start to begin again.');
    });

    for (let beats = 1; beats <= 16; beats += 1) {
      $('beats').add(new Option(String(beats), String(beats)));
    }

    $('transport').addEventListener('click', () => this.togglePlayback());
    $('tap').addEventListener('click', () => this.tapTempo());
    $('slower').addEventListener('click', () => this.changeTempo(this.settings.bpm - 1));
    $('faster').addEventListener('click', () => this.changeTempo(this.settings.bpm + 1));
    $('bpm').addEventListener('change', (event) => this.changeTempo(event.target.valueAsNumber));
    $('bpm').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') event.target.blur();
    });
    $('tempo-range').addEventListener('input', (event) => this.changeTempo(event.target.valueAsNumber));
    $('volume').addEventListener('input', (event) => this.update({ volume: event.target.valueAsNumber }));
    $('mute').addEventListener('click', () => this.update({ muted: !this.settings.muted }));
    $('beats').addEventListener('change', (event) => this.changeMeter({ beats: Number(event.target.value) }));
    $('unit').addEventListener('change', (event) => this.changeMeter({ unit: Number(event.target.value) }));
    $('subdivisions').addEventListener('change', (event) => this.update({ subdivisions: Number(event.target.value) }));
    $('swing').addEventListener('input', (event) => this.update({ swing: event.target.valueAsNumber }));
    $('pulse').addEventListener('change', (event) => this.update({ pulse: event.target.value }));
    $('reset-accents').addEventListener('click', () => this.update({ accents: defaultAccents(this.settings.meter) }));
    this.bindDrums();
    $('audio-mode').addEventListener('change', (event) => this.update({ audioMode: event.target.value }));
    $('count-in').addEventListener('change', (event) => this.update({ countIn: Number(event.target.value) }));
    for (const [setting, fields] of Object.entries(PRACTICE_FIELDS)) {
      $(`${setting}-enabled`).addEventListener('change', (event) => {
        this.changePractice(setting, { enabled: event.target.checked });
      });
      for (const key of fields) {
        $(`${setting}-${key}`).addEventListener('change', (event) => {
          const input = event.target;
          const value = Number.isFinite(input.valueAsNumber)
            ? Math.max(Number(input.min), Math.min(Number(input.max), Math.round(input.valueAsNumber)))
            : this.settings[setting][key];
          this.changePractice(setting, { [key]: value });
        });
      }
    }
    for (const input of this.querySelectorAll('input[name="sound"]')) {
      input.addEventListener('change', () => this.update({ sound: input.value }));
    }
    document.addEventListener('visibilitychange', () => this.audio.visibilityChanged());
    window.addEventListener('pagehide', () => this.stop());
    document.addEventListener('keydown', (event) => this.handleShortcut(event));
    this.bindMediaControls();
    this.bindPresets();
    this.renderSettings();
    this.renderTransport();
  }

  handleShortcut(event) {
    if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
      event.shiftKey || $('presets-dialog').open ||
      event.target.closest?.('input, select, textarea, button, a, [contenteditable]')) return;
    if (event.code === 'Space') {
      event.preventDefault();
      this.togglePlayback();
    }
  }

  changeTempo(value) {
    this.update({ bpm: Number.isFinite(value) ? clampBpm(value) : this.settings.bpm });
  }

  tapTempo() {
    const now = performance.now();
    if (now - this.taps.at(-1) > 3500) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length > 1) {
      const milliseconds = (now - this.taps[0]) / (this.taps.length - 1);
      this.changeTempo(60000 / milliseconds);
    }
  }

  changeMeter(change) {
    const meter = { ...this.settings.meter, ...change };
    this.update({ meter, accents: defaultAccents(meter) });
  }

  bindDrums() {
    for (const input of this.querySelectorAll('input[name="rhythm-mode"]')) {
      input.addEventListener('change', () => {
        this.stop();
        this.update({ mode: input.value });
      });
    }
    $('drum-steps').addEventListener('change', (event) => {
      this.update({ drums: changeDrumSteps(this.settings.drums, Number(event.target.value)) });
    });
    $('starter-beat').addEventListener('click', () => this.resetDrums(true));
    $('clear-drums').addEventListener('click', () => this.resetDrums(false));
    $('drum-grid').addEventListener('hit-change', ({ detail: { id, beat, step } }) => {
      const drums = this.settings.drums;
      const track = drums.tracks[id].slice();
      track[beat] ^= 1 << step;
      this.update({ drums: { ...drums, tracks: { ...drums.tracks, [id]: track } } });
    });
  }

  resetDrums(starter) {
    const { drums: { steps }, meter: { beats } } = this.settings;
    this.update({ drums: { steps, tracks: drumPattern(beats, steps, starter) } });
  }

  changePractice(setting, change) {
    this.update({ [setting]: { ...this.settings[setting], ...change } });
  }

  update(change) {
    this.settings = normalize({ ...this.settings, ...change });
    $('storage-message').hidden = saveSettings(this.settings);
    if (!$('storage-message').hidden) $('storage-message').textContent = 'Settings could not be saved on this device.';
    this.audio.update(this.settings);
    this.renderSettings();
  }

  renderSettings() {
    const { bpm, meter, pulse, subdivisions, swing, sound, volume, muted, audioMode, countIn } = this.settings;
    $('bpm').value = bpm;
    $('tempo-range').value = bpm;
    $('tempo-range').style.setProperty('--fill', `${(bpm - 20) / 2.8}%`);
    $('tempo-name').textContent = tempoName(bpm);
    $('slower').disabled = bpm === 20;
    $('faster').disabled = bpm === 300;
    $('beats').value = meter.beats;
    $('unit').value = meter.unit;
    $('meter-summary').textContent = `${meter.beats}/${meter.unit}`;
    $('pulse-field').hidden = !isCompound(meter);
    $('pulse').value = pulse;
    $('subdivisions').value = subdivisions;
    const drumming = this.settings.mode === 'drums';
    const steps = this.settings.drums.steps;
    $('swing-field').hidden = drumming ? steps !== 2 && steps !== 4 : subdivisions !== 2;
    $('swing').value = swing;
    $('swing').style.setProperty('--fill', `${(swing - 50) * 4}%`);
    $('swing-value').textContent = swing === 50 ? 'Straight' : `${swing}:${100 - swing}`;
    $('swing').setAttribute('aria-valuetext', swing === 50 ? 'Straight' : `${swing} to ${100 - swing}`);
    $('volume').value = volume;
    $('volume').style.setProperty('--fill', `${volume}%`);
    $('volume-value').value = `${volume}%`;
    $('mute').setAttribute('aria-pressed', muted);
    $('audio-mode').value = audioMode;
    $('count-in').value = countIn;
    for (const [setting, fields] of Object.entries(PRACTICE_FIELDS)) {
      const values = this.settings[setting];
      $(`${setting}-enabled`).checked = values.enabled;
      $(`${setting}-fields`).hidden = !values.enabled;
      for (const key of fields) $(`${setting}-${key}`).value = values[key];
    }
    for (const input of this.querySelectorAll('input[name="sound"]')) input.checked = input.value === sound;
    this.renderHints();
    this.renderPads();
    this.renderDrums(drumming);
  }

  renderDrums(drumming) {
    for (const input of this.querySelectorAll('input[name="rhythm-mode"]')) {
      input.checked = input.value === this.settings.mode;
    }
    $('accent-editor').hidden = drumming;
    $('drum-editor').hidden = !drumming;
    $('subdivision-field').hidden = drumming;
    $('drum-steps-field').hidden = !drumming;
    $('drum-steps').value = this.settings.drums.steps;
    $('click-sound-label').textContent = drumming ? 'Count-in sound' : 'Click sound';
    if (drumming) $('drum-grid').setPattern(this.settings.drums, this.settings.meter.beats);
  }

  renderHints() {
    let modeHelp = this.settings.audioMode === 'mix'
      ? 'Plays alongside other audio on supported devices.'
      : 'Favors keeping the beat going when you switch apps or tabs.';
    if (this.session !== 'idle' && this.playingMode !== this.settings.audioMode) {
      modeHelp = 'The selected mode applies on your next Start.';
    }
    $('audio-mode-help').textContent = modeHelp;
    $('practice-help').hidden = this.session === 'idle';
  }

  renderPads() {
    const grid = $('beat-grid');
    while (grid.children.length > this.settings.accents.length) grid.lastElementChild.remove();
    this.settings.accents.forEach((accent, index) => {
      let pad = grid.children[index];
      if (!pad) {
        pad = document.createElement('button');
        pad.type = 'button';
        const indicator = document.createElement('span');
        indicator.className = 'beat-indicator';
        indicator.setAttribute('aria-hidden', 'true');
        pad.append(indicator, String(index + 1));
        pad.addEventListener('click', () => {
          const accents = this.settings.accents.slice();
          accents[index] = (accents[index] + 1) % ACCENTS.length;
          this.update({ accents });
        });
        grid.append(pad);
      }
      pad.dataset.level = accent;
      pad.setAttribute('aria-label', `Beat ${index + 1}, ${ACCENTS[accent]}`);
    });
  }

  async togglePlayback() {
    const resuming = this.session === 'paused';
    if (this.session !== 'idle' && !resuming) {
      this.stop();
      return;
    }
    this.showAudioMessage('');
    this.session = resuming ? 'resuming' : 'starting';
    if (!resuming) this.playingMode = this.settings.audioMode;
    const request = ++this.transportRequest;
    this.renderTransport();
    try {
      const started = resuming ? await this.audio.resume() : await this.audio.start(() => this.settings);
      if (request !== this.transportRequest || !started) return;
      this.session = 'playing';
      this.renderTransport();
    } catch {
      if (request !== this.transportRequest) return;
      this.stop();
      this.showAudioMessage(window.isSecureContext && 'AudioWorkletNode' in window
        ? 'Audio could not start. Press Start to try again.'
        : 'Audio needs a supported browser and a secure connection.');
    }
  }

  bindMediaControls() {
    const media = navigator.mediaSession;
    if (!media) return;
    if ('MediaMetadata' in window) {
      media.metadata = new MediaMetadata({
        title: 'Metronome',
        artwork: [{ src: new URL('./icons/icon-192.png', document.baseURI).href, sizes: '192x192', type: 'image/png' }],
      });
    }
    const actions = {
      play: () => {
        if (this.session === 'paused' || this.session === 'idle') this.togglePlayback();
      },
      pause: () => {
        if (this.session !== 'playing') return;
        this.session = 'paused';
        this.clearPosition();
        this.renderTransport();
        this.audio.pause();
      },
      stop: () => this.stop(),
    };
    for (const [action, handler] of Object.entries(actions)) {
      try {
        media.setActionHandler(action, handler);
      } catch {
        // Individual actions vary by browser.
      }
    }
  }

  stop() {
    if (this.session === 'idle') return;
    this.transportRequest += 1;
    this.audio.stop();
    this.session = 'idle';
    this.clearPosition();
    $('trainer-tempo').hidden = true;
    this.renderTransport();
  }

  showAudioMessage(message) {
    $('audio-message').textContent = message;
    $('audio-message').hidden = !message;
  }

  renderTransport() {
    const { session } = this;
    const active = session === 'playing' || session === 'starting' || session === 'resuming';
    $('transport').classList.toggle('running', active);
    $('transport-text').textContent = active ? 'Stop' : session === 'paused' ? 'Resume' : 'Start';
    this.setActivity({
      idle: 'Ready', starting: 'Starting…', resuming: 'Resuming…', paused: 'Paused', playing: 'Playing',
    }[session]);
    if (navigator.mediaSession) {
      navigator.mediaSession.playbackState = session === 'playing' ? 'playing' : session === 'paused' ? 'paused' : 'none';
    }
    this.renderHints();
  }

  setActivity(value) {
    const activity = $('activity');
    if (activity.textContent !== value) activity.textContent = value;
    activity.classList.toggle('live', this.session === 'playing');
  }

  highlightPad(pad) {
    if (pad === this.activePad) return;
    this.activePad?.classList.remove('active');
    pad?.classList.add('active');
    this.activePad = pad;
  }

  clearPosition() {
    this.highlightPad();
    $('drum-grid').showStep();
  }

  showPosition({ bar, beat, bpm, beats, silent, step, steps }) {
    if (this.session !== 'playing') return;
    if (this.settings.mode === 'drums') {
      const drumGrid = $('drum-grid');
      if (silent || drumGrid.beats !== beats || drumGrid.steps !== steps) {
        drumGrid.showStep();
      } else {
        drumGrid.showStep(beat, step);
      }
    } else {
      const pads = $('beat-grid').children;
      this.highlightPad(!silent && pads.length === beats ? pads[beat] : undefined);
    }
    this.setActivity(bar < 0 ? 'Count-in' : silent ? 'Silent gap' : 'Playing');
    $('trainer-tempo').hidden = bpm === this.settings.bpm;
    $('trainer-tempo').textContent = `Playing at ${bpm} BPM`;
  }

  bindPresets() {
    const dialog = $('presets-dialog');
    $('open-presets').addEventListener('click', () => {
      dialog.showModal();
      this.resetPresetForm();
      this.runPresetAction(() => this.renderPresets(), 'Presets could not be loaded.');
    });
    $('close-presets').addEventListener('click', () => dialog.close());
    $('cancel-rename').addEventListener('click', () => this.resetPresetForm());
    $('preset-name').addEventListener('input', () => $('preset-name').setCustomValidity(''));
    $('preset-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = $('preset-name');
      const name = input.value.trim();
      if (!name) {
        input.setCustomValidity('Enter a preset name.');
        input.reportValidity();
        return;
      }
      this.runPresetAction(async () => {
        if (this.editingPreset) {
          await renamePreset(this.editingPreset.id, name);
        } else {
          await savePreset(name, this.settings);
        }
        this.resetPresetForm();
        await this.renderPresets();
        $('preset-message').textContent = `Saved ${name}.`;
      }, 'The preset could not be saved.');
    });
  }

  resetPresetForm() {
    this.editingPreset = undefined;
    $('preset-form').reset();
    $('preset-name').setCustomValidity('');
    $('save-preset').textContent = 'Save setup';
    $('cancel-rename').hidden = true;
    $('preset-message').textContent = '';
  }

  async runPresetAction(action, failure) {
    if (this.presetBusy) return;
    this.presetBusy = true;
    $('save-preset').disabled = true;
    try {
      await action();
    } catch {
      $('preset-message').textContent = failure;
    } finally {
      this.presetBusy = false;
      $('save-preset').disabled = false;
    }
  }

  async renderPresets() {
    const presets = await listPresets();
    const list = $('preset-list');
    list.replaceChildren();
    $('preset-message').textContent = presets.length ? '' : 'Saved setups will appear here.';
    for (const preset of presets) {
      const row = document.createElement('li');
      const load = this.presetButton(preset.name, `Load ${preset.name}`, () => {
        this.stop();
        this.update(preset.settings);
        $('presets-dialog').close();
      });
      load.className = 'preset-load';
      const details = document.createElement('small');
      const { bpm, meter, mode } = preset.settings;
      details.textContent = `${bpm} BPM · ${meter.beats}/${meter.unit}${mode === 'drums' ? ' · Drums' : ''}`;
      load.append(details);
      const rename = this.presetButton('Rename', `Rename ${preset.name}`, () => {
        this.editingPreset = preset;
        $('preset-name').value = preset.name;
        $('preset-name').setCustomValidity('');
        $('save-preset').textContent = 'Save name';
        $('cancel-rename').hidden = false;
        $('preset-name').focus();
      });
      const remove = this.presetButton('Delete', `Delete ${preset.name}`, () => {
        if (!window.confirm(`Delete “${preset.name}”?`)) return;
        this.runPresetAction(async () => {
          await deletePreset(preset.id);
          if (this.editingPreset?.id === preset.id) this.resetPresetForm();
          await this.renderPresets();
          $('preset-name').focus();
        }, 'The preset could not be deleted.');
      });
      row.append(load, rename, remove);
      list.append(row);
    }
  }

  presetButton(text, label, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => {
      if (!this.presetBusy) action();
    });
    return button;
  }
}

customElements.define('app-root', AppRoot);
