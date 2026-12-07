const SILENT = 3;
const SUBDIVISION = 4;
const LEVELS = [0.54, 0.72, 0.96, 0, 0.29];
const PITCHES = [760, 980, 1260, 0, 570];

function makeClicks() {
  const length = Math.floor(sampleRate * 0.012);
  return Object.fromEntries(['wood', 'click', 'beep'].map((sound) => [
    sound,
    LEVELS.map((level, accent) => {
      let noiseSeed = 19;
      return Float32Array.from({ length }, (_, index) => {
        const time = index / sampleRate;
        const phase = 2 * Math.PI * PITCHES[accent] * time;
        const envelope = Math.min(1, index / (sampleRate * 0.0007)) * (1 - index / length) ** 3;
        noiseSeed = (Math.imul(noiseSeed, 1664525) + 1013904223) >>> 0;
        const noise = 2 * noiseSeed / 4294967296 - 1;
        let tone = Math.sin(phase);
        if (sound === 'wood') tone = 0.65 * Math.sin(phase * 0.74) + 0.25 * Math.sin(phase * 1.87) + 0.1 * noise;
        if (sound === 'click') tone = 0.45 * Math.sin(phase * 1.8) + 0.55 * noise;
        return tone * level * envelope;
      });
    }),
  ]));
}

function makeDrumVoices() {
  const sounds = {
    kick: [0.29, 0.39, (t) => Math.sin(2 * Math.PI * (48 * t + 2.6 * (1 - Math.exp(-t / 0.024))))],
    snare: [0.19, 0.20, (t, noise) => 0.7 * noise + 0.3 * Math.sin(2 * Math.PI * 182 * t)],
    closedHat: [0.06, 0.08, hatTone],
    openHat: [0.33, 0.08, hatTone],
    lowTom: [0.32, 0.12, (t) => tomTone(t, 95)],
    highTom: [0.24, 0.10, (t) => tomTone(t, 154)],
  };
  return Object.entries(sounds).map(([id, [duration, volume, tone]]) => {
    let seed = 313;
    let previousNoise = 0;
    const samples = Float32Array.from({ length: Math.floor(sampleRate * duration) }, (_, index) => {
      const t = index / sampleRate;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      const treble = (noise - previousNoise) / 2;
      previousNoise = noise;
      const attack = Math.min(1, t / 0.001);
      const decay = (1 - t / duration) ** 4;
      return volume * attack * decay * tone(t, noise, treble);
    });
    return { id, samples, index: samples.length };
  });
}

function hatTone(t, _noise, treble) {
  return 0.8 * treble + 0.2 * Math.sin(2 * Math.PI * 3820 * t) * Math.sin(2 * Math.PI * 5290 * t);
}

function tomTone(t, pitch) {
  const phase = 2 * Math.PI * (pitch * t + 0.9 * (1 - Math.exp(-t / 0.035)));
  return 0.85 * Math.sin(phase) + 0.15 * Math.sin(1.57 * phase);
}

class MetronomeProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: { settings, report } }) {
    super();
    this.active = settings;
    this.requested = settings;
    this.reporting = report;
    this.clicks = makeClicks();
    this.drumVoices = settings.mode === 'drums' ? makeDrumVoices() : undefined;
    this.bpm = settings.bpm;
    this.bar = 0 - settings.countIn;
    this.beat = 0;
    this.subdivision = 0;
    this.nextIncreaseBar = settings.trainer.bars;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'settings') this.requested = data.settings;
      if (data.type === 'report') {
        this.reporting = data.enabled;
        if (this.reporting && this.position) this.port.postMessage(this.position);
      }
    };
  }

  applySettings() {
    const current = this.active;
    const next = this.requested;
    const newMeter = current.meter.beats !== next.meter.beats || current.meter.unit !== next.meter.unit;
    const structure = this.beat === 0 ? next : current;
    const pattern = newMeter ? structure : next;
    this.active = {
      ...next,
      meter: structure.meter,
      subdivisions: structure.subdivisions,
      accents: pattern.accents,
      countInAccents: pattern.countInAccents,
      pulseBeats: pattern.pulseBeats,
      trainer: current.trainer,
      gap: current.gap,
      mode: current.mode,
      drums: structure.drums,
    };

    const { trainer } = this.active;
    if (next.bpm !== current.bpm) {
      this.bpm = next.bpm;
      this.nextIncreaseBar = Math.max(0, this.bar + Number(this.beat !== 0)) + trainer.bars;
    }
    if (trainer.enabled && this.beat === 0 && this.bar >= this.nextIncreaseBar) {
      if (this.bpm < trainer.target) this.bpm = Math.min(this.bpm + trainer.step, trainer.target);
      this.nextIncreaseBar += trainer.bars;
    }
  }

  startClick() {
    if (this.subdivision === 0) this.applySettings();

    const { meter, pulseBeats, swing, accents, countInAccents, sound, gap, mode, drums } = this.active;
    const drumming = mode === 'drums';
    const subdivisions = drumming ? drums.steps : this.active.subdivisions;
    const countingIn = this.bar < 0;
    const silent = !countingIn && gap.enabled &&
      this.bar % (gap.audibleBars + gap.silentBars) >= gap.audibleBars;
    let accent = SUBDIVISION;
    if (this.subdivision === 0) {
      accent = (countingIn ? countInAccents : accents)[this.beat];
    } else if (countingIn) {
      accent = SILENT;
    }
    if (drumming && !countingIn) {
      this.triggerDrums(silent);
      accent = SILENT;
    }
    if (this.subdivision === 0 || (drumming && !silent && !countingIn)) {
      this.position = {
        bar: this.bar, beat: this.beat, bpm: this.bpm, beats: meter.beats, silent,
        step: this.subdivision, steps: subdivisions,
      };
      if (this.reporting) this.port.postMessage(this.position);
    }
    this.click = silent || accent === SILENT ? undefined : this.clicks[sound][accent];
    this.clickIndex = 0;
    const swingPair = subdivisions === 2 || (drumming && subdivisions === 4);
    const swingInterval = (this.subdivision % 2 === 0 ? swing : 100 - swing) / 100;
    const fraction = swingPair
      ? swingInterval * 2 / subdivisions
      : 1 / subdivisions;
    this.nextFrame += sampleRate * 60 / (this.bpm * pulseBeats) * fraction;

    this.subdivision += 1;
    if (this.subdivision === subdivisions) {
      this.subdivision = 0;
      this.beat += 1;
      if (this.beat === meter.beats) {
        this.beat = 0;
        this.bar += 1;
      }
    }
  }

  triggerDrums(silent) {
    const { meter, drums } = this.requested;
    const current = this.active.meter;
    if (current.beats === meter.beats && current.unit === meter.unit && this.active.drums.steps === drums.steps) {
      this.active.drums = drums;
    }
    const { tracks } = this.active.drums;
    for (const voice of this.drumVoices) {
      if (silent) {
        voice.index = voice.samples.length;
      } else if (tracks[voice.id][this.beat] & (1 << this.subdivision)) {
        voice.index = 0;
      }
    }
  }

  process(_inputs, outputs) {
    const channel = outputs[0][0];
    this.nextFrame ??= currentFrame;
    for (let index = 0; index < channel.length; index += 1) {
      if (currentFrame + index >= Math.round(this.nextFrame)) this.startClick();
      if (this.click && this.clickIndex < this.click.length) {
        channel[index] = this.click[this.clickIndex];
        this.clickIndex += 1;
      }
      if (this.drumVoices) {
        for (const voice of this.drumVoices) {
          if (voice.index < voice.samples.length) {
            channel[index] += voice.samples[voice.index];
            voice.index += 1;
          }
        }
      }
    }
    return true;
  }
}

registerProcessor('metronome', MetronomeProcessor);
