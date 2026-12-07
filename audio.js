import processorUrl from './metronome-processor.js?url&no-inline';
import { audioSettings } from './settings.js';

function setAudioSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type;
  } catch {
    // The browser's default session remains available.
  }
}

export class MetronomeAudio {
  #context;
  #node;
  #gain;
  #generation = 0;

  constructor(onBeat, onInterrupted) {
    this.onBeat = onBeat;
    this.onInterrupted = onInterrupted;
  }

  async start(getSettings) {
    const generation = ++this.#generation;
    let timeout;
    try {
      const settings = getSettings();
      const context = new AudioContext({ latencyHint: 'interactive' });
      this.#context = context;
      if (!context.audioWorklet) throw new Error('AudioWorklet is unavailable');
      setAudioSession(settings.audioMode === 'mix' ? 'ambient' : 'playback');
      context.addEventListener('statechange', () => {
        if (this.#context === context && this.#node && context.state !== 'running') this.#interrupt();
      });
      await Promise.race([
        Promise.all([context.resume(), context.audioWorklet.addModule(processorUrl)]),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Audio start timed out')), 4000);
        }),
      ]);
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
    } finally {
      clearTimeout(timeout);
    }
  }

  update(settings) {
    if (!this.#node) return;
    this.#node.port.postMessage({ type: 'settings', settings: audioSettings(settings) });
    this.#gain.gain.setTargetAtTime(settings.muted ? 0 : settings.volume / 100, this.#context.currentTime, 0.004);
  }

  visibilityChanged() {
    if (!this.#node) return;
    if (this.#context.state !== 'running') {
      this.#interrupt();
      return;
    }
    this.#node.port.postMessage({ type: 'report', enabled: !document.hidden });
  }

  stop() {
    this.#generation += 1;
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
