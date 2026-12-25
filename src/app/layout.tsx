import type { Metadata } from "next";
import { Inter, Oswald } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const oswald = Oswald({
  variable: "--font-oswald",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Ballon d'Or 2026.2 — SocietyFC",
  description:
    "Sistema oficial de votação, estatísticas e cerimônia de premiação da temporada 2026.2 do SocietyFC.",
  icons: {
    icon: "/assets/images/logo.png",
    apple: "/assets/images/logo.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${oswald.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#0b1017] text-[#f1f5f9] selection:bg-[#2563eb]/35 selection:text-white">
        {children}
      </body>
    </html>
  );
}
