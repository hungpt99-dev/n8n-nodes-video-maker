import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Video Maker Admin',
  description:
    'Trang admin tạo video slideshow từ ảnh + audio bằng n8n community node Video Maker.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
