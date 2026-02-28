"""MusicGen (Meta/AudioCraft) generator wrapper.

NOTE: MusicGen uses a CC-BY-NC-4.0 license (non-commercial only).
Users must acknowledge this before using MusicGen models.
"""

import torch
import torchaudio
import io
from config import DEVICE, MODELS


_models = {}


def load_model(model_key: str = "musicgen-small"):
    """Lazy-load a MusicGen model."""
    if model_key in _models:
        return _models[model_key]

    from audiocraft.models import MusicGen

    model_info = MODELS[model_key]
    print(f"Loading {model_key} on {DEVICE}...")
    model = MusicGen.get_pretrained(model_info["name"], device=DEVICE)
    _models[model_key] = model
    print(f"{model_key} loaded.")
    return model


def generate(
    prompt: str,
    duration: float = 8.0,
    sample_rate: int = 32000,
    model_key: str = "musicgen-small",
    **kwargs,
) -> bytes:
    """
    Generate audio from a text prompt using MusicGen.
    Returns WAV bytes.
    """
    model = load_model(model_key)
    model.set_generation_params(duration=duration)

    with torch.no_grad():
        wav = model.generate([prompt])

    # wav is [batch, channels, samples]
    audio = wav[0].cpu()
    model_sr = model.sample_rate

    # Resample if needed
    if model_sr != sample_rate:
        audio = torchaudio.functional.resample(audio, model_sr, sample_rate)

    # Normalize
    audio = audio / audio.abs().max().clamp(min=1e-8)

    # Encode as WAV
    buf = io.BytesIO()
    torchaudio.save(buf, audio, sample_rate, format="wav")
    buf.seek(0)
    return buf.read()
