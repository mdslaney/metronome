import assert from 'node:assert/strict';
import test from 'node:test';
import { audioSettings, normalize } from '../settings.js';

const SAMPLE_RATE = 48000;
let Processor;
globalThis.sampleRate = SAMPLE_RATE;
globalThis.AudioWorkletProcessor = class {
  port = { postMessage: (message) => this.reports.push(message) };
  reports = [];
};
globalThis.registerProcessor = (_name, implementation) => { Processor = implementation; };
await import('../metronome-processor.js');

function renderSession(overrides = {}) {
  const settings = audioSettings(normalize(overrides));
  const processor = new Processor({ processorOptions: { settings, report: true } });
  const clicks = [];
  const startClick = processor.startClick.bind(processor);
  processor.startClick = () => {
    const frame = Math.round(processor.nextFrame);
    startClick();
    clicks.push({ frame, peak: processor.click
      ? processor.click.reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0)
      : 0 });
  };
  let renderedFrames = 0;
  return {
    processor,
    clicks,
    renderThrough(end) {
      while (renderedFrames <= end) {
        globalThis.currentFrame = renderedFrames;
        const block = new Float32Array(128);
        processor.process([], [[block]]);
        renderedFrames += block.length;
      }
    },
    change(next) {
      processor.port.onmessage({ data: { type: 'settings', settings: audioSettings(normalize(next)) } });
    },
  };
}

test('compound meter changes the BPM unit while keeping all written beat accents', () => {
  const meter = { beats: 6, unit: 8 };
  for (const [pulse, writtenBeatFrames] of [['grouped', 8000], ['written', 24000]]) {
    const session = renderSession({ meter, pulse });
    session.renderThrough(6 * writtenBeatFrames);
    assert.deepEqual(session.clicks.map(({ frame }) => frame),
      [0, 1, 2, 3, 4, 5, 6].map((beat) => beat * writtenBeatFrames));
    assert.deepEqual(session.processor.reports.map(({ beat }) => beat), [0, 1, 2, 3, 4, 5, 0]);
    const [{ peak: strong }, { peak: normal }, , { peak: medium }] = session.clicks;
    assert.ok(strong > medium && medium > normal && normal > 0);
  }
});

test('a silent beat preserves quiet subdivisions and click positions do not accumulate rounding error', () => {
  const session = renderSession({
    bpm: 137, meter: { beats: 2, unit: 4 }, accents: [3, 0], subdivisions: 3,
  });
  const spacing = SAMPLE_RATE * 60 / (137 * 3);
  session.renderThrough(200 * spacing);
  session.clicks.forEach(({ frame }, pulse) => assert.equal(frame, Math.round(spacing * pulse)));
  assert.equal(session.clicks[0].peak, 0);
  assert.ok(session.clicks[1].peak > 0 && session.clicks[1].peak < session.clicks[3].peak);
});

test('count-in bars leave trainer timing intact and the trainer holds its target', () => {
  const session = renderSession({
    meter: { beats: 2, unit: 4 }, countIn: 2, accents: [3, 3], subdivisions: 2,
    trainer: { enabled: true, step: 15, bars: 2, target: 140 },
  });
  session.renderThrough(8 * SAMPLE_RATE);
  const downbeats = session.processor.reports
    .filter(({ beat }) => beat === 0)
    .map(({ bar, bpm }) => [bar, bpm]);
  assert.deepEqual(downbeats.slice(0, 9),
    [[-2, 120], [-1, 120], [0, 120], [1, 120], [2, 135], [3, 135], [4, 140], [5, 140], [6, 140]]);
  assert.ok(session.clicks[0].peak > 0);
  assert.equal(session.clicks[1].peak, 0);
  assert.equal(session.clicks[8].peak, 0);
});

test('tempo edits take effect on the next beat and meter and subdivision edits wait for the next bar', () => {
  const session = renderSession();
  session.renderThrough(24000);
  session.change({ bpm: 60, meter: { beats: 2, unit: 4 }, subdivisions: 2 });
  session.renderThrough(168000);
  assert.deepEqual(session.processor.reports.map(({ bar, beat, bpm, beats }) => [bar, beat, bpm, beats]),
    [[0, 0, 120, 4], [0, 1, 120, 4], [0, 2, 60, 4], [0, 3, 60, 4], [1, 0, 60, 2]]);
  assert.deepEqual(session.clicks.map(({ frame }) => frame), [0, 24000, 48000, 96000, 144000, 168000]);
});

test('disabling beat reports leaves the timing running and re-enabling returns the current beat', () => {
  const session = renderSession();
  session.renderThrough(0);
  session.processor.port.onmessage({ data: { type: 'report', enabled: false } });
  session.renderThrough(72000);
  assert.deepEqual(session.processor.reports.map(({ beat }) => beat), [0]);
  assert.equal(session.clicks.length, 4);
  session.processor.port.onmessage({ data: { type: 'report', enabled: true } });
  assert.deepEqual(session.processor.reports.map(({ beat }) => beat), [0, 3]);
});

test('swing delays the offbeat while keeping each written beat on time', () => {
  const session = renderSession({ subdivisions: 2, swing: 67 });
  session.renderThrough(48000);
  assert.deepEqual(session.clicks.map(({ frame }) => frame), [0, 16080, 24000, 40080, 48000]);

  session.change({ subdivisions: 2, swing: 50 });
  session.renderThrough(96000);
  assert.deepEqual(session.clicks.slice(5).map(({ frame }) => frame), [64080, 72000, 84000, 96000]);

  const triplets = renderSession({ subdivisions: 3, swing: 75 });
  triplets.renderThrough(24000);
  assert.deepEqual(triplets.clicks.map(({ frame }) => frame), [0, 8000, 16000, 24000]);
});

test('gap training mutes full bars without losing the beat or excluding them from tempo training', () => {
  const session = renderSession({
    meter: { beats: 1, unit: 4 }, countIn: 1, subdivisions: 2,
    gap: { enabled: true, audibleBars: 1, silentBars: 2 },
    trainer: { enabled: true, step: 20, bars: 2, target: 140 },
  });
  session.renderThrough(100000);
  assert.deepEqual(session.processor.reports.map(({ bar, silent, bpm }) => [bar, silent, bpm]),
    [[-1, false, 120], [0, false, 120], [1, true, 120], [2, true, 140], [3, false, 140]]);
  assert.deepEqual(session.clicks.map(({ peak }) => peak > 0), [true, false, true, true, false, false, false, false, true]);
});
