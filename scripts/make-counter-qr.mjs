/**
 * Gera o QR Code do balcão (qr-cadastro-balcao.png).
 *
 * Uso:
 *   node scripts/make-counter-qr.mjs                     # usa VITE_REGISTER_URL do .env
 *   node scripts/make-counter-qr.mjs https://exemplo.com # usa a URL passada
 *
 * Saída: qr-cadastro-balcao.png (1024px, margem 4 = quiet zone folgada)
 * Depois de gerar, decodifica o PNG com jsqr para provar que é legível.
 */
import QRCode from 'qrcode';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'qr-cadastro-balcao.png');

function envUrl() {
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf8');
    const m = env.match(/^VITE_REGISTER_URL=(.+)$/m);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

const url = process.argv[2] || envUrl();

if (!url) {
  console.error('Nenhuma URL encontrada. Passe como argumento ou defina VITE_REGISTER_URL no .env.');
  process.exit(1);
}

await QRCode.toFile(OUT, url, {
  errorCorrectionLevel: 'H', // 30% de tolerância — resiste a sujeira/brilho no balcão
  type: 'png',
  margin: 4,                 // ISO/IEC 18004 pede >= 4 módulos de quiet zone
  width: 1024,               // grande o bastante para câmera de celular a 30cm
  color: { dark: '#2b1420', light: '#ffffff' },
});

// ---- validação: decodifica o próprio PNG gerado ----
const png = PNG.sync.read(readFileSync(OUT));
const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);

console.log(`arquivo : ${OUT}`);
console.log(`url     : ${url}`);
console.log(`tamanho : ${png.width}x${png.height}`);
if (!decoded) {
  console.error('FALHA: o QR gerado não decodificou. Não use este arquivo.');
  process.exit(2);
}
console.log(`decode  : ${decoded.data}`);
console.log(decoded.data === url ? 'OK: QR legível e aponta para a URL correta.' : 'AVISO: decode diferente da URL de entrada.');
