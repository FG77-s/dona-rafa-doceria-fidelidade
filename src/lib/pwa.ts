/**
 * Registro do Service Worker + captura do prompt de instalação (PWA).
 *
 * Só registra em produção (Vite dev não tem SW para não atrapalhar o HMR;
 * o vite.config já libera allowedHosts para o túnel, mas o SW fica para o build).
 *
 * Expõe `getInstallPrompt()` para a UI mostrar um botão "Instalar app"
 * quando o navegador oferecer (Chrome/Edge/Android).
 */

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<'accepted' | 'dismissed'>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) {
    // Dev: garante que nenhum SW antigo fique cacheando e atrapalhando o HMR.
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    });
    return;
  }
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('Falha ao registrar Service Worker', err);
    });
  });
}

export function wireInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new CustomEvent('pwa-installable'));
  });
}

export function isPwaInstallable(): boolean {
  return deferredPrompt !== null;
}

export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  return choice === 'accepted';
}