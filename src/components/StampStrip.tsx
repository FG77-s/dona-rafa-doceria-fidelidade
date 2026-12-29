/**
 * Cinco espaços circulares do cartão fidelidade.
 *
 * Puro estado: recebe o número de selos que vem do banco e desenha aceso/apagado.
 * Não calcula progresso nem guarda nada — a verdade é `loyalty_cards.stamps`.
 */

type StampStripProps = {
  stamps: number;
  required?: number;
  size?: 'md' | 'lg';
  /** Fundo claro (painel do admin) em vez do vinho do cartão. */
  onLight?: boolean;
  /** Anima os selos recém-marcados, em cascata. */
  animate?: boolean;
  className?: string;
};

export default function StampStrip({
  stamps,
  required = 5,
  size = 'md',
  onLight = false,
  animate = false,
  className = '',
}: StampStripProps) {
  const total = Math.max(0, Math.floor(required));
  const filled = Math.min(Math.max(0, Math.floor(stamps || 0)), total);

  return (
    <div
      className={['seal-strip', onLight ? 'seal-strip-light' : '', className]
        .filter(Boolean)
        .join(' ')}
      role="img"
      aria-label={`${filled} de ${total} selos marcados`}
    >
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled;
        return (
          <span
            key={i}
            className={[
              'seal',
              size === 'lg' ? 'seal-lg' : 'seal-md',
              on ? 'seal-on' : 'seal-off',
              on && animate ? 'seal-check' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={on && animate ? { animationDelay: `${i * 70}ms` } : undefined}
          />
        );
      })}
    </div>
  );
}
