import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'PaadhamCare',
  description: 'DFU risk stratification - Padham Paadhukappom Thittam',
  manifest: '/manifest.webmanifest',
};
export const viewport: Viewport = { themeColor: '#0d1117', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
