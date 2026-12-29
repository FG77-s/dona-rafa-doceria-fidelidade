import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Link, useParams } from 'react-router-dom';
import AppBackdrop from '../components/AppBackdrop';
import LoyaltyCard from '../components/LoyaltyCard';
import { fetchCardByToken, type PublicCard } from '../lib/api';

/**
 * Página do cartão fidelidade, alcançável por link: `/c/<qr_token>`.
 *
 * É o destino do botão "Ver meu cartão" dentro da Google Wallet e do atalho
 * "Meu cartão" no cadastro. O QR token funciona como credencial do cliente —
 * mesmo modelo de um cartão físico: quem tem o cartão, vê o cartão.
 * Caminho real (BrowserRouter), não hash: o app da Wallet abre links externos
 * como URL de verdade e fragmentos `#` se perdem no caminho.
 */
export default function CardPage() {
  const { token = '' } = useParams();
  const [card, setCard] = useState<PublicCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const shareUrl = `${window.location.origin}/c/${token}`;

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);

    fetchCardByToken(token)
      .then((found) => {
        if (!alive) return;
        setCard(found);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Não foi possível carregar o cartão.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [token, reloadKey]);

  useEffect(() => {
    if (!card) return;
    let alive = true;
    QRCode.toDataURL(card.qr_token, { errorCorrectionLevel: 'M', margin: 4, width: 512 })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {
        if (alive) setQr(null);
      });
    return () => {
      alive = false;
    };
  }, [card]);

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }, [shareUrl]);

  const stamps = card?.stamps ?? 0;
  const required = card?.stamps_required || 5;
  const cycleClosed = required > 0 && stamps === 0 && (card?.cycles_completed ?? 0) > 0;

  return (
    <>
      <AppBackdrop />
      <div className="page">
        <main className="shell">
          <header className="brand">
            <span className="eyebrow">Doceria</span>
            <h1>Meu cartão fidelidade</h1>
            <p>
              {card
                ? `Olá, ${card.first_name}. Cada compra vale um selo.`
                : 'Seu cartão da Dona Rafa'}
            </p>
          </header>

          {loading && (
            <div className="card">
              <p className="muted">Carregando seu cartão…</p>
            </div>
          )}

          {!loading && error && (
            <div className="card">
              <h2>Não conseguimos abrir o cartão</h2>
              <p className="sub">{error}</p>
              <button className="btn" type="button" onClick={() => setReloadKey((k) => k + 1)}>
                Tentar de novo
              </button>
            </div>
          )}

          {!loading && !error && !card && (
            <div className="card">
              <h2>Cartão não encontrado</h2>
              <p className="sub">
                O link pode ter sido copiado incompleto. Se você ainda não tem cartão, faça seu
                cadastro em menos de um minuto.
              </p>
              <Link className="btn" to="/">
                Quero meu cartão
              </Link>
            </div>
          )}

          {!loading && !error && card && card.status !== 'active' && (
            <div className="card">
              <h2>Cartão inativo</h2>
              <p className="sub">
                Este cartão não está ativo. Fale com a equipe da doceria no balcão para
                reativar.
              </p>
            </div>
          )}

          {!loading && !error && card && card.status === 'active' && (
            <>
              {cycleClosed && (
                <div className="cycle-banner">
                  <span className="badge" aria-hidden="true">
                    ✓
                  </span>
                  <span>
                    <strong>Você completou os {required} selos!</strong>
                    Mostre este cartão no balcão para retirar seu prêmio.
                  </span>
                </div>
              )}

              <LoyaltyCard
                customerName={card.first_name}
                cardNumber={card.card_number}
                stamps={stamps}
                required={required}
                cyclesCompleted={card.cycles_completed}
                animate
              />

              <p className="stamp-caption">
                <strong>
                  {stamps} de {required}
                </strong>{' '}
                selos · faltam {Math.max(0, required - stamps)} para o próximo prêmio
              </p>

              <div className="card" style={{ marginTop: '1.25rem' }}>
                <h2>Seu QR code</h2>
                <p className="sub">
                  Mostre este código no caixa para ganhar o selo da compra. Ele também funciona
                  sem a Google Wallet.
                </p>
                <div className="qr-box">
                  {qr ? (
                    <img src={qr} alt={`QR code do cartão ${card.card_number}`} />
                  ) : (
                    <p className="muted">Gerando QR code…</p>
                  )}
                </div>

                <button className="btn" type="button" onClick={copyLink}>
                  {copied ? 'Link copiado!' : 'Salvar link do meu cartão'}
                </button>
              </div>

              <p className="muted" style={{ textAlign: 'center', fontSize: '0.78rem' }}>
                Guarde este link. Ele abre seu cartão atualizado a qualquer momento.
              </p>
            </>
          )}
        </main>
      </div>
    </>
  );
}
