import type { Metadata, Viewport } from 'next'
import PwaRegister from '@/components/pwa/PwaRegister'
import RouteTransitionLoader from '@/components/ui/RouteTransitionLoader'
import './globals.css'

export const metadata: Metadata = {
  title: 'Emo Note',
  description: 'A cosmic memory and music companion.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Emo Note',
    statusBarStyle: 'black-translucent',
  },
}

export const viewport: Viewport = {
  themeColor: '#05050a',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh" className="dark">
      <body>
        <PwaRegister />
        <RouteTransitionLoader />
        {children}
      </body>
    </html>
  )
}
