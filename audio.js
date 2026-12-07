import processorUrl from './metronome-processor.js?url&no-inline';
import { audioSettings } from './settings.js';

function setAudioSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type;
  } catch {
    // The browser's default session remains available.
  }
}

async function waitForAudio(operation) {
  let timeout;
  try {
    return await Promise.race([
      operation,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Audio start timed out')), 4000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

export class MetronomeAudio {
  #context;
  #node;
  #gain;
  #generation = 0;
  #paused = false;

  constructor(onBeat, onInterrupted) {
    this.onBeat = onBeat;
    this.onInterrupted = onInterrupted;
  }

  async start(getSettings) {
    const generation = ++this.#generation;
    try {
      const settings = getSettings();
      const context = new AudioContext({ latencyHint: 'interactive' });
      this.#context = context;
      if (!context.audioWorklet) throw new Error('AudioWorklet is unavailable');
      setAudioSession(settings.audioMode === 'mix' ? 'ambient' : 'playback');
      context.addEventListener('statechange', () => {
        if (this.#context === context && this.#node && !this.#paused && context.state !== 'running') {
          this.#interrupt();
        }
      });
      await waitForAudio(Promise.all([context.resume(), context.audioWorklet.addModule(processorUrl)]));
      if (generation !== this.#generation) return false;
      if (context.state !== 'running') throw new Error('Audio is interrupted');

      const current = getSettings();
      const node = new AudioWorkletNode(context, 'metronome', {
        numberOfInputs: 0,
        outputChannelCount: [1],
        processorOptions: { settings: audioSettings(current), report: !document.hidden },
      });
      this.#node = node;
      this.#gain = context.createGain();
      this.#gain.gain.value = current.muted ? 0 : current.volume / 100;
      node.port.onmessage = ({ data }) => {
        if (this.#node === node && !document.hidden) this.onBeat(data);
      };
      node.onprocessorerror = () => {
        if (this.#node === node) this.#interrupt();
      };
      node.connect(this.#gain).connect(context.destination);
      return true;
    } catch (error) {
      if (generation !== this.#generation) return false;
      this.stop();
      throw error;
    }
  }

  async pause() {
    const context = this.#context;
    this.#paused = true;
    try {
      await context.suspend();
    } catch {
      if (this.#context === context) this.#interrupt();
    }
  }

  async resume() {
    const context = this.#context;
    await waitForAudio(context.resume());
    if (this.#context !== context) return false;
    if (context.state !== 'running') throw new Error('Audio is interrupted');
    this.#paused = false;
    this.visibilityChanged();
    return true;
  }

  update(settings) {
    if (!this.#node) return;
    this.#node.port.postMessage({ type: 'settings', settings: audioSettings(settings) });
    this.#gain.gain.setTargetAtTime(settings.muted ? 0 : settings.volume / 100, this.#context.currentTime, 0.004);
  }

  visibilityChanged() {
    if (!this.#node) return;
    if (!this.#paused && this.#context.state !== 'running') {
      this.#interrupt();
      return;
    }
    this.#node.port.postMessage({ type: 'report', enabled: !document.hidden });
  }

  stop() {
    this.#generation += 1;
    this.#paused = false;
    const context = this.#context;
    this.#context = undefined;
    if (this.#node) {
      const node = this.#node;
      this.#node = undefined;
      node.port.close();
      node.disconnect();
      this.#gain.disconnect();
      this.#gain = undefined;
    }
    if (context && context.state !== 'closed') context.close().catch(() => {});
    if (context) setAudioSession('auto');
  }

  #interrupt() {
    this.stop();
    this.onInterrupted();
  }
}
