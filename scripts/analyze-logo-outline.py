"""Analisa contornos candidatos do emblema para escolher o recorte correto.

Testa varios limiares de "quanto o pixel difere do rosa de fundo" e reporta,
para cada um: raio por angulo (min/med/max), fracao de solido, e continuidade.
"""
from PIL import Image, ImageFilter
import numpy as np

SRC = ("/home/noxer/.hermes/cache/documents/native-inputs/"
       "b2faa5cf4be4fd09c71a0eb03bce5dcd932ec18934f4724f9844ca4b437919c2/"
       "dashboard_20261228_013952_993c5144_app_1b4d30.png")

im = Image.open(SRC).convert("RGB")
a = np.asarray(im).astype(np.int32)
h, w, _ = a.shape
cx, cy = (w - 1) / 2, (h - 1) / 2
r_max = min(cx, cy) - 1

# cinza (percepcao) para separar rosa muito claro de rosa forte
lum = 0.299 * a[:, :, 0] + 0.587 * a[:, :, 1] + 0.114 * a[:, :, 2]

for sigma in (40, 56, 64, 72, 80):
    ring = np.concatenate([
        a[0:4, :, :].reshape(-1, 3), a[-4:, :, :].reshape(-1, 3),
        a[:, 0:4, :].reshape(-1, 3), a[:, -4:, :].reshape(-1, 3),
    ])
    bg = np.median(ring, axis=0)
    d = np.sqrt(((a - bg) ** 2).sum(axis=2))
    solid = d > sigma
    solid_img = Image.fromarray((solid * 255).astype(np.uint8), "L")
    solid_i = np.asarray(solid_img.filter(ImageFilter.GaussianBlur(1.5))) > 110

    radii = np.zeros(720)
    for i in range(720):
        th = np.radians(i * 0.5)
        rs = np.arange(int(r_max), 0, -1)
        xs = np.clip(np.round(cx + rs * np.cos(th)).astype(int), 0, w - 1)
        ys = np.clip(np.round(cy + rs * np.sin(th)).astype(int), 0, h - 1)
        idx = np.nonzero(solid_i[ys, xs])[0]
        radii[i] = rs[idx[0]] if idx.size else 0

    # suaviza o perfil para medir "tamanho dominante" x "picos"
    k = np.ones(31) / 31
    smooth = np.convolve(np.concatenate([radii[-15:], radii, radii[:15]]), k, "same")[15:-15]
    print(f"sigma={sigma:3d}  min={radii.min():5.0f} med={np.median(radii):5.0f} max={radii.max():5.0f} "
          f"| suave min={smooth.min():5.0f} med={np.median(smooth):5.0f} max={smooth.max():5.0f} "
          f"| solido={solid_i.mean()*100:5.1f}%")
    # quantos angulos tem salto brusco (>25px entre vizinhos) = fragmento solto
    jumps = int((np.abs(np.diff(radii)) > 25).sum())
    print(f"          saltos bruscos no perfil: {jumps}")
