"""Corta o logo Dona Rafa em PNG transparente (Google Wallet). Baixa memoria.

O emblema e um medalhao sobre fundo rosa com glow. Estrategia:
  1. rosa de fundo = mediana do anel externo de 8px;
  2. nao-fundo = distancia de cor > THR fora da faixa glow claro;
  3. varredura radial em 1440 angulos (em chunks) -> contorno;
  4. build da mascara em blocos de linhas (nada de meshgrid gigante = OOM);
  5. cor de borda = media do miolo p/ matar franja;
  6. exporta logo-660/1320 + hero + banner.

Uso: .venv-img/bin/python scripts/make-wallet-logo.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC = Path("/home/noxer/.hermes/cache/documents/native-inputs/"
           "b2faa5cf4be4fd09c71a0eb03bce5dcd932ec18934f4724f9844ca4b437919c2/"
           "dashboard_20261228_013952_993c5144_app_1b4d30.png")
OUT = Path(__file__).resolve().parent.parent / "public" / "wallet"
SIZE = 660
SS = 4
THR = 42.0
ERODE = 0.9
N = 1440


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    a = np.asarray(src).astype(np.float32)
    h, w, _ = a.shape

    # --- fundo rosa (mediana anel externo) ---
    ring = np.concatenate([
        a[0:8].reshape(-1, 3), a[-8:].reshape(-1, 3),
        a[:, 0:8].reshape(-1, 3), a[:, -8:].reshape(-1, 3),
    ])
    bg = np.median(ring, axis=0)

    # --- mascara de nao-fundo ---
    r_, g_, b_ = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    dist = np.sqrt(((a - bg) ** 2).sum(axis=2))
    lum = 0.299 * r_ + 0.587 * g_ + 0.114 * b_
    glow = (lum > 230) & (b_ > 198)
    fg = (dist > THR) & ~glow
    fg_img = Image.fromarray((fg * 255).astype(np.uint8), "L").filter(ImageFilter.MaxFilter(3))
    fg = np.asarray(fg_img) > 127

    # --- contorno radial por angulo, em chunks (memoria = CH x rmax) ---
    cx, cy = (w - 1) / 2, (h - 1) / 2
    th = np.radians(np.arange(N) * (360 / N))
    rmax = int(min(cx, cy)) - 1
    rs = np.arange(rmax, 0, -1)
    radii = np.zeros(N)
    CH = 64
    for s in range(0, N, CH):
        e = min(s + CH, N)
        t = th[s:e]
        xs = np.clip(np.round(cx + np.outer(np.cos(t), rs)).astype(int), 0, w - 1)
        ys = np.clip(np.round(cy + np.outer(np.sin(t), rs)).astype(int), 0, h - 1)
        vals = fg[ys, xs]
        has = vals.any(axis=1)
        first = vals.argmax(axis=1)
        radii[s:e] = np.where(has, rs[first], 0)
    del a, fg, xs, ys, vals, dist, lum, glow, r_, g_, b_

    # suaviza o perfil (media moveil k=31)
    k = 31
    pad = np.concatenate([radii[-k:], radii, radii[:k]])
    smooth = np.convolve(pad, np.ones(k) / k, "same")[k:-k]
    print(f"fundo {tuple(int(v) for v in bg)}")
    print(f"raio bruto min={radii.min():.0f} med={np.median(radii):.0f} max={radii.max():.0f}")
    print(f"raio suave min={smooth.min():.0f} med={np.median(smooth):.0f} max={smooth.max():.0f}")

    # --- box de recorte ---
    pad_px = 8
    rmax_u = float(smooth.max()) + pad_px
    side = int(round(2 * rmax_u))
    x0 = int(round(cx - side / 2))
    y0 = int(round(cy - side / 2))
    x1 = x0 + side
    y1 = y0 + side
    big = src.crop((x0, y0, x1, y1)).resize((side * SS, side * SS), Image.LANCZOS)
    arr = np.asarray(big).astype(np.float32)
    del big
    Hbig, Wbig = arr.shape[:2]

    # --- mascara radial em blocos de linhas (memoria = L x Wbig) ---
    ang_big = np.zeros((Hbig, Wbig), dtype=np.float32)
    rr_big = np.zeros_like(ang_big)
    xa = (np.arange(Wbig) + 0.5) / SS + x0 - cx   # deslocamento x global
    L = 512
    for yl in range(0, Hbig, L):
        ye = min(yl + L, Hbig)
        dy = (np.arange(yl, ye)[:, None] + 0.5) / SS + y0 - cy
        dx = xa[None, :]
        rr_big[yl:ye] = np.sqrt(dx * dx + dy * dy)
        ang_big[yl:ye] = (np.degrees(np.arctan2(dy, dx)) % 360) / (360 / N)

    # interpolar limite radial por coluna
    i0 = np.floor(ang_big).astype(np.int32) % N
    i1 = (i0 + 1) % N
    t = ang_big - np.floor(ang_big)
    lim = smooth[i0] * (1 - t) + smooth[i1] * t - ERODE
    alpha = np.clip(lim - rr_big + 0.5, 0.0, 1.0)
    del rr_big, ang_big, i0, i1, t, lim

    # --- cor de borda puxada do miolo (por canal, sem filtro gigante enum) ---
    band = (alpha > 0.02) & (alpha < 0.999)
    core = (alpha >= 0.999).astype(np.float32)
    ksum = np.asarray(Image.fromarray((core * 255).astype(np.uint8), "L")
                      .filter(ImageFilter.GaussianBlur(3.0))).astype(np.float32) / 255.0
    for c in range(3):
        ch = np.where(core > 0, arr[:, :, c], 0.0)
        blur = np.asarray(Image.fromarray(np.clip(ch, 0, 255).astype(np.uint8), "L")
                          .filter(ImageFilter.GaussianBlur(3.0))).astype(np.float32)
        inner = np.divide(blur, np.maximum(ksum, 1e-4), out=arr[:, :, c].copy(),
                          where=ksum > 0.02)
        arr[:, :, c] = np.where(band, inner, arr[:, :, c])
    del core, ksum, ch, blur, inner, band

    rgba = np.dstack([np.clip(arr, 0, 255), alpha * 255]).astype(np.uint8)
    cut = Image.fromarray(rgba, "RGBA")
    del arr, rgba, alpha

    logo = cut.resize((SIZE, SIZE), Image.LANCZOS)
    logo.save(OUT / "logo-660.png", optimize=True)
    cut.resize((SIZE * 2, SIZE * 2), Image.LANCZOS).save(OUT / "logo-1320.png", optimize=True)

    rgb_bg = tuple(int(v) for v in bg)
    hero = Image.new("RGB", (1800, 600), rgb_bg)
    em = cut.resize((520, 520), Image.LANCZOS)
    hero.paste(em, (80, 40), em)
    hero.save(OUT / "hero-1800x600.png", optimize=True)

    ban = Image.new("RGB", (1032, 336), rgb_bg)
    be = cut.resize((288, 288), Image.LANCZOS)
    ban.paste(be, (24, 24), be)
    ban.save(OUT / "banner-1032x336.png", optimize=True)

    al = np.asarray(logo)[:, :, 3]
    print(f"logo-660.png {logo.size} {logo.mode} {(OUT/'logo-660.png').stat().st_size:,} bytes")
    print(f"alpha min {al.min()} max {al.max()} | cantos {al[0,0]} {al[-1,0]} {al[0,-1]} {al[-1,-1]}")
    print(f"parcial {int(((al>0)&(al<255)).sum())} px | opaco {int((al==255).sum())} | vazio {int((al==0).sum())}")


if __name__ == "__main__":
    main()