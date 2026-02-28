"""Stable Audio Open generator wrapper."""

import torch
import torchaudio
import io
from config import DEVICE, MODELS


_model = None
_model_config = None


def load_model():
    """Lazy-load the Stable Audio Open model."""
    global _model, _model_config
    if _model is not None:
        return _model, _model_config

    from stable_audio_tools import get_pretrained_model

    model_info = MODELS["stable-audio"]
    print(f"Loading Stable Audio Open on {DEVICE}...")
    _model, _model_config = get_pretrained_model(model_info["name"])
    _model = _model.to(DEVICE)
    _model.eval()
    print("Stable Audio Open loaded.")
    return _model, _model_config


def generate(prompt: str, duration: float = 5.0, sample_rate: int = 44100, **kwargs) -> bytes:
    """
    Generate audio from a text prompt.
    Returns WAV bytes.
    """
    from stable_audio_tools.inference.generation import generate_diffusion_cond

    model, model_config = load_model()
    model_sr = model_config.get("sample_rate", 44100)

    conditioning = [{
        "prompt": prompt,
        "seconds_start": 0,
        "seconds_total": duration,
    }]

    with torch.no_grad():
        output = generate_diffusion_cond(
            model,
            steps=100,
            cfg_scale=7,
            conditioning=conditioning,
            sample_size=int(duration * model_sr),
            sigma_min=0.3,
            sigma_max=500,
            sampler_type="dpmpp-3m-sde",
            device=DEVICE,
        )

    # output is [batch, channels, samples]
    audio = output[0]

    # Resample if needed
    if model_sr != sample_rate:
        audio = torchaudio.functional.resample(audio, model_sr, sample_rate)

    # Normalize
    audio = audio / audio.abs().max().clamp(min=1e-8)

    # Encode as WAV
    buf = io.BytesIO()
    torchaudio.save(buf, audio.cpu(), sample_rate, format="wav")
    buf.seek(0)
    return buf.read()
