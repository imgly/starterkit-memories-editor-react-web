/**
 * Finds the tempo of a song, so the slideshow can cut on its beats.
 *
 * The song is reduced to an onset envelope: 100 values a second that are
 * high where the sound gets louder at once, as on a drum hit. The beat period
 * is the lag at which the envelope repeats best, and the phase is the offset
 * at which a comb of that period collects the most onsets.
 */

/** Envelope values per second. */
const ENVELOPE_RATE = 100;
/** Seconds of the song that are analysed. A tempo is stable over a song. */
const ANALYSED_SECONDS = 75;
/** Seconds skipped at the start, where many songs have no beat yet. */
const SKIPPED_SECONDS = 1;
/** The tempo range that is searched, in beats per minute. */
const SLOWEST_BPM = 68;
const FASTEST_BPM = 180;
/** Most songs are near this tempo, so it wins between a tempo and its double. */
const TYPICAL_BPM = 112;
/** The envelope needs this many values, 8 s, for a tempo to show. */
const SHORTEST_ENVELOPE = 800;

/** How many beats a photo can show. */
export const BEAT_COUNTS = [1, 2, 4, 8];

export interface Tempo {
  /** Beats per minute. */
  bpm: number;
  /** Seconds from one beat to the next. */
  period: number;
  /** Seconds from the start of the song to its first beat. */
  phase: number;
}

/**
 * The number of beats whose time is closest to `seconds`: 1, 2, 4 or 8.
 * Closest by ratio, so 2 s is as far from 4 s as from 1 s.
 */
export function beatsFor(seconds: number, period: number): number {
  const distance = (beats: number) =>
    Math.abs(Math.log((beats * period) / seconds));
  return BEAT_COUNTS.reduce((best, beats) =>
    distance(beats) < distance(best) ? beats : best
  );
}

/** The onset envelope of mono `samples`, `ENVELOPE_RATE` values a second. */
function onsetEnvelope(
  samples: Float32Array,
  sampleRate: number
): Float32Array {
  const hop = Math.round(sampleRate / ENVELOPE_RATE);
  const count = Math.max(0, Math.floor(samples.length / hop) - 1);
  // The loudness of each window, with the bass raised: the beat is there.
  const loudness = new Float32Array(count);
  let bass = 0;
  for (let window = 0; window < count; window++) {
    let energy = 0;
    const start = window * hop;
    // Each index read in this file is inside the bounds of its array, so the
    // casts only drop the `undefined` that a strict project adds to the read.
    for (let i = start; i < start + hop * 2 && i < samples.length; i++) {
      const sample = samples[i] as number;
      bass += 0.08 * (sample - bass);
      const value = sample + bass * 1.5;
      energy += value * value;
    }
    loudness[window] = Math.log(1e-4 + energy);
  }
  // An onset is a rise of the loudness above the rises around it.
  const envelope = new Float32Array(count);
  const rise = (window: number) =>
    window === 0
      ? 0
      : Math.max(
          0,
          (loudness[window] as number) - (loudness[window - 1] as number)
        );
  let sum = 0;
  for (let window = 0; window < count; window++) {
    sum += rise(window);
    if (window >= 25) {
      sum -= rise(window - 25);
    }
    envelope[window] = Math.max(
      0,
      rise(window) - sum / Math.min(window + 1, 25)
    );
  }
  return envelope;
}

/** The beat period and phase of an onset envelope, in envelope values. */
function findBeat(
  envelope: Float32Array
): { period: number; phase: number } | null {
  if (envelope.length < SHORTEST_ENVELOPE) {
    return null;
  }
  // The period: the lag at which the envelope matches itself best.
  let period = 0;
  let periodScore = 0;
  const shortest = Math.floor((60 / FASTEST_BPM) * ENVELOPE_RATE);
  const longest = Math.ceil((60 / SLOWEST_BPM) * ENVELOPE_RATE);
  for (let lag = shortest; lag <= longest; lag++) {
    let match = 0;
    for (let i = 0; i + lag < envelope.length; i++) {
      match += (envelope[i] as number) * (envelope[i + lag] as number);
    }
    const bpm = (60 * ENVELOPE_RATE) / lag;
    const weight = Math.exp(-0.5 * (Math.log2(bpm / TYPICAL_BPM) / 0.8) ** 2);
    if (match * weight > periodScore) {
      period = lag;
      periodScore = match * weight;
    }
  }
  if (period === 0) {
    return null;
  }
  // The phase, and the period to a fiftieth of a value: the comb of beats
  // that collects the most onsets.
  const onsetNear = (position: number) => {
    const i = Math.round(position);
    return i < 1 || i >= envelope.length - 1
      ? 0
      : Math.max(
          (envelope[i - 1] as number) * 0.5,
          envelope[i] as number,
          (envelope[i + 1] as number) * 0.5
        );
  };
  let best = { period, phase: 0, score: -1 };
  for (let fine = period - 1; fine <= period + 1; fine += 0.02) {
    for (let phase = 0; phase < fine; phase++) {
      let score = 0;
      for (let position = phase; position < envelope.length; position += fine) {
        score += onsetNear(position);
      }
      if (score > best.score) {
        best = { period: fine, phase, score };
      }
    }
  }
  return best;
}

/**
 * The tempo of mono `samples`, or null when the sound has no clear beat or is
 * shorter than about 9 s.
 */
export function detectTempo(
  samples: Float32Array,
  sampleRate: number
): Tempo | null {
  const start = Math.min(
    Math.floor(sampleRate * SKIPPED_SECONDS),
    Math.max(0, samples.length - sampleRate * 10)
  );
  const end = Math.min(
    samples.length,
    start + Math.floor(sampleRate * ANALYSED_SECONDS)
  );
  const beat = findBeat(
    onsetEnvelope(samples.subarray(start, end), sampleRate)
  );
  if (beat == null) {
    return null;
  }
  const period = beat.period / ENVELOPE_RATE;
  const phase = (start / sampleRate + beat.phase / ENVELOPE_RATE) % period;
  return { bpm: 60 / period, period, phase };
}

/** The tempo of each analysed song, by its URL. Decoding a song takes a moment. */
const tempos = new Map<string, Promise<Tempo | null>>();

/**
 * The tempo of the song at `uri`, or null when it has no clear beat or the
 * browser cannot decode it.
 */
export function analyseSong(uri: string): Promise<Tempo | null> {
  let tempo = tempos.get(uri);
  if (tempo == null) {
    tempo = decodeMono(uri)
      .then(({ samples, sampleRate }) => detectTempo(samples, sampleRate))
      .catch(() => {
        // A failed download is not kept, so the next call tries again.
        tempos.delete(uri);
        return null;
      });
    tempos.set(uri, tempo);
  }
  return tempo;
}

async function decodeMono(
  uri: string
): Promise<{ samples: Float32Array; sampleRate: number }> {
  const file = await (await fetch(uri)).arrayBuffer();
  const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(
    file
  );
  const samples = new Float32Array(audio.length);
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const data = audio.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      samples[i] =
        (samples[i] as number) + (data[i] as number) / audio.numberOfChannels;
    }
  }
  return { samples, sampleRate: audio.sampleRate };
}
