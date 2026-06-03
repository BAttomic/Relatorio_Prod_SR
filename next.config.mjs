/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pdf.js roda no SERVIDOR (Node) para ler a pasta de relatórios. Mantê-lo como
  // pacote externo evita o bundling pelo webpack e os avisos de polyfill de DOM.
  experimental: {
    serverComponentsExternalPackages: ["pdfjs-dist"],
  },
};

export default nextConfig;
