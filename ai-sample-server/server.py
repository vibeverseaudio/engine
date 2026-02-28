"""
AI Sample Generation Server — FastAPI sidecar for the AI Music Engine.

Endpoints:
  GET  /status    — Check server availability and loaded models
  GET  /models    — List available models with capabilities
  POST /generate  — Generate audio from a text prompt
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
from typing import Optional
import time

from config import DEVICE, MODELS, DEFAULT_MODEL

app = FastAPI(title="AI Sample Generator", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Track which models are loaded
loaded_models = set()


class GenerateRequest(BaseModel):
    prompt: str = Field(..., description="Text description of the desired audio")
    type: str = Field("one-shot", description="'one-shot' or 'loop'")
    duration: float = Field(5.0, description="Duration in seconds")
    bpm: Optional[int] = Field(None, description="Target BPM (for loops)")
    key: Optional[str] = Field(None, description="Target musical key")
    model: str = Field(DEFAULT_MODEL, description="Model to use")
    sample_rate: int = Field(44100, description="Output sample rate")


@app.get("/status")
async def status():
    return {
        "available": True,
        "device": DEVICE,
        "gpu": DEVICE != "cpu",
        "models": list(MODELS.keys()),
        "loaded": list(loaded_models),
    }


@app.get("/models")
async def list_models():
    result = []
    for key, info in MODELS.items():
        result.append({
            "id": key,
            "name": info["name"],
            "license": info["license"],
            "best_for": info["best_for"],
            "max_duration": info["max_duration"],
            "default_duration": info["default_duration"],
            "sample_rate": info["sample_rate"],
            "requires_license_ack": info.get("requires_license_ack", False),
            "loaded": key in loaded_models,
        })
    return {"models": result}


@app.post("/generate")
async def generate(req: GenerateRequest):
    if req.model not in MODELS:
        raise HTTPException(400, f"Unknown model: {req.model}. Available: {list(MODELS.keys())}")

    model_info = MODELS[req.model]

    # Enforce duration limits
    max_dur = model_info["max_duration"]
    if req.duration > max_dur:
        raise HTTPException(400, f"Duration {req.duration}s exceeds max {max_dur}s for {req.model}")

    # Build enhanced prompt
    prompt = req.prompt
    if req.bpm:
        prompt += f", {req.bpm} BPM"
    if req.key:
        prompt += f", key of {req.key}"
    if req.type == "loop":
        prompt += ", seamless loop"

    start = time.time()

    try:
        if model_info["type"] == "stable_audio":
            from generators.stable_audio import generate as gen_fn
            wav_bytes = gen_fn(
                prompt=prompt,
                duration=req.duration,
                sample_rate=req.sample_rate,
            )
        elif model_info["type"] == "musicgen":
            from generators.musicgen import generate as gen_fn
            wav_bytes = gen_fn(
                prompt=prompt,
                duration=req.duration,
                sample_rate=model_info["sample_rate"],
                model_key=req.model,
            )
        else:
            raise HTTPException(500, f"Unknown model type: {model_info['type']}")

        loaded_models.add(req.model)

    except ImportError as e:
        raise HTTPException(500, f"Model dependencies not installed: {e}")
    except Exception as e:
        raise HTTPException(500, f"Generation failed: {e}")

    elapsed = time.time() - start
    print(f"Generated {req.duration}s audio in {elapsed:.1f}s using {req.model}")

    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={
            "X-Generation-Time": f"{elapsed:.2f}",
            "X-Model": req.model,
            "X-Duration": f"{req.duration}",
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
