import './globals.css';

export const metadata = {
  title: 'SmartCare POS',
  description: 'AI-Powered Pharmacy Management Platform',
  icons: {
    icon: [{ url: '/logo/smartcare-logo.jpg' }],
    shortcut: ['/logo/smartcare-logo.jpg'],
    apple: [{ url: '/logo/smartcare-logo.jpg' }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-gray-50 text-gray-900 antialiased">
        {children}
      </body>
    </html>
  );
}
