export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const ACCENTS = ['Normal', 'Medium', 'Strong', 'Silent'];

export const DEFAULTS = {
  bpm: 120,
  meter: { beats: 4, unit: 4 },
  pulse: 'grouped',
  subdivisions: 1,
  swing: 50,
  accents: [2, 0, 0, 0],
  sound: 'wood',
  countIn: 0,
  trainer: { enabled: false, step: 5, bars: 4, target: 140 },
  gap: { enabled: false, audibleBars: 4, silentBars: 1 },
  volume: 75,
  muted: false,
  audioMode: 'background',
};

export function isCompound({ beats, unit }) {
  return unit === 8 && [6, 9, 12].includes(beats);
}

export function defaultAccents(meter) {
  return Array.from({ length: meter.beats }, (_, beat) => {
    if (beat === 0) return 2;
    return isCompound(meter) && beat % 3 === 0 ? 1 : 0;
  });
}

export function clampBpm(value) {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(value)));
}

function integer(value, min, max, fallback) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function choice(value, values, fallback) {
  return values.includes(value) ? value : fallback;
}

export function normalize(value) {
  const meter = {
    beats: integer(value?.meter?.beats, 1, 16, DEFAULTS.meter.beats),
    unit: choice(value?.meter?.unit, [2, 4, 8, 16], DEFAULTS.meter.unit),
  };
  const defaults = defaultAccents(meter);
  return {
    bpm: integer(value?.bpm, MIN_BPM, MAX_BPM, DEFAULTS.bpm),
    meter,
    pulse: choice(value?.pulse, ['written', 'grouped'], DEFAULTS.pulse),
    subdivisions: integer(value?.subdivisions, 1, 4, DEFAULTS.subdivisions),
    swing: integer(value?.swing, 50, 75, DEFAULTS.swing),
    accents: defaults.map((accent, index) => Array.isArray(value?.accents)
      ? integer(value.accents[index], 0, 3, accent)
      : accent),
    sound: choice(value?.sound, ['wood', 'click', 'beep'], DEFAULTS.sound),
    countIn: integer(value?.countIn, 0, 2, DEFAULTS.countIn),
    trainer: {
      enabled: value?.trainer?.enabled === true,
      step: integer(value?.trainer?.step, 1, 20, DEFAULTS.trainer.step),
      bars: integer(value?.trainer?.bars, 1, 32, DEFAULTS.trainer.bars),
      target: integer(value?.trainer?.target, MIN_BPM, MAX_BPM, DEFAULTS.trainer.target),
    },
    gap: {
      enabled: value?.gap?.enabled === true,
      audibleBars: integer(value?.gap?.audibleBars, 1, 32, DEFAULTS.gap.audibleBars),
      silentBars: integer(value?.gap?.silentBars, 1, 32, DEFAULTS.gap.silentBars),
    },
    volume: integer(value?.volume, 0, 100, DEFAULTS.volume),
    muted: value?.muted === true,
    audioMode: choice(value?.audioMode, ['background', 'mix'], DEFAULTS.audioMode),
  };
}

export function audioSettings(settings) {
  return {
    ...settings,
    pulseBeats: isCompound(settings.meter) && settings.pulse === 'grouped' ? 3 : 1,
    countInAccents: defaultAccents(settings.meter),
  };
}

export function presetSettings(settings) {
  const { bpm, meter, pulse, subdivisions, swing, accents, sound, countIn, trainer, gap } = normalize(settings);
  return { bpm, meter, pulse, subdivisions, swing, accents, sound, countIn, trainer, gap };
}
