/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ["pdfjs-dist"],
    // O pdfjs-dist carrega pdf.worker.mjs via importação dinâmica interna —
    // o rastreador estático do Next.js não o detecta; força inclusão no
    // standalone. (No Next 14 esta chave fica sob `experimental`.)
    outputFileTracingIncludes: {
      "/api/dados":  ["./node_modules/pdfjs-dist/**/*"],
      "/api/upload": ["./node_modules/pdfjs-dist/**/*"],
    },
  },
  // A raiz não tem tela própria (a antiga "Início" foi removida): redireciona,
  // no nível do servidor, direto para os Relatórios — a visão principal.
  async redirects() {
    return [{ source: "/", destination: "/relatorios", permanent: false }];
  },
};

export default nextConfig;
