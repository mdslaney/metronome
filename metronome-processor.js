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

class MetronomeProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions: { settings, report } }) {
    super();
    this.active = settings;
    this.requested = settings;
    this.reporting = report;
    this.clicks = makeClicks();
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

    const { meter, pulseBeats, subdivisions, swing, accents, countInAccents, sound, gap } = this.active;
    const countingIn = this.bar < 0;
    const silent = !countingIn && gap.enabled && this.bar % (gap.audibleBars + gap.silentBars) >= gap.audibleBars;
    let accent = SUBDIVISION;
    if (this.subdivision === 0) {
      accent = (countingIn ? countInAccents : accents)[this.beat];
      this.position = { bar: this.bar, beat: this.beat, bpm: this.bpm, beats: meter.beats, silent };
      if (this.reporting) this.port.postMessage(this.position);
    } else if (countingIn) {
      accent = SILENT;
    }
    this.click = silent || accent === SILENT ? undefined : this.clicks[sound][accent];
    this.clickIndex = 0;
    const firstHalf = swing / 100;
    const fraction = subdivisions === 2
      ? (this.subdivision === 0 ? firstHalf : 1 - firstHalf)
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

  process(_inputs, outputs) {
    const channel = outputs[0][0];
    this.nextFrame ??= currentFrame;
    for (let index = 0; index < channel.length; index += 1) {
      if (currentFrame + index >= Math.round(this.nextFrame)) this.startClick();
      if (this.click && this.clickIndex < this.click.length) {
        channel[index] = this.click[this.clickIndex];
        this.clickIndex += 1;
      }
    }
    return true;
  }
}

registerProcessor('metronome', MetronomeProcessor);
