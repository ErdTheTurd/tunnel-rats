#!/usr/bin/env python3
"""Render Tunnel Rats briefing audio. Usage: python render.py lines.json outdir
lines.json = [{"id":..., "brief":[4 strings]}] extracted from src/game/missions.ts.
Needs: see requirements.txt, plus ffmpeg (libvorbis), sox, espeak-ng on PATH."""
import sys, json, os, subprocess, tempfile
import numpy as np, soundfile as sf, scipy.signal as ss, pyloudnorm as pyln
from kokoro import KPipeline

VOICE, SPEED, PITCH_CENTS = 'am_onyx', 0.9, -100
SR = 24000; OUT_SR = 22050; SEED = 7
TTS_TWEAKS = {}  # optional punctuation-only overrides: {(id, idx): "text"}

def tts(pipe, text):
    parts = [c[2].numpy() for c in pipe(text, voice=VOICE, speed=SPEED)]
    gap = np.zeros(int(.14 * SR), np.float32)
    out = []
    for p in parts: out += [p, gap]
    return np.concatenate(out[:-1]).astype(np.float32)

def sox_pitch(a, cents):
    with tempfile.TemporaryDirectory() as d:
        i, o = f'{d}/i.wav', f'{d}/o.wav'
        sf.write(i, a, SR); subprocess.run(['sox', i, o, 'pitch', str(cents)], check=True)
        return sf.read(o, dtype='float32')[0]

def trim(a, thr_db=-45):
    thr = 10 ** (thr_db / 20) * np.abs(a).max()
    idx = np.where(np.abs(a) > thr)[0]
    return a[idx[0]:idx[-1] + 1]

def compress(a, thr_db=-22, ratio=3.0, att=.005, rel=.12):
    env = np.abs(a); out = np.empty_like(a); g = 1.0
    ca, cr = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
    # block-wise smoothing for speed
    e = ss.lfilter([1 - cr], [1, -cr], env)
    e = np.maximum(e, 1e-5); db = 20 * np.log10(e)
    gr = np.where(db > thr_db, (thr_db - db) * (1 - 1 / ratio), 0)
    gain = 10 ** (gr / 20)
    gain = ss.lfilter([1 - ca], [1, -ca], gain)
    return a * gain

def reverb(a, rng, tail=.3, mix=.13):
    n = int(tail * SR); t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t / (tail / 5.5))
    b, aa = ss.butter(2, 2500, 'low', fs=SR); ir = ss.lfilter(b, aa, ir)
    ir[0] = 0; ir /= np.abs(ir).sum() ** .5 * 6
    wet = ss.fftconvolve(a, ir)[:len(a)]
    return a + mix * wet / (np.std(wet) + 1e-9) * np.std(a)

def radio(a, rng):
    a = trim(a)
    lead, tail = int(.15 * SR), int(.25 * SR)
    a = np.concatenate([np.zeros(lead), a, np.zeros(tail)]).astype(np.float64)
    a *= 0.9 / np.abs(a).max()
    sos = ss.butter(2, [200, 4000], 'band', fs=SR, output='sos'); a = ss.sosfilt(sos, a)
    a = compress(a)
    a = np.tanh(2.2 * a) / np.tanh(2.2)            # tube-ish saturation
    a = a + 0.15 * np.tanh(4 * a) * 0.2
    a = reverb(a, rng)
    n = len(a); rms = np.sqrt(np.mean(a ** 2))
    hiss = ss.sosfilt(ss.butter(2, [400, 5500], 'band', fs=SR, output='sos'), rng.standard_normal(n))
    hiss *= rms * 10 ** (-33 / 20) / np.std(hiss)
    crack = np.zeros(n)
    for _ in range(rng.poisson(n / SR * 1.6)):
        p = rng.integers(0, n - 200); k = rng.integers(10, 60)
        crack[p:p + k] += rng.standard_normal(k) * np.exp(-np.arange(k) / (k / 4)) * rms * rng.uniform(.15, .45)
    crack = ss.sosfilt(ss.butter(2, [600, 5000], 'band', fs=SR, output='sos'), crack)
    a = a + hiss + crack
    # squelch click at start (inside lead), soft noise tail at end
    k = int(.035 * SR); sq = rng.standard_normal(k) * np.hanning(k) * rms * .9
    sq = ss.sosfilt(ss.butter(2, [800, 4500], 'band', fs=SR, output='sos'), sq)
    s0 = int(.03 * SR); a[s0:s0 + k] += sq
    kt = int(.2 * SR); tl = rng.standard_normal(kt) * np.exp(-np.arange(kt) / (kt / 4))
    tl = ss.sosfilt(ss.butter(2, [600, 4500], 'band', fs=SR, output='sos'), tl) * rms * .35
    a[n - kt - int(.02 * SR):n - int(.02 * SR)] += tl
    a[-int(.01 * SR):] *= np.linspace(1, 0, int(.01 * SR)); a[:int(.002 * SR)] *= 0
    # loudness: ~-18 LUFS, peak cap -3 dBFS
    m = pyln.Meter(SR); l = m.integrated_loudness(a)
    a *= 10 ** ((-18 - l) / 20)
    pk = np.abs(a).max()
    if pk > 10 ** (-3 / 20): a *= 10 ** (-3 / 20) / pk
    return a.astype(np.float32)

def encode(a, path):
    with tempfile.TemporaryDirectory() as d:
        w = f'{d}/x.wav'; sf.write(w, a, SR, subtype='PCM_16')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-ac', '1', '-ar', str(OUT_SR),
                        '-c:a', 'libvorbis', '-b:a', '28k', path], check=True)

def decode(path):
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(OUT_SR), '-'],
                       capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32)

def envelope(x):
    w = OUT_SR // 25; n = len(x) // w + (len(x) % w > 0)
    r = np.array([np.sqrt(np.mean(x[i * w:(i + 1) * w] ** 2)) for i in range(n)])
    r = np.clip(r / np.percentile(r, 97), 0, 1)  # loud syllables reach 9, gaps/hiss 0-1
    v = np.round(9 * r ** 1.15).astype(int)
    return ''.join(map(str, v))

def main():
    lines = json.load(open(sys.argv[1])); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
    pipe = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')
    man = {}
    for m in lines:
        man[m['id']] = []
        for i, text in enumerate(m['brief']):
            raw = sox_pitch(tts(pipe, TTS_TWEAKS.get((m['id'], i), text)), PITCH_CENTS)
            if os.environ.get('SAVE_RAW'): sf.write(f"{out}/raw_{m['id']}_{i}.wav", raw, SR)
            rng = np.random.default_rng(SEED + i)
            fn = f"{m['id']}_{i}.ogg"; encode(radio(raw, rng), f'{out}/{fn}')
            x = decode(f'{out}/{fn}')
            man[m['id']].append({'file': fn, 'duration': round(len(x) / OUT_SR, 2), 'env': envelope(x)})
            print(fn, man[m['id']][-1]['duration'], flush=True)
    json.dump(man, open(f'{out}/manifest.json', 'w'), indent=1)

if __name__ == '__main__': main()
