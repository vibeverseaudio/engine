/**
 * Audio feature extraction — RMS, peak, crest factor, zero-crossing rate,
 * spectral centroid, spectral rolloff/flatness/bandwidth, MFCCs,
 * envelope descriptors, and one-shot vs loop classification.
 * Pure JavaScript, zero dependencies.
 */

import { fft, magnitude, hannWindow, padToPowerOf2, powerSpectrum } from './fft.js';

/**
 * Calculate RMS (root mean square) level.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function rms(samples) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

/**
 * Find peak absolute amplitude.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function peak(samples) {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > max) max = abs;
  }
  return max;
}

/**
 * Crest factor = peak / RMS (measures transient-ness).
 * Higher values = more transient/percussive.
 * @param {Float32Array} samples
 * @returns {number}
 */
export function crestFactor(samples) {
  const r = rms(samples);
  if (r === 0) return 0;
  return peak(samples) / r;
}

/**
 * Zero-crossing rate (crossings per second).
 * Higher values often indicate noise or percussion.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {number}
 */
export function zeroCrossingRate(samples, sampleRate) {
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if ((samples[i] >= 0) !== (samples[i - 1] >= 0)) {
      crossings++;
    }
  }
  const durationSec = samples.length / sampleRate;
  return crossings / durationSec;
}

/**
 * Spectral centroid — the "center of mass" of the spectrum.
 * Higher values = brighter sound.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {number} Centroid frequency in Hz
 */
export function spectralCentroid(samples, sampleRate) {
  const padded = padToPowerOf2(hannWindow(samples));
  const result = fft(padded);
  const mag = magnitude(result);
  const N = padded.length;

  let weightedSum = 0;
  let totalMag = 0;
  for (let i = 0; i < mag.length; i++) {
    const freq = (i * sampleRate) / N;
    weightedSum += freq * mag[i];
    totalMag += mag[i];
  }

  return totalMag > 0 ? weightedSum / totalMag : 0;
}

/**
 * Spectral rolloff — frequency below which `rolloffPercent` of spectral energy sits.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {number} [rolloffPercent=0.85]
 * @returns {number} Rolloff frequency in Hz
 */
export function spectralRolloff(samples, sampleRate, rolloffPercent = 0.85) {
  const padded = padToPowerOf2(hannWindow(samples));
  const result = fft(padded);
  const mag = magnitude(result);
  const N = padded.length;

  let totalEnergy = 0;
  for (let i = 0; i < mag.length; i++) totalEnergy += mag[i];

  const threshold = totalEnergy * rolloffPercent;
  let cumulative = 0;
  for (let i = 0; i < mag.length; i++) {
    cumulative += mag[i];
    if (cumulative >= threshold) {
      return (i * sampleRate) / N;
    }
  }
  return sampleRate / 2;
}

/**
 * Spectral flatness — geometric mean / arithmetic mean of magnitude spectrum.
 * Near 0 = tonal, near 1 = noise-like.
 * @param {Float32Array} samples
 * @returns {number} Flatness between 0 and 1
 */
export function spectralFlatness(samples) {
  const padded = padToPowerOf2(hannWindow(samples));
  const result = fft(padded);
  const mag = magnitude(result);

  // Skip DC bin, use positive frequencies
  const n = mag.length;
  if (n <= 1) return 0;

  let logSum = 0;
  let arithSum = 0;
  let count = 0;

  for (let i = 1; i < n; i++) {
    const v = mag[i] + 1e-12; // avoid log(0)
    logSum += Math.log(v);
    arithSum += v;
    count++;
  }

  if (count === 0 || arithSum === 0) return 0;
  const geometricMean = Math.exp(logSum / count);
  const arithmeticMean = arithSum / count;
  return Math.min(1, geometricMean / arithmeticMean);
}

/**
 * Spectral bandwidth — weighted standard deviation around the spectral centroid.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {number} Bandwidth in Hz
 */
export function spectralBandwidth(samples, sampleRate) {
  const padded = padToPowerOf2(hannWindow(samples));
  const result = fft(padded);
  const mag = magnitude(result);
  const N = padded.length;

  // Compute centroid first
  let weightedSum = 0;
  let totalMag = 0;
  for (let i = 0; i < mag.length; i++) {
    const freq = (i * sampleRate) / N;
    weightedSum += freq * mag[i];
    totalMag += mag[i];
  }
  if (totalMag === 0) return 0;
  const centroid = weightedSum / totalMag;

  // Compute weighted variance around centroid
  let varianceSum = 0;
  for (let i = 0; i < mag.length; i++) {
    const freq = (i * sampleRate) / N;
    const diff = freq - centroid;
    varianceSum += mag[i] * diff * diff;
  }

  return Math.sqrt(varianceSum / totalMag);
}

/**
 * Amplitude envelope descriptors — attack time, decay time, sustain level.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {{ attackTime: number, decayTime: number, sustainLevel: number }}
 */
export function envelopeDescriptors(samples, sampleRate) {
  // Compute RMS envelope with ~5ms hop
  const hopSize = Math.max(1, Math.floor(sampleRate * 0.005));
  const frameSize = Math.max(1, Math.floor(sampleRate * 0.01));
  const numFrames = Math.floor((samples.length - frameSize) / hopSize) + 1;

  if (numFrames <= 2) {
    return { attackTime: 0, decayTime: 0, sustainLevel: 0 };
  }

  const envelope = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const start = f * hopSize;
    let sum = 0;
    const end = Math.min(start + frameSize, samples.length);
    for (let i = start; i < end; i++) {
      sum += samples[i] * samples[i];
    }
    envelope[f] = Math.sqrt(sum / (end - start));
  }

  // Find peak envelope frame
  let peakFrame = 0;
  let peakVal = 0;
  for (let i = 0; i < numFrames; i++) {
    if (envelope[i] > peakVal) { peakVal = envelope[i]; peakFrame = i; }
  }

  if (peakVal === 0) return { attackTime: 0, decayTime: 0, sustainLevel: 0 };

  // Attack time: from 10% to 90% of peak
  const thresh10 = peakVal * 0.1;
  const thresh90 = peakVal * 0.9;
  let frame10 = 0, frame90 = peakFrame;
  for (let i = 0; i <= peakFrame; i++) {
    if (envelope[i] >= thresh10) { frame10 = i; break; }
  }
  for (let i = frame10; i <= peakFrame; i++) {
    if (envelope[i] >= thresh90) { frame90 = i; break; }
  }
  const attackTime = (frame90 - frame10) * hopSize / sampleRate;

  // Decay time: from 90% down to sustain level
  // Sustain level: mean RMS of middle 50% of sample
  const mid25 = Math.floor(numFrames * 0.25);
  const mid75 = Math.floor(numFrames * 0.75);
  let sustainSum = 0;
  let sustainCount = 0;
  for (let i = mid25; i < mid75; i++) {
    sustainSum += envelope[i];
    sustainCount++;
  }
  const sustainLevel = sustainCount > 0 ? sustainSum / sustainCount / peakVal : 0;

  // Find frame where envelope drops to near sustain level after peak
  let decayEnd = peakFrame;
  const sustainThresh = peakVal * Math.max(sustainLevel, 0.1);
  for (let i = peakFrame; i < numFrames; i++) {
    if (envelope[i] <= sustainThresh) { decayEnd = i; break; }
  }
  const decayTime = (decayEnd - peakFrame) * hopSize / sampleRate;

  return {
    attackTime: Math.max(0, attackTime),
    decayTime: Math.max(0, decayTime),
    sustainLevel: Math.max(0, Math.min(1, sustainLevel)),
  };
}

/**
 * Compute MFCCs (Mel-Frequency Cepstral Coefficients).
 * Returns mean and variance of 13 coefficients across STFT frames.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {number} [numCoeffs=13]
 * @returns {{ mean: number[], variance: number[] }}
 */
export function mfcc(samples, sampleRate, numCoeffs = 13) {
  const numFilters = 26;
  const frameSize = 1024;
  const hopSize = 512;

  // Build mel filterbank
  const filterbank = buildMelFilterbank(numFilters, frameSize, sampleRate);

  // STFT: window, FFT, apply filterbank, log, DCT
  const numFrames = Math.max(1, Math.floor((samples.length - frameSize) / hopSize) + 1);
  const coeffsPerFrame = [];

  for (let f = 0; f < numFrames; f++) {
    const start = f * hopSize;
    const frame = new Float32Array(frameSize);
    for (let i = 0; i < frameSize && (start + i) < samples.length; i++) {
      frame[i] = samples[start + i];
    }

    // Window
    const windowed = hannWindow(frame);
    const padded = padToPowerOf2(windowed);
    const fftResult = fft(padded);
    const power = powerSpectrum(fftResult);

    // Apply mel filterbank
    const melEnergies = new Float32Array(numFilters);
    for (let m = 0; m < numFilters; m++) {
      let sum = 0;
      for (let i = 0; i < filterbank[m].length; i++) {
        if (filterbank[m][i].bin < power.length) {
          sum += power[filterbank[m][i].bin] * filterbank[m][i].weight;
        }
      }
      melEnergies[m] = Math.log(sum + 1e-12);
    }

    // DCT-II to get cepstral coefficients
    const coeffs = new Float32Array(numCoeffs);
    for (let k = 0; k < numCoeffs; k++) {
      let sum = 0;
      for (let n = 0; n < numFilters; n++) {
        sum += melEnergies[n] * Math.cos(Math.PI * k * (n + 0.5) / numFilters);
      }
      coeffs[k] = sum;
    }
    coeffsPerFrame.push(coeffs);
  }

  // Compute mean and variance across frames
  const mean = new Array(numCoeffs).fill(0);
  const variance = new Array(numCoeffs).fill(0);

  for (const coeffs of coeffsPerFrame) {
    for (let k = 0; k < numCoeffs; k++) mean[k] += coeffs[k];
  }
  for (let k = 0; k < numCoeffs; k++) mean[k] /= coeffsPerFrame.length;

  for (const coeffs of coeffsPerFrame) {
    for (let k = 0; k < numCoeffs; k++) {
      const diff = coeffs[k] - mean[k];
      variance[k] += diff * diff;
    }
  }
  for (let k = 0; k < numCoeffs; k++) variance[k] /= coeffsPerFrame.length;

  return { mean, variance };
}

/**
 * Build a mel-spaced triangular filterbank.
 * @param {number} numFilters
 * @param {number} fftSize
 * @param {number} sampleRate
 * @returns {Array<Array<{bin: number, weight: number}>>}
 */
function buildMelFilterbank(numFilters, fftSize, sampleRate) {
  const melLow = hzToMel(0);
  const melHigh = hzToMel(sampleRate / 2);

  // Equally spaced mel points
  const melPoints = new Float32Array(numFilters + 2);
  for (let i = 0; i < numFilters + 2; i++) {
    melPoints[i] = melLow + (melHigh - melLow) * i / (numFilters + 1);
  }

  // Convert back to Hz and then to FFT bin indices
  const bins = new Float32Array(numFilters + 2);
  for (let i = 0; i < numFilters + 2; i++) {
    const hz = melToHz(melPoints[i]);
    bins[i] = Math.floor((fftSize + 1) * hz / sampleRate);
  }

  // Build triangular filters
  const filterbank = [];
  for (let m = 0; m < numFilters; m++) {
    const filter = [];
    const startBin = Math.floor(bins[m]);
    const centerBin = Math.floor(bins[m + 1]);
    const endBin = Math.floor(bins[m + 2]);

    for (let b = startBin; b <= centerBin; b++) {
      if (centerBin > startBin) {
        filter.push({ bin: b, weight: (b - startBin) / (centerBin - startBin) });
      }
    }
    for (let b = centerBin + 1; b <= endBin; b++) {
      if (endBin > centerBin) {
        filter.push({ bin: b, weight: (endBin - b) / (endBin - centerBin) });
      }
    }
    filterbank.push(filter);
  }

  return filterbank;
}

function hzToMel(hz) { return 2595 * Math.log10(1 + hz / 700); }
function melToHz(mel) { return 700 * (Math.pow(10, mel / 2595) - 1); }

/**
 * Classify a sample as one-shot or loop based on audio features.
 *
 * One-shots tend to:
 * - Be short (< 2 seconds)
 * - Have high crest factor (transient attack)
 * - Decay to silence at the end
 *
 * Loops tend to:
 * - Be longer
 * - Have sustained energy throughout
 * - Not decay to silence at the end
 *
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @returns {'one-shot' | 'loop'}
 */
export function classifyType(samples, sampleRate) {
  const duration = samples.length / sampleRate;

  // Very short samples are almost always one-shots
  if (duration < 0.5) return 'one-shot';

  // Check if the tail decays to near-silence
  const tailLength = Math.min(Math.floor(samples.length * 0.1), Math.floor(sampleRate * 0.2));
  const tail = samples.slice(-tailLength);
  const tailRms = rms(tail);

  // Check the head energy
  const headLength = Math.min(Math.floor(samples.length * 0.1), Math.floor(sampleRate * 0.2));
  const head = samples.slice(0, headLength);
  const headRms = rms(head);

  // If tail is much quieter than head, it's decaying (one-shot)
  if (headRms > 0 && tailRms / headRms < 0.1) return 'one-shot';

  // Short-ish with high crest factor = percussive one-shot
  const cf = crestFactor(samples);
  if (duration < 2.0 && cf > 6) return 'one-shot';

  // Otherwise assume loop
  return 'loop';
}

/**
 * Extract all audio features for a sample.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {Object} [opts]
 * @param {boolean} [opts.full=false] - If true, include MFCCs and envelope (slower)
 * @returns {object}
 */
export function extractFeatures(samples, sampleRate, opts = {}) {
  const features = {
    duration: samples.length / sampleRate,
    rms: rms(samples),
    peak: peak(samples),
    crestFactor: crestFactor(samples),
    zeroCrossingRate: zeroCrossingRate(samples, sampleRate),
    spectralCentroid: spectralCentroid(samples, sampleRate),
    spectralRolloff: spectralRolloff(samples, sampleRate),
    spectralFlatness: spectralFlatness(samples),
    spectralBandwidth: spectralBandwidth(samples, sampleRate),
    classification: classifyType(samples, sampleRate),
  };

  if (opts.full !== false) {
    const envelope = envelopeDescriptors(samples, sampleRate);
    features.attackTime = envelope.attackTime;
    features.decayTime = envelope.decayTime;
    features.sustainLevel = envelope.sustainLevel;

    const mfccResult = mfcc(samples, sampleRate);
    features.mfccMean = mfccResult.mean;
    features.mfccVariance = mfccResult.variance;
  }

  return features;
}
