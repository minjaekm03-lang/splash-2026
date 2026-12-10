import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Space_Grotesk } from "next/font/google";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-display",
});

// 포스터 로고 폰트 — Google Fonts가 내려주는 가변 파일이 Light(300)로만 그려져서
// 700·800 정적 인스턴스를 저장소에 넣고 로컬 폰트로 불러온다.
const rubik = localFont({
  src: [
    { path: "./fonts/Rubik-700.woff2", weight: "700", style: "normal" },
    { path: "./fonts/Rubik-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-poster",
  display: "swap",
  fallback: ["Space Grotesk", "Pretendard Variable", "sans-serif"],
});

export const metadata: Metadata = {
  title: "2026 SPLASH | 수영모임 송년회 어워즈",
  description: `우리 수영모임 ${ALLOWED_MEMBERS.length}명의 2026 송년회 — 프로필 카드, 어워즈, 익명 라운지 & 쪽지`,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "SPLASH",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0E",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${spaceGrotesk.variable} ${rubik.variable} dark`}>
      <head>
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-[100dvh] bg-[#0B0B0E] text-white antialiased selection:bg-[#1EC8FF] selection:text-black overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
