import './globals.css'

export const metadata = {
  title: 'BananaScore - Rate Your Banana 🍌',
  description: 'AI-powered banana rating app. Upload a banana photo and get a score from 1.00 to 10.00 with humorous commentary.',
  keywords: 'banana, rating, AI, score, fun',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{__html:'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);'}} />
      </head>
      <body className="min-h-screen bg-[#050505] antialiased">
        {children}
      </body>
    </html>
  )
}
