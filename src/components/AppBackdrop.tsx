/**
 * Fundo da identidade: rosé com padrão delicado de doces.
 *
 * Puramente decorativo — `aria-hidden` e `pointer-events: none`, para nunca
 * competir com a leitura nem bloquear toque. O desenho está no CSS
 * (`.backdrop`), como SVG em data-URI: zero requisição extra.
 */
export default function AppBackdrop() {
  return <div className="backdrop" aria-hidden="true" />;
}
