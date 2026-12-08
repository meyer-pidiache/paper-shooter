import type { AudioOutputPort } from './contracts.js';
import { JUNGLE as T } from './scores.js';
import { midi, type MusicStep } from './music-contracts.js';

function jungleLead(synth: AudioOutputPort, frame: MusicStep) {
  const { t, i, bar, step, out } = frame;
  const note = T.lead[i];
  if (note <= 0) return;
  const dur = T.len[i] * step * 0.85;
  synth.tone({ freq: midi(note), dur, gain: 0.11, type: 'triangle', at: t, out });
  if (T.accent[bar]) {
    synth.tone({ freq: midi(note) * 2, dur: dur * 0.5, gain: 0.025, type: 'sine', at: t, out });
  }
}

function jungleHarmony(synth: AudioOutputPort, frame: MusicStep) {
  const { t, step, chord, root, out, subdivision: sb } = frame;
  if (sb === 0 || sb === 6 || sb === 10) {
    synth.tone({
      freq: midi(root - 12),
      dur: step * (sb === 0 ? 3.5 : 2.2),
      gain: sb === 0 ? 0.19 : 0.13,
      type: 'triangle',
      at: t,
      out,
    });
  }
  if (sb === 4 || sb === 12) {
    for (const iv of [0, chord[1], 7]) {
      synth.tone({ freq: midi(root + iv), dur: step * 1.3, gain: 0.04, type: 'sine', at: t, out });
    }
  }
}

function junglePercussion(synth: AudioOutputPort, frame: MusicStep) {
  const { t, out, intensity, subdivision: sb } = frame;
  if (sb % 4 === 0) {
    synth.noiseAt(t, sb === 0 ? 0.055 : 0.035, sb === 0 ? 0.12 : 0.08, 'bandpass', 900, out);
  } else if (sb % 2 === 1) {
    synth.noiseAt(t, 0.018, 0.04, 'highpass', 6200, out);
  }
  if (intensity > 0.4 && (sb === 3 || sb === 11 || sb === 14)) {
    synth.noiseAt(t, 0.045, 0.1, 'bandpass', 1400, out);
  }
}

/** Schedules marimba-style lead, syncopated sub-bass and jungle hand percussion. */
export function jungleVoices(synth: AudioOutputPort, frame: MusicStep) {
  jungleLead(synth, frame);
  jungleHarmony(synth, frame);
  junglePercussion(synth, frame);
}
