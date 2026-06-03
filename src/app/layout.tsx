import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/components/Store";
import { Sidebar } from "@/components/Sidebar";

export const metadata: Metadata = {
  title: "Relatórios de Produção",
  description: "App offline para importar relatórios de produção e gerar análises por supervisor.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <StoreProvider>
          <div className="flex min-h-screen">
            <Sidebar />
            <main className="flex-1 min-w-0">
              <div className="mx-auto max-w-6xl px-6 py-8 print:max-w-none print:p-0">
                {children}
              </div>
            </main>
          </div>
        </StoreProvider>
      </body>
    </html>
  );
}
