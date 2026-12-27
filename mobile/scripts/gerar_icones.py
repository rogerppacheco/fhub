"""Gera ícones e splash do shell Android a partir da marca do Fhub."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parents[1]
RES = RAIZ / "android" / "app" / "src" / "main" / "res"
FUNDO = (79, 70, 229, 255)
FUNDO_SPLASH = (248, 250, 252, 255)
BRANCO = (255, 255, 255, 255)

MIPMAP = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}

SPLASH = {
    "drawable/splash.png": (480, 320),
    "drawable-land-mdpi/splash.png": (480, 320),
    "drawable-land-hdpi/splash.png": (800, 480),
    "drawable-land-xhdpi/splash.png": (1280, 720),
    "drawable-land-xxhdpi/splash.png": (1600, 960),
    "drawable-land-xxxhdpi/splash.png": (1920, 1280),
    "drawable-port-mdpi/splash.png": (320, 480),
    "drawable-port-hdpi/splash.png": (480, 800),
    "drawable-port-xhdpi/splash.png": (720, 1280),
    "drawable-port-xxhdpi/splash.png": (960, 1600),
    "drawable-port-xxxhdpi/splash.png": (1280, 1920),
}


def desenhar_marca(tamanho: int, fundo: tuple[int, int, int, int] | None) -> Image.Image:
    img = Image.new("RGBA", (tamanho, tamanho), fundo or (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    margem = tamanho * 0.28
    espessura = max(2, int(tamanho * 0.11))
    x0 = margem
    y0 = margem * 0.85
    y1 = tamanho - margem * 0.85
    x1 = tamanho - margem
    meio = tamanho * 0.52
    draw.line((x0, y0, x0, y1), fill=BRANCO, width=espessura)
    draw.line((x0, y0, x1, y0), fill=BRANCO, width=espessura)
    draw.line((x0, meio, x1 * 0.86, meio), fill=BRANCO, width=espessura)
    return img


def icone_quadrado(tamanho: int) -> Image.Image:
    img = Image.new("RGBA", (tamanho, tamanho), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    raio = int(tamanho * 0.22)
    draw.rounded_rectangle((0, 0, tamanho - 1, tamanho - 1), radius=raio, fill=FUNDO)
    marca = desenhar_marca(tamanho, None)
    img.alpha_composite(marca)
    return img


def icone_redondo(tamanho: int) -> Image.Image:
    img = Image.new("RGBA", (tamanho, tamanho), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse((0, 0, tamanho - 1, tamanho - 1), fill=FUNDO)
    marca = desenhar_marca(tamanho, None)
    img.alpha_composite(marca)
    return img


def main() -> None:
    for pasta, (lado, frente) in MIPMAP.items():
        destino = RES / pasta
        destino.mkdir(parents=True, exist_ok=True)
        icone_quadrado(lado).save(destino / "ic_launcher.png")
        icone_redondo(lado).save(destino / "ic_launcher_round.png")
        desenhar_marca(frente, None).save(destino / "ic_launcher_foreground.png")

    for relativo, (largura, altura) in SPLASH.items():
        tela = Image.new("RGBA", (largura, altura), FUNDO_SPLASH)
        lado = int(min(largura, altura) * 0.28)
        marca = icone_quadrado(lado)
        tela.alpha_composite(marca, ((largura - lado) // 2, (altura - lado) // 2))
        caminho = RES / relativo
        caminho.parent.mkdir(parents=True, exist_ok=True)
        tela.convert("RGB").save(caminho)


if __name__ == "__main__":
    main()
