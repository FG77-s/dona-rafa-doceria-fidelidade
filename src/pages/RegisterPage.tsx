import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ApiError,
  issueWalletPass,
  registerCustomer,
  type RegisteredCard,
} from '../lib/api';
import StampStrip from '../components/StampStrip';
import { supabaseConfigured } from '../lib/supabase';
import {
  maskCep,
  maskCpf,
  maskPhone,
  validateRegistration,
  type RegistrationErrors,
  type RegistrationFields,
} from '../lib/validation';

const EMPTY: RegistrationFields = {
  fullName: '',
  cpf: '',
  email: '',
  phone: '',
  cep: '',
  consent: false,
};

type FieldName = keyof RegistrationFields;

export default function RegisterPage() {
  const [fields, setFields] = useState<RegistrationFields>(EMPTY);
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [card, setCard] = useState<RegisteredCard | null>(null);

  function update<K extends FieldName>(key: K, value: RegistrationFields[K]) {
    const next = { ...fields, [key]: value };
    setFields(next);
    if (touched[key]) {
      setErrors(validateRegistration(next));
    }
  }

  function blur(key: FieldName) {
    setTouched((prev) => ({ ...prev, [key]: true }));
    setErrors(validateRegistration(fields));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setApiError(null);
    const validation = validateRegistration(fields);
    setErrors(validation);
    setTouched({ fullName: true, cpf: true, email: true, phone: true, cep: true, consent: true });
    if (Object.keys(validation).length > 0) return;

    setSubmitting(true);
    try {
      const result = await registerCustomer(fields);
      setCard(result);
    } catch (error) {
      if (error instanceof ApiError) setApiError(error.message);
      else setApiError('Não foi possível concluir o cadastro. Verifique sua conexão e tente novamente.');
    } finally {
      setSubmitting(false);
    }
  }

  if (card)
    return (
      <SuccessView
        card={card}
        onNew={() => {
          setCard(null);
          setFields(EMPTY);
          setTouched({});
          setErrors({});
        }}
      />
    );

  return (
    <div className="page">
      <div className="shell">
        <div className="brand">
          <h1>Dona Rafa Doceria</h1>
          <p>Seu cartão de fidelidade digital</p>
        </div>

        <form className="card" onSubmit={handleSubmit} noValidate>
          <h2>Faça seu cadastro</h2>
          <p className="sub">Leva menos de um minuto. Você recebe seu cartão com QR Code na hora.</p>

          {!supabaseConfigured && (
            <div className="alert">Supabase não configurado no .env — o envio ficará indisponível.</div>
          )}
          {apiError && (
            <div className="alert" role="alert">
              {apiError}
            </div>
          )}

          <Field label="Nome completo" error={touched.fullName ? errors.fullName : undefined}>
            <input
              type="text"
              name="fullName"
              autoComplete="name"
              placeholder="Maria da Silva"
              value={fields.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              onBlur={() => blur('fullName')}
              aria-invalid={Boolean(touched.fullName && errors.fullName)}
            />
          </Field>

          <Field label="CPF" error={touched.cpf ? errors.cpf : undefined}>
            <input
              type="text"
              name="cpf"
              inputMode="numeric"
              placeholder="000.000.000-00"
              value={fields.cpf}
              onChange={(e) => update('cpf', maskCpf(e.target.value))}
              onBlur={() => blur('cpf')}
              aria-invalid={Boolean(touched.cpf && errors.cpf)}
            />
          </Field>

          <Field label="E-mail" error={touched.email ? errors.email : undefined}>
            <input
              type="email"
              name="email"
              autoComplete="email"
              placeholder="voce@email.com"
              value={fields.email}
              onChange={(e) => update('email', e.target.value)}
              onBlur={() => blur('email')}
              aria-invalid={Boolean(touched.email && errors.email)}
            />
          </Field>

          <Field label="Celular" error={touched.phone ? errors.phone : undefined}>
            <input
              type="tel"
              name="phone"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="(11) 98765-4321"
              value={fields.phone}
              onChange={(e) => update('phone', maskPhone(e.target.value))}
              onBlur={() => blur('phone')}
              aria-invalid={Boolean(touched.phone && errors.phone)}
            />
          </Field>

          <Field label="CEP" error={touched.cep ? errors.cep : undefined}>
            <input
              type="text"
              name="cep"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              value={fields.cep}
              onChange={(e) => update('cep', maskCep(e.target.value))}
              onBlur={() => blur('cep')}
              aria-invalid={Boolean(touched.cep && errors.cep)}
            />
          </Field>

          <label className="consent">
            <input
              type="checkbox"
              name="consent"
              checked={fields.consent}
              onChange={(e) => {
                update('consent', e.target.checked);
                if (touched.consent)
                  setErrors(validateRegistration({ ...fields, consent: e.target.checked }));
              }}
              onBlur={() => blur('consent')}
            />
            <span>
              Autorizo o uso dos meus dados para o programa de fidelidade da Dona Rafa Doceria, conforme a
              LGPD.
            </span>
          </label>
          {touched.consent && errors.consent && (
            <p className="field-error" role="alert">
              {errors.consent}
            </p>
          )}

          <button className="btn" type="submit" disabled={submitting || !supabaseConfigured}>
            {submitting ? 'Criando seu cartão…' : 'Gerar meu cartão fidelidade'}
          </button>
        </form>

        <div className="top-links">
          <a href="#/admin">Área do administrador</a>
        </div>
      </div>
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className={`field${error ? ' invalid' : ''}`}>
      <label>{label}</label>
      {children}
      {error && (
        <p className="field-error" role="alert">
          <span aria-hidden="true">✕</span>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

type WalletState =
  | { phase: 'idle' }
  | { phase: 'issuing' }
  | { phase: 'ready'; saveUrl: string }
  | { phase: 'unavailable'; message: string };

function SuccessView({ card, onNew }: { card: RegisteredCard; onNew: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [wallet, setWallet] = useState<WalletState>({ phase: 'idle' });

  useEffect(() => {
    QRCode.toDataURL(card.qr_token, { errorCorrectionLevel: 'M', margin: 4, width: 512 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [card.qr_token]);

  // Emite o JWT `savetowallet` no servidor assim que o cadastro conclui.
  // A URL devolvida é a página de confirmação do Google — abrir é o passo final.
  useEffect(() => {
    let alive = true;
    setWallet({ phase: 'issuing' });

    issueWalletPass({ customerId: card.customer_id, platform: 'google' })
      .then((result) => {
        if (!alive) return;
        if (result.status === 'issued' && result.save_url) {
          setWallet({ phase: 'ready', saveUrl: result.save_url });
        } else {
          setWallet({ phase: 'unavailable', message: result.message });
        }
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const message =
          error instanceof ApiError
            ? error.message
            : 'Não foi possível preparar a adição à Google Wallet.';
        setWallet({ phase: 'unavailable', message });
      });

    return () => {
      alive = false;
    };
  }, [card.customer_id]);

  function addToWallet() {
    if (wallet.phase !== 'ready') return;
    // Navegação de primeiro nível: dentro do WebView do Android o Google
    // intercepta pay.google.com e entrega o cartão ao app Google Wallet.
    window.location.href = wallet.saveUrl;
  }

  return (
    <div className="page">
      <div className="shell">
        <div className="brand">
          <h1>Dona Rafa Doceria</h1>
          <p>Cadastro concluído!</p>
        </div>

        {/* Cartão no formato de cartão de pagamento — mesma proporção dos
            cartões de crédito (ISO/IEC 7810 ID-1), com chip e número. */}
        <div className="pay-card">
          <div className="pay-card-top">
            <div className="pay-card-brand">
              Dona Rafa Doceria
              <small>Cartão fidelidade</small>
            </div>
            <div className="pay-card-chip" aria-hidden="true" />
          </div>

          <div className="pay-card-name">{card.customer_name || 'Cliente'}</div>

          <div className="pay-card-bottom">
            <div className="pay-card-number">
              <small>Número do cartão</small>
              {card.card_number}
            </div>
            <div className="pay-card-points">
              <strong>{card.points_balance}</strong>
              <span>pontos</span>
            </div>
          </div>
        </div>

        <div className="card">
          <h2>Seus selos</h2>
          <p className="sub">
            A cada compra o caixa marca um selo. Com 5, o prêmio é seu — e o cartão recomeça.
          </p>

          <StampStrip stamps={card.stamps ?? 0} required={5} size="lg" />
        </div>

        <div className="card">
          <h2>Adicione à Google Wallet</h2>
          <p className="sub">
            Seu cartão fica salvo no celular. No caixa, basta abrir a Wallet e mostrar o código.
          </p>

          {wallet.phase === 'issuing' && <p className="muted">Preparando seu cartão…</p>}

          {wallet.phase === 'ready' && (
            <>
              <button className="btn" type="button" onClick={addToWallet}>
                Adicionar à Google Wallet
              </button>
              <button
                className="btn ghost"
                type="button"
                onClick={() => window.open(wallet.saveUrl, '_blank', 'noopener')}
                style={{ marginTop: '0.5rem' }}
              >
                Abrir em outra aba
              </button>
            </>
          )}

          {wallet.phase === 'unavailable' && (
            <>
              <div className="alert" role="alert">
                {wallet.message}
              </div>
              <p className="muted">
                Guarde o QR Code abaixo — ele acumula selos no caixa mesmo sem a Wallet.
              </p>
            </>
          )}

          {/* QR do cartão logo abaixo dos selos, como pedido. */}
          <h2 style={{ marginTop: '1.5rem' }}>Seu QR Code</h2>
          <p className="sub">Mostre este código no caixa para ganhar o selo da compra.</p>

          <div className="qr-box">
            {qr ? (
              <img src={qr} alt={`QR Code do cartão ${card.card_number}`} />
            ) : (
              <p className="muted">Gerando QR Code…</p>
            )}
            <small>{card.qr_token}</small>
          </div>

          <p className="muted" style={{ marginTop: '1rem' }}>
            Guarde este código. Ele é pessoal e intransferível.
          </p>

          <button className="btn ghost" type="button" onClick={onNew} style={{ marginTop: '0.75rem' }}>
            Fazer outro cadastro
          </button>
        </div>
      </div>
    </div>
  );
}
