// Logo completo "Ferramentas São Romão" (arquivo em /public/assets).
export function SaoRomaoLogo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/assets/sao-romao-logo.svg"
      alt="Ferramentas São Romão"
      className={className}
    />
  );
}
