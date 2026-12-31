import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: '✨ Personal Task Scheduler - Dark Edition',
  description: 'A beautiful and efficient task scheduler with stunning dark theme and 3D animations',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className={inter.className}>
        {/* Particle Background */}
        <div className="particle-bg">
          {[...Array(20)].map((_, i) => (
            <div
              key={i}
              className="particle"
              style={{
                left: `${(i * 37) % 100}%`,
                width: `${(i * 7) % 4 + 2}px`,
                height: `${(i * 7) % 4 + 2}px`,
                animationDelay: `${(i * 13) % 20}s`,
                animationDuration: `${(i * 3) % 10 + 15}s`,
              }}
            />
          ))}
        </div>
        <div className="min-h-screen relative">
          {children}
        </div>
      </body>
    </html>
  )
} 