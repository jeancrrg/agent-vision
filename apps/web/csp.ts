/** CSP em <meta> no build de produção (arquitetura §7). Em desenvolvimento quebraria o Vite. */

// o navegador ignora frame-ancestors em <meta>; ela fica só no cabeçalho do vercel.json
function metaPolicy(headerPolicy: string): string {
  return headerPolicy
    .split(';')
    .map((directive) => directive.trim())
    .filter((directive) => directive && !directive.startsWith('frame-ancestors'))
    .join('; ');
}

export function cspMetaPlugin(headerPolicy: string) {
  return {
    name: 'agent-vision:csp-meta',
    apply: 'build' as const,
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: metaPolicy(headerPolicy) },
        injectTo: 'head-prepend' as const,
      },
    ],
  };
}
