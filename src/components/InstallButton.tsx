import { useEffect, useState } from 'react';
import { isPwaInstallable, promptInstall } from '../lib/pwa';

/**
 * Botão "Instalar app".
 *
 * Sempre entrega um caminho para instalar:
 *  - Se o navegador ofereceu instalação (beforeinstallprompt) -> instala direto
 *    e, ao mesmo tempo, mostra por baixo as instruções manuais como reforço.
 *  - Se não ofereceu (iOS, ou prompt já consumido) -> mostra instruções passo a passo.
 *  - Se já está instalado (standalone) -> não mostra nada.
 */
export default function InstallButton() {
  const [installable, setInstallable] = useState(isPwaInstallable());
  const [installing, setInstalling] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    function refresh() {
      setInstallable(isPwaInstallable());
    }
    window.addEventListener('pwa-installable', refresh);
    window.addEventListener('appinstalled', () => setInstalled(true));

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) setInstalled(true);

    return () => window.removeEventListener('pwa-installable', refresh);
  }, []);

  if (installed) return null;

  async function handleInstall() {
    // Sempre revela as instruções — é a rede de segurança para qualquer navegador.
    setShowHelp(true);
    if (!isPwaInstallable()) return;
    setInstalling(true);
    try {
      const accepted = await promptInstall();
      if (accepted) setInstalled(true);
    } catch {
      // prompt nativo indisponível: as instruções já estão visíveis
    } finally {
      setInstalling(false);
    }
  }

  const ua = window.navigator.userAgent;
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);

  return (
    <>
      <button className="btn ghost" type="button" onClick={handleInstall} disabled={installing}>
        {installing ? 'Instalando…' : 'Instalar app'}
      </button>
      {showHelp && (
        <div className="install-help" role="note">
          {isIos ? (
            <p>
              No <strong>Safari</strong>: toque em <strong>Compartilhar</strong> (o quadrado com a
              seta para cima) e depois em <strong>“Adicionar à Tela de Início”</strong>.
            </p>
          ) : isAndroid ? (
            <p>
              No <strong>Chrome</strong>: toque no menu <strong>⋮</strong> (canto superior direito) e
              escolha <strong>“Instalar app”</strong> ou <strong>“Adicionar à tela inicial”</strong>.
            </p>
          ) : (
            <p>
              No computador: clique no ícone de <strong>instalar</strong> na barra de endereço, ou no
              menu do navegador escolha <strong>“Instalar app”</strong>. No celular, use o menu do
              navegador → <strong>“Adicionar à tela inicial”</strong>.
            </p>
          )}
        </div>
      )}
    </>
  );
}