import './globals.css';

export const metadata = { title: 'Scribe', description: 'Private notes', robots: { index: false, follow: false } };
export const viewport = { themeColor: '#191919', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (<html lang="en"><body>{children}</body></html>);
}
