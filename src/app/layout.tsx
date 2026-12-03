import type { Metadata, Viewport } from "next";
import { DM_Sans, Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import DeferredPushNotifications from "@/components/DeferredPushNotifications";
import PlatformAppearance from "@/components/PlatformAppearance";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  preload: false, // Only fetch weights when the current screen uses them.
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://app.sociasdigitales.com",
  ),
  title: {
    default: "Socias Digitales",
    template: "%s | Socias Digitales",
  },
  description: "Tu espacio de aprendizaje, comunidad y negocio digital.",
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/logo.png?v=sd-20261008", type: "image/png" }],
    shortcut: "/logo.png?v=sd-20261008",
    apple: "/logo.png?v=sd-20261008",
  },
  robots: {
    index: false,
    follow: false,
  },
  openGraph: {
    title: "Socias Digitales",
    description: "Tu espacio de aprendizaje, comunidad y negocio digital.",
    siteName: "Socias Digitales",
    url: "/",
    type: "website",
    images: [{
      url: "/share/socias-academy-social-20261203.jpg",
      width: 1200,
      height: 630,
      alt: "Socias Digitales Academy",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Socias Digitales",
    description: "Tu espacio de aprendizaje, comunidad y negocio digital.",
    images: [{
      url: "/share/socias-academy-social-20261203.jpg",
      alt: "Socias Digitales Academy",
    }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#F4CAD8',
  colorScheme: 'light',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${dmSans.variable} ${poppins.variable} ${playfair.variable} h-full antialiased`}
    >
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Socias Digitales" />
      </head>
      <body className="min-h-full flex flex-col">
        <PlatformAppearance>{children}</PlatformAppearance>
        <DeferredPushNotifications />
      </body>
    </html>
  );
}
