import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { ChatWidget } from "@/components/chat-widget";
import { CartProvider } from "@/context/CartContext";
import { CartDrawer } from "@/components/cart-drawer";
import { ToastProvider } from "@/components/ui/toast-provider";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";

const outfit = Outfit({
  variable: "--font-outfit", // Use it as primary sans
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Eco Hub | Smart Circular Economy",
  description: "Platform Ekonomi Sirkular & Pemberdayaan UMKM Lokal · SDG 8 (TECHCOMFEST 2027)",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/ecohub-icon.svg", type: "image/svg+xml" },
      { url: "/icons/ecohub-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/ecohub-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/ecohub-180.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "EcoHub",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body
        className={`${outfit.variable} font-sans antialiased min-h-[100dvh] flex flex-col relative pb-16 md:pb-0`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ToastProvider>
            <CartProvider>
              {children}
              <MobileBottomNav />
              <ChatWidget />
              <CartDrawer />
            </CartProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
