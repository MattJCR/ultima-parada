"""Sintetiza una lista de frases a WAV con voces neuronales que corren en esta máquina.

    python tools/pa-tts.py trabajos.json

Cada trabajo: {engine: "kokoro"|"piper", voice, lang, text, speed, wav}. Kokoro habla inglés
(americano y británico), español y japonés; Piper, ruso. Nada sale de la máquina.
Lo llama tools/gen-announcements.mjs con el Python de tools/.tts-venv (ver tools/setup-tts.py).
"""

import json
import shutil
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np
import soundfile as sf

MODELS = Path(__file__).resolve().parent / ".tts-venv" / "models"
# Idioma de espeak para cada idioma del juego (en japonés solo se usa como etiqueta: van fonemas)
ESPEAK_LANG = {"en": "en-us", "en-gb": "en-gb", "es": "es", "ja": "en-us"}
# Volumen común a todas las voces (RMS de lo que suena) y tope de pico
TARGET_RMS = 0.11
PEAK = 0.95


def normalize(samples: np.ndarray) -> np.ndarray:
    samples = np.asarray(samples, dtype=np.float32)
    voiced = samples[np.abs(samples) > 0.01]
    if voiced.size == 0:
        raise ValueError("la voz ha salido en silencio")
    gain = TARGET_RMS / float(np.sqrt(np.mean(voiced**2)))
    return samples * min(gain, PEAK / float(np.max(np.abs(samples))))


def espeak_data() -> str:
    """espeak-ng no abre rutas con letras no ASCII (p. ej. «Diseño»): sus datos se copian aparte."""
    import espeakng_loader

    target = Path(tempfile.gettempdir()) / "ultima-parada-espeak"
    if not str(target).isascii():
        sys.exit(f"La carpeta temporal tiene letras no ASCII: {target}")
    if not (target / "phontab").exists():
        shutil.copytree(espeakng_loader.get_data_path(), target, dirs_exist_ok=True)
    return str(target)


def main() -> None:
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    kokoro = None
    japanese = None
    piper = {}
    for n, job in enumerate(jobs, 1):
        if job["engine"] == "kokoro":
            if kokoro is None:
                import espeakng_loader
                from kokoro_onnx import EspeakConfig, Kokoro

                kokoro = Kokoro(
                    str(MODELS / "kokoro-v1.0.onnx"),
                    str(MODELS / "voices-v1.0.bin"),
                    espeak_config=EspeakConfig(
                        lib_path=espeakng_loader.get_library_path(), data_path=espeak_data()
                    ),
                )
            text, phonemes = job["text"], False
            if job["lang"] == "ja":
                if japanese is None:
                    from misaki import ja

                    japanese = ja.JAG2P()
                text, phonemes = japanese(text)[0], True
            samples, rate = kokoro.create(
                text,
                voice=job["voice"],
                speed=job["speed"],
                lang=ESPEAK_LANG[job["lang"]],
                is_phonemes=phonemes,
            )
            sf.write(job["wav"], normalize(samples), rate, subtype="PCM_16")
        else:
            from piper_tts import PiperVoice, SynthesisConfig

            voice = piper.get(job["voice"])
            if voice is None:
                voice = piper[job["voice"]] = PiperVoice.load(
                    str(MODELS / f"{job['voice']}.onnx"), espeak_data_dir=espeak_data()
                )
            with wave.open(job["wav"], "wb") as out:
                voice.synthesize_wav(
                    job["text"], out, syn_config=SynthesisConfig(length_scale=1 / job["speed"])
                )
            samples, rate = sf.read(job["wav"], dtype="float32")
            sf.write(job["wav"], normalize(samples), rate, subtype="PCM_16")
        if n % 50 == 0 or n == len(jobs):
            print(f"  {n}/{len(jobs)}", flush=True)


if __name__ == "__main__":
    main()
