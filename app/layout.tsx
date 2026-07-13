import type { Metadata } from "next";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";
import DailyAccent from "@/components/DailyAccent";

// Headings use Space Grotesk; all body/UI text uses the system font stack
// (set on <body> in globals.css).
const spaceGrotesk = Space_Grotesk({
  variable: "--font-heading",
  weight: ["500", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ADHWe",
  description: "Personal daily planning app",
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Apply saved theme before paint to avoid a flash (default = light). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('theme')==='dark'){document.documentElement.classList.add('dark')}}catch(e){}`,
          }}
        />
        <DailyAccent />
        {/* `.app-surface` wraps every page so shared surface styles (e.g. white
            form-control backgrounds, see globals.css) apply app-wide, not just
            on module renderer pages. flex-1 preserves each page's own layout. */}
        <div className="app-surface flex flex-col flex-1">{children}</div>
      </body>
    </html>
  );
}
