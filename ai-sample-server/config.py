"""Configuration for the AI sample generation server."""

import torch

# Device selection
DEVICE = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"

# Model configurations
MODELS = {
    "stable-audio": {
        "name": "stabilityai/stable-audio-open-1.0",
        "type": "stable_audio",
        "license": "Apache-2.0",
        "best_for": "one-shots, short samples, SFX",
        "max_duration": 47.0,
        "default_duration": 5.0,
        "sample_rate": 44100,
    },
    "musicgen-small": {
        "name": "facebook/musicgen-small",
        "type": "musicgen",
        "license": "CC-BY-NC-4.0",
        "best_for": "loops, melodic content",
        "max_duration": 30.0,
        "default_duration": 8.0,
        "sample_rate": 32000,
        "requires_license_ack": True,
    },
    "musicgen-medium": {
        "name": "facebook/musicgen-medium",
        "type": "musicgen",
        "license": "CC-BY-NC-4.0",
        "best_for": "loops, melodic content (higher quality)",
        "max_duration": 30.0,
        "default_duration": 8.0,
        "sample_rate": 32000,
        "requires_license_ack": True,
    },
}

DEFAULT_MODEL = "stable-audio"
