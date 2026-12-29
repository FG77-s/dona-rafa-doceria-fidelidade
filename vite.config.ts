import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    // Servidor de dev local: libera qualquer Host (IP da LAN, túnel cloudflared).
    // Sem isto o Vite responde 403 "This host is not allowed" e o celular
    // fica em tela branca porque o /src/main.tsx nunca carrega.
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
});
