"""Prepara las voces de la megafonía en tools/.tts-venv (una sola vez): `npm run setup:tts`.

Crea el entorno de Python, instala las versiones de tts-requirements.txt y descarga los modelos,
comprobando su huella. Son unos 600 MB; no van al repositorio. Las voces corren en local.

Licencias: Kokoro-82M (Apache 2.0); Piper `ru_RU-dmitri-medium` (datos CC0). El paquete
`piper-tts` es GPL-3.0: se usa solo para generar los clips, no forma parte del juego.
"""

import hashlib
import subprocess
import sys
import urllib.request
import venv
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
VENV = TOOLS / ".tts-venv"
MODELS = VENV / "models"
KOKORO = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0"
PIPER = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/dmitri/medium"
FILES = {
    "kokoro-v1.0.onnx": (KOKORO, "7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5"),
    "voices-v1.0.bin": (KOKORO, "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"),
    "ru_RU-dmitri-medium.onnx": (PIPER, "9ed9941bac7373f2ec1be36627e0e71a349a59ca5522d4363fd50701db05193a"),
    "ru_RU-dmitri-medium.onnx.json": (PIPER, "c3741c9c1558fc38e902fd80d39155c32a7d019d7d17e3a43eac66b7bd3fbe09"),
}


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    python = VENV / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not python.exists():
        venv.create(VENV, with_pip=True)
    subprocess.run(
        [str(python), "-m", "pip", "install", "-r", str(TOOLS / "tts-requirements.txt")], check=True
    )
    MODELS.mkdir(exist_ok=True)
    for name, (base, expected) in FILES.items():
        path = MODELS / name
        if not path.exists():
            print(f"Descargando {name}…", flush=True)
            part = path.with_name(name + ".part")
            urllib.request.urlretrieve(f"{base}/{name}", part)
            part.replace(path)
        if digest(path) != expected:
            sys.exit(f"{name}: la huella no coincide. Bórralo y vuelve a ejecutar.")
    print("Voces listas. Ahora: npm run audio:pa")


if __name__ == "__main__":
    main()
