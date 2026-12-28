import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Painel do balcão.
 *
 * Exibe um QR Code universal (fixo) com o link do formulário de cadastro.
 * O cliente escaneia com a câmera, o formulário abre no navegador do celular,
 * e ao concluir o cartão é adicionado à Google Wallet.
 *
 * Por que o QR aponta para um link e não carrega dados: o cliente novo não tem
 * nenhum identificador ainda — o QR precisa apenas entregar o formulário. O
 * token gerado no final do cadastro é o QR pessoal dele.
 */

/** Destino do cadastro. Configurável por VITE_REGISTER_URL (útil para domínio próprio). */
const REGISTER_URL =
  import.meta.env.VITE_REGISTER_URL?.trim() || 'https://proj-dona-rafa.vercel.app/';

export default function CounterPage() {
  const [png, setPng] = useState<string | null>(null);
  const [svg, setSvg] = useState<string | null>(null);

  const url = useMemo(() => REGISTER_URL, []);

  useEffect(() => {
    const options = { errorCorrectionLevel: 'H' as const, margin: 2, width: 720 };

    QRCode.toDataURL(url, options)
      .then(setPng)
      .catch(() => setPng(null));

    QRCode.toString(url, { ...options, type: 'svg' })
      .then(setSvg)
      .catch(() => setSvg(null));
  }, [url]);

  return (
    <div className="page">
      <div className="shell">
        <div className="brand">
          <h1>Dona Rafa Doceria</h1>
          <p>Escaneie e receba seu cartão de fidelidade</p>
        </div>

        <div className="card center">
          <h2>Use a câmera do celular</h2>
          <p className="sub">Aponte para o código. A ficha abre direto no seu celular.</p>

          <div className="qr-box" style={{ marginTop: '1rem' }}>
            {png ? (
              <img src={png} alt="QR Code para abrir o cadastro do cartão fidelidade" />
            ) : (
              <p className="muted">Gerando QR Code…</p>
            )}
          </div>

          <p className="muted" style={{ marginTop: '1rem', wordBreak: 'break-all' }}>
            {url}
          </p>

          <div className="cron-row" style={{ marginTop: '1.25rem' }}>
            {png && (
              <a className="btn ghost" href={png} download="qr-fidelidade-dona-rafa.png">
                Baixar QR em PNG
              </a>
            )}
            {svg && (
              <a
                className="btn ghost"
                href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
                download="qr-fidelidade-dona-rafa.svg"
              >
                Baixar QR em SVG (impressão)
              </a>
            )}
          </div>
        </div>

        <div className="top-links">
          <a href="#/admin">Área do administrador</a>
        </div>
      </div>
    </div>
  );
}
