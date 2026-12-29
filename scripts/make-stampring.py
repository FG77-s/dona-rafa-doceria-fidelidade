#!/usr/bin/env python3
"""
Gera a faixa de cinco selos da Google Wallet — um PNG por estado de progresso.

Por que seis arquivos estáticos em vez de gerar na hora:
o Google não aceita cinco imageModulesData (renderiza no máximo uma). A
alternativa aprovada é UMA imagem de largura total contendo os cinco círculos
já compostos. O progresso só tem seis estados (0..5), então seis PNGs resolvem
todos os casos — sem serviço de imagem, sem dependência nova, com cache do
próprio Google.

Saída: public/wallet/stampring-{0..5}-1032x812.png
Uso:   python3 scripts/make-stampring.py
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

# Fonte: a primeira que existir. DejaVu é o padrão em quase toda distro Linux.
FONT_CANDIDATES = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
]

# ---------------------------------------------------------------- dimensões

W, H = 1032, 812          # recomendado pelo Google para heroImage
SCALE = 2                 # desenha em 2x e reduz: bordas limpas
CW, CH = W * SCALE, H * SCALE

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "wallet"

# ---------------------------------------------------------------- paleta
# Mesma do cartão web: vinho profundo, rosé, crosta dourada.
BG_TOP = (140, 53, 84)
BG_MID = (111, 38, 68)
BG_BOT = (77, 23, 45)
SEAL_ON_A = (255, 217, 228)   # brilho interno
SEAL_ON_B = (232, 138, 168)
SEAL_ON_C = (196, 88, 123)
RING_ON = (255, 232, 238)
RING_OFF = (255, 245, 247)
FROST = (255, 245, 247)


def lerp(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vertical_gradient(w: int, h: int) -> Image.Image:
    """Fundo vinho em três paradas, com brilho rosé no canto superior direito."""
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        if t < 0.5:
            base = lerp(BG_TOP, BG_MID, t / 0.5)
        else:
            base = lerp(BG_MID, BG_BOT, (t - 0.5) / 0.5)
        for x in range(0, w, 1):
            px[x, y] = base
    # brilho radial no canto superior direito
    glow = Image.new("L", (w, h), 0)
    gd = ImageDraw.Draw(glow)
    cx, cy, r = w * 0.88, h * 0.02, w * 0.55
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(w * 0.09))
    tint = Image.new("RGB", (w, h), (224, 164, 188))
    return Image.composite(tint, img, glow).point(lambda v: v)


def mix(base: Image.Image, layer: Image.Image, alpha: Image.Image) -> Image.Image:
    return Image.composite(layer, base, alpha)


def draw_slice(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, color) -> None:
    """Fatia de bolo vista de frente, com base larga e ponta fina.

    A chave para ler como bolo e nao como "pessoa": o corpo tem de ser um
    trapezio nitido (base muito mais larga que o topo), com crosta em faixa
    horizontal e cereja deslocada acima da ponta.
    """
    base_y = cy + r * 0.44
    top_y = cy - r * 0.30
    half_base = r * 0.46
    half_top = r * 0.09

    # corpo (trapezio)
    d.polygon(
        [
            (cx - half_top, top_y),
            (cx + half_top, top_y),
            (cx + half_base, base_y),
            (cx - half_base, base_y),
        ],
        fill=color,
    )
    # crosta: faixa espessa na base, em tom escuro — o "corte" do bolo
    crust_y = base_y - r * 0.19
    # crosta em rosé profundo (não cinza): fica dentro da paleta do cartão
    darker = (140, 45, 74, color[3] if len(color) > 3 else 255)
    d.polygon(
        [
            (cx - half_base * 0.86, crust_y),
            (cx + half_base * 0.86, crust_y),
            (cx + half_base, base_y),
            (cx - half_base, base_y),
        ],
        fill=darker,
    )
    # recheio: linha fina clara separando a massa da crosta
    d.line(
        [(cx - half_base * 0.86, crust_y), (cx + half_base * 0.86, crust_y)],
        fill=color,
        width=max(2, int(r * 0.05)),
    )
    # cereja pousada na ponta, sem cabinho (cabinho lê como "chapeu")
    d.ellipse(
        [cx - r * 0.10, top_y - r * 0.235, cx + r * 0.10, top_y - r * 0.045],
        fill=color,
    )


def seal_on(size: float) -> Image.Image:
    """Selo marcado: círculo em degradê rosé, aro claro e fatia em relevo."""
    s = int(round(size))
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    # corpo com degradê radial
    body = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    bd = ImageDraw.Draw(body)
    for i in range(s // 2, 0, -1):
        t = i / (s / 2)
        if t > 0.55:
            c = lerp(SEAL_ON_C, SEAL_ON_B, (1 - t) / 0.45)
        else:
            c = lerp(SEAL_ON_B, SEAL_ON_A, (0.55 - t) / 0.55)
        bd.ellipse([s / 2 - i, s / 2 - i, s / 2 + i, s / 2 + i], fill=c + (255,))
    # sombra de contato (halo escuro por fora)
    halo = Image.new("RGBA", (s + 12, s + 12), (0, 0, 0, 0))
    ImageDraw.Draw(halo).ellipse([7, 7, s + 5, s + 5], fill=(60, 15, 30, 110))
    halo = halo.filter(ImageFilter.GaussianBlur(4))
    out = Image.new("RGBA", (s + 12, s + 12), (0, 0, 0, 0))
    out.alpha_composite(halo)
    out.alpha_composite(body, (6, 6))

    # fatia em relevo
    d = ImageDraw.Draw(out)
    draw_slice(d, (s + 12) / 2, (s + 12) / 2 - 2, s * 0.44, FROST + (238,))

    # aro claro
    ImageDraw.Draw(out).ellipse(
        [6.5, 6.5, s + 5.5, s + 5.5], outline=RING_ON + (235,), width=max(2, SCALE * 2)
    )
    return out


def seal_off(size: float) -> Image.Image:
    """Selo vazio: anel tracejado translúcido sobre o vinho."""
    s = int(round(size))
    pad = 12
    out = Image.new("RGBA", (s + pad, s + pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    box = [pad / 2, pad / 2, s + pad / 2, s + pad / 2]
    d.ellipse(box, fill=(255, 245, 247, 20))

    # tracejado: arcos alternados
    cx = cy = (s + pad) / 2
    r = s / 2
    dashes = 16
    for i in range(dashes):
        if i % 2:
            continue
        a0 = (360 / dashes) * i
        a1 = a0 + (360 / dashes) * 0.9
        d.arc(
            [cx - r, cy - r, cx + r, cy + r],
            start=a0,
            end=a1,
            fill=RING_OFF + (150,),
            width=max(2, SCALE * 2),
        )
    return out


def build(stamps: int) -> Image.Image:
    base = vertical_gradient(CW, CH).convert("RGBA")

    # título discreto no topo
    d = ImageDraw.Draw(base)
    title_font = ImageFont.truetype(FONT_CANDIDATES[0], int(CW * 0.024))
    d.text(
        (CW / 2, CH * 0.115),
        "SELOS · DONA RAFA",
        font=title_font,
        fill=(255, 240, 244, 165),
        anchor="mm",
    )

    # cinco selos em linha, centralizados.
    # `art` inclui padding (12px lógicos) por causa do halo de sombra; o passo
    # precisa somar esse padding, senão os círculos se sobrepõem e os das pontas
    # sangram pela moldura.
    n = 5
    dia = CW * 0.115   # ja em px de trabalho (2x)
    # Mede a arte de verdade em vez de adivinhar o padding — as duas funções de
    # selo embutem halo, e supor a largura fazia os das pontas sangrar da moldura.
    probe = seal_on(dia)
    art_w, art_h = probe.width, probe.height
    gap = max(CW * 0.028, CW * 0.018)
    total = n * art_w + (n - 1) * gap
    assert total <= CW * 0.94, f"faixa larga demais: {total:.0f} > {CW * 0.94:.0f}"
    x_left = (CW - total) / 2
    cy = CH * 0.455

    for i in range(n):
        art = probe if i < stamps else seal_off(dia)
        x = x_left + i * (art_w + gap)
        base.alpha_composite(art, (round(x), round(cy - art_h / 2)))

    # contador
    d = ImageDraw.Draw(base)
    font = ImageFont.truetype(FONT_CANDIDATES[0], int(CW * 0.062))
    d.text(
        (CW / 2, CH * 0.755),
        f"{stamps} de {n}",
        font=font,
        fill=(255, 248, 250, 255),
        anchor="mm",
        stroke_width=2,
        stroke_fill=(90, 20, 45, 90),
    )

    # reflexo diagonal de laminação, igual ao cartão web
    shine = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shine)
    sd.polygon(
        [
            (CW * 0.16, CH),
            (CW * 0.44, CH),
            (CW * 0.70, 0),
            (CW * 0.42, 0),
        ],
        fill=(255, 255, 255, 16),
    )
    shine = shine.filter(ImageFilter.GaussianBlur(CW * 0.02))
    base.alpha_composite(shine)

    return base.convert("RGB").resize((W, H), Image.LANCZOS)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for s in range(6):
        path = OUT_DIR / f"stampring-{s}-1032x812.png"
        build(s).save(path, optimize=True)
        print(f"{path.name}  {path.stat().st_size / 1024:.1f} kB")


if __name__ == "__main__":
    main()
