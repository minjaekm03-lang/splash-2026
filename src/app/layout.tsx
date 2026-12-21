import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Space_Grotesk } from "next/font/google";
import { ALLOWED_MEMBERS } from "@/lib/constants";
import { ScrollResetOnNavigate } from "@/components/ScrollResetOnNavigate";
import { InstallGuideAutoOpen } from "@/components/InstallAppGuideButton";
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

const APP_DESCRIPTION = `우리 수영모임 ${ALLOWED_MEMBERS.length}명의 2026 송년회 — 프로필 카드, 어워즈, 익명 라운지 & 쪽지`;

export const metadata: Metadata = {
  metadataBase: new URL("https://splash-2026-woad.vercel.app"),
  title: "2026 SPLASH | 수영모임 송년회 어워즈",
  description: APP_DESCRIPTION,
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    siteName: "2026 SPLASH",
    locale: "ko_KR",
    title: "2026 SPLASH | 수영모임 송년회 어워즈",
    description: APP_DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/og-image.png?v=2",
        width: 1200,
        height: 630,
        alt: "2026 SPLASH 수영모임 송년회 어워즈",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "2026 SPLASH | 수영모임 송년회 어워즈",
    description: APP_DESCRIPTION,
    images: ["/og-image.png?v=2"],
  },
  appleWebApp: {
    capable: true,
    title: "SPLASH",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=3", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  // 모바일 키보드가 올라오면 화면이 줄어들어 쪽지·댓글 입력창이 가라앉지 않게
  interactiveWidget: "resizes-content",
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
        {/* 안드로이드 Chrome의 설치 프롬프트는 페이지가 뜨기 전에 올 수 있어서
            React가 붙기 전에 미리 잡아 둔다 (설치 안내의 '지금 바로 설치하기' 버튼용). */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.__splashInstallPrompt=window.__splashInstallPrompt||null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__splashInstallPrompt=e;});",
          }}
        />
      </head>
      <body className="bg-[#0B0B0E] text-white antialiased selection:bg-[#1EC8FF] selection:text-black">
        {/* 실제 스크롤 컨테이너. 루트(html/body)를 고정해야 Android Chrome에서
            시스템 오버레이 스크롤바가 그려지지 않는다. */}
        <div id="app-scroll">
          <ScrollResetOnNavigate />
          {children}
        </div>
        {/* 설치 QR(?install=1) 진입 시 설치 안내 모달 자동 열기 */}
        <InstallGuideAutoOpen />
      </body>
    </html>
  );
}
