/**
 * Tira de selos do cartão fidelidade.
 *
 * Cinco fatias de bolo na paleta do cartão: cheias quando o selo foi marcado,
 * vazadas quando ainda falta. É a mesma linguagem visual que aparece na Google
 * Wallet, para o cliente reconhecer o cartão nas duas telas.
 */

type StampStripProps = {
  stamps: number;
  required?: number;
  size?: 'md' | 'lg';
  showLabel?: boolean;
};

export default function StampStrip({
  stamps,
  required = 5,
  size = 'md',
  showLabel = true,
}: StampStripProps) {
  const safeStamps = Math.max(0, Math.min(stamps, required));

  return (
    <div className={`stamp-strip stamp-strip-${size}`}>
      <div
        className="stamp-row"
        role="img"
        aria-label={`${safeStamps} de ${required} selos marcados`}
      >
        {Array.from({ length: required }, (_, i) => {
          const filled = i < safeStamps;
          return (
            <span
              key={i}
              className={`stamp ${filled ? 'stamp-on' : 'stamp-off'}`}
              data-index={i + 1}
            >
              <img
                src={`/wallet/${filled ? 'stamp-filled' : 'stamp-empty'}-128.png`}
                alt={filled ? `Selo ${i + 1} marcado` : `Selo ${i + 1} vazio`}
                width={size === 'lg' ? 56 : 40}
                height={size === 'lg' ? 56 : 40}
                draggable={false}
              />
            </span>
          );
        })}
      </div>

      {showLabel && (
        <p className="stamp-label">
          <strong>{safeStamps}</strong>
          <span> de {required} selos</span>
        </p>
      )}
    </div>
  );
}
