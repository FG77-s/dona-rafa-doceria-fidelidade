// Navegação programática fora de componentes React.
// O app usa BrowserRouter, então o destino é um caminho real (`/admin`),
// não um fragmento de hash.
export function navigate(to: string) {
  window.location.assign(to);
}

export function currentRoute() {
  return window.location.pathname || '/';
}
