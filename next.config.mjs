/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ["pdfjs-dist"],
  },
  // O pdfjs-dist carrega pdf.worker.mjs via importação dinâmica interna —
  // o rastreador estático do Next.js não o detecta; força inclusão no standalone.
  outputFileTracingIncludes: {
    "/api/dados":  ["./node_modules/pdfjs-dist/**/*"],
    "/api/upload": ["./node_modules/pdfjs-dist/**/*"],
  },
};

export default nextConfig;
