import StampStrip from './StampStrip';

type Props = {
  customerName?: string | null;
  cardNumber: string;
  /** Selos marcados no ciclo atual (0..5). */
  stamps?: number | null;
  required?: number;
  /** Ciclos já completos — usado no rodapé do cartão. */
  cyclesCompleted?: number | null;
  animate?: boolean;
  className?: string;
};

const clampName = (name?: string | null) => {
  const clean = (name || '').trim();
  return clean.length > 0 ? clean : 'Cliente Dona Rafa';
};

/**
 * Cartão fidelidade com acabamento de cartão de pagamento.
 *
 * Proporção ISO/IEC 7810 ID-1 (1.586:1, a mesma de um cartão de crédito),
 * chip dourado desenhado em CSS, reflexo diagonal e — dentro do próprio
 * cartão — os cinco espaços circulares de selo.
 */
export default function LoyaltyCard({
  customerName,
  cardNumber,
  stamps = 0,
  required = 5,
  cyclesCompleted = 0,
  animate = false,
  className = '',
}: Props) {
  const filled = Math.min(Math.max(0, Math.floor(stamps || 0)), required);
  const cycles = Math.max(0, Math.floor(cyclesCompleted || 0));

  return (
    <div className={`pay-card ${className}`.trim()}>
      <div className="pay-card-top">
        <div className="pay-card-brand">
          Dona Rafa
          <small>Doceria · Fidelidade</small>
        </div>
        <div className="pay-card-chip" aria-hidden="true" />
      </div>

      <div className="pay-card-mid" aria-hidden="true">
        <div className="pay-card-guilloche" />
      </div>

      <div className="pay-card-name" title={clampName(customerName)}>
        {clampName(customerName)}
      </div>

      <div className="pay-card-bottom">
        <div className="pay-card-number">
          <small>Cartão</small>
          {cardNumber}
        </div>

        <div className="pay-card-stamps">
          <StampStrip stamps={filled} required={required} size="md" animate={animate} />
        </div>
      </div>

      {cycles > 0 && (
        <span className="pay-card-cycles">
          {cycles} {cycles === 1 ? 'ciclo completo' : 'ciclos completos'}
        </span>
      )}
    </div>
  );
}
