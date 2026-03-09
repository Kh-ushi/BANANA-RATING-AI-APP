'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { v4 as uuidv4 } from 'uuid'
import { Upload, Zap, Crown, Download, Star, Loader2, X, Check, Award, Sparkles, ShieldCheck, ChevronDown, ExternalLink } from 'lucide-react'

// Score color helpers
const getScoreGradient = (score) => {
  if (score >= 9) return 'from-yellow-300 via-yellow-400 to-amber-400'
  if (score >= 7) return 'from-green-400 via-yellow-400 to-yellow-500'
  if (score >= 5) return 'from-yellow-400 via-amber-400 to-orange-400'
  if (score >= 3) return 'from-orange-400 via-orange-500 to-red-400'
  return 'from-red-400 via-red-500 to-red-600'
}

const getScoreLabel = (score) => {
  if (score >= 9.5) return { label: 'LEGENDARY', emoji: '🏆' }
  if (score >= 8) return { label: 'OUTSTANDING', emoji: '⭐' }
  if (score >= 6) return { label: 'RESPECTABLE', emoji: '👍' }
  if (score >= 4) return { label: 'DEVELOPING', emoji: '😐' }
  if (score > 0) return { label: 'QUESTIONABLE', emoji: '💀' }
  return { label: 'NO BANANA', emoji: '🚫' }
}

// Image compression utility
const compressImage = (file) => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Only image files are supported'))
      return
    }
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const img = new Image()
    img.onload = () => {
      const maxDim = 1200
      let w = img.width
      let h = img.height
      if (w > maxDim || h > maxDim) {
        const ratio = Math.min(maxDim / w, maxDim / h)
        w = Math.round(w * ratio)
        h = Math.round(h * ratio)
      }
      canvas.width = w
      canvas.height = h
      ctx.drawImage(img, 0, 0, w, h)
      const quality = file.size > 2 * 1024 * 1024 ? 0.7 : 0.85
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      const base64 = dataUrl.split(',')[1]
      resolve({ base64, mimeType: 'image/jpeg' })
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => reject(new Error('Failed to load image'))
    img.src = URL.createObjectURL(file)
  })
}

function App() {
  const [userId, setUserId] = useState(null)
  const [user, setUser] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [imageData, setImageData] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [limitReached, setLimitReached] = useState(false)
  const [showPremiumSection, setShowPremiumSection] = useState(false)
  const [paymentLoading, setPaymentLoading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [displayScore, setDisplayScore] = useState(0)
  const fileInputRef = useRef(null)
  const resultRef = useRef(null)
  const certificateRef = useRef(null)
  const uploadRef = useRef(null)

  // Initialize user
  useEffect(() => {
    let id = localStorage.getItem('bananaUserId')
    if (!id) {
      id = uuidv4()
      localStorage.setItem('bananaUserId', id)
    }
    setUserId(id)
    checkUser(id)
  }, [])

  // Score counting animation
  useEffect(() => {
    if (!result?.score && result?.score !== 0) return
    const target = result.score
    if (target === 0) { setDisplayScore(0); return }
    const duration = 1500
    const steps = 60
    const increment = target / steps
    let current = 0
    const timer = setInterval(() => {
      current += increment
      if (current >= target) {
        setDisplayScore(target)
        clearInterval(timer)
      } else {
        setDisplayScore(Math.round(current * 100) / 100)
      }
    }, duration / steps)
    return () => clearInterval(timer)
  }, [result])

  const checkUser = async (id) => {
    try {
      const res = await fetch(`/api/check-user?userId=${id}`)
      const data = await res.json()
      if (data.user) {
        setUser(data.user)
      } else {
        const registerRes = await fetch('/api/register-user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: id })
        })
        const registerData = await registerRes.json()
        setUser(registerData.user)
      }
    } catch (err) {
      console.error('Failed to check user:', err)
    }
  }

  const handleFileSelect = useCallback(async (e) => {
    const file = e.target?.files?.[0] || e
    if (!file || !file.type) return
    if (file.size > 10 * 1024 * 1024) {
      setError('File too large. Maximum size is 10MB.')
      return
    }
    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (JPG, PNG, WebP).')
      return
    }
    setSelectedFile(file)
    setResult(null)
    setError(null)
    setLimitReached(false)
    setPreview(URL.createObjectURL(file))
    try {
      const compressed = await compressImage(file)
      setImageData(compressed)
    } catch (err) {
      setError('Failed to process image. Please try another file.')
    }
  }, [])

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) handleFileSelect(file)
  }, [handleFileSelect])

  const handleDragOver = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
  }, [])

  const handleDragLeave = useCallback((e) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
  }, [])

  const analyzeBanana = async () => {
    if (!imageData || !userId) return
    setAnalyzing(true)
    setError(null)
    setResult(null)
    setLimitReached(false)
    try {
      const res = await fetch('/api/analyze-banana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          image: imageData.base64,
          mimeType: imageData.mimeType
        })
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.limitReached) {
          setLimitReached(true)
          setError(data.error)
        } else {
          setError(data.error || 'Analysis failed. Please try again.')
        }
      } else {
        setResult(data)
        checkUser(userId)
        setTimeout(() => {
          resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 300)
      }
    } catch (err) {
      setError('Network error. Please check your connection and try again.')
    } finally {
      setAnalyzing(false)
    }
  }

  const clearUpload = () => {
    setSelectedFile(null)
    setPreview(null)
    setImageData(null)
    setResult(null)
    setError(null)
    setLimitReached(false)
    setDisplayScore(0)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleUpgrade = async () => {
    if (!userId) return
    setPaymentLoading(true)
    try {
      // Load Razorpay script if not loaded
      if (!window.Razorpay) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script')
          script.src = 'https://checkout.razorpay.com/v1/checkout.js'
          script.onload = resolve
          script.onerror = reject
          document.body.appendChild(script)
        })
      }
      // Create order
      const res = await fetch('/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId })
      })
      const data = await res.json()
      if (data.error) {
        setError(data.error)
        setPaymentLoading(false)
        return
      }
      const options = {
        key: data.key,
        amount: data.amount,
        currency: data.currency,
        name: 'BananaScore',
        description: 'Premium Plan - Unlimited Banana Ratings',
        order_id: data.orderId,
        handler: async function (response) {
          try {
            const verifyRes = await fetch('/api/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId,
                orderId: data.orderId,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature
              })
            })
            const verifyData = await verifyRes.json()
            if (verifyData.success) {
              setUser(prev => ({ ...prev, isPremium: true }))
              setLimitReached(false)
              setError(null)
              checkUser(userId)
            }
          } catch (err) {
            setError('Payment verification failed. Contact support.')
          }
        },
        prefill: { name: 'Banana Enthusiast' },
        theme: { color: '#FFD700' },
        modal: {
          ondismiss: function () {
            setPaymentLoading(false)
          }
        }
      }
      const rzp = new window.Razorpay(options)
      rzp.on('payment.failed', function () {
        setError('Payment failed. Please try again.')
        setPaymentLoading(false)
      })
      rzp.open()
    } catch (err) {
      setError('Failed to initialize payment. Please try again.')
    } finally {
      setPaymentLoading(false)
    }
  }

  const generateCertificate = async () => {
    if (!result) return
    try {
      const html2canvas = (await import('html2canvas')).default
      const { jsPDF } = await import('jspdf')
      const element = certificateRef.current
      if (!element) return
      element.style.position = 'fixed'
      element.style.left = '0'
      element.style.top = '0'
      element.style.zIndex = '-9999'
      element.style.opacity = '1'
      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#0a0a0a',
        useCORS: true,
        logging: false,
        width: 1200,
        height: 800
      })
      element.style.position = 'absolute'
      element.style.left = '-9999px'
      element.style.opacity = '0'
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [1200, 800] })
      pdf.addImage(imgData, 'PNG', 0, 0, 1200, 800)
      pdf.save(`BananaScore-Certificate-${result.score.toFixed(2)}.pdf`)
    } catch (err) {
      console.error('Certificate generation failed:', err)
      alert('Failed to generate certificate. Please try again.')
    }
  }

  const scrollToUpload = () => {
    uploadRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const scoreInfo = result ? getScoreLabel(result.score) : null

  return (
    <div className="min-h-screen bg-[#050505] text-white relative overflow-x-hidden">
      {/* Background glow orbs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute w-[600px] h-[600px] bg-yellow-500/[0.03] rounded-full blur-[120px] -top-64 -right-64" />
        <div className="absolute w-[500px] h-[500px] bg-amber-500/[0.03] rounded-full blur-[100px] -bottom-48 -left-48" />
        <div className="absolute w-[300px] h-[300px] bg-yellow-400/[0.02] rounded-full blur-[80px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
      </div>

      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 glass-card-strong">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🍌</span>
            <span className="text-xl font-bold bg-gradient-to-r from-yellow-300 to-amber-400 bg-clip-text text-transparent">
              BananaScore
            </span>
          </div>
          <div className="flex items-center gap-3">
            {user?.isPremium && (
              <span className="flex items-center gap-1 px-3 py-1 rounded-full bg-yellow-400/10 border border-yellow-400/20 text-yellow-400 text-xs font-semibold">
                <Crown className="w-3 h-3" /> PREMIUM
              </span>
            )}
            <button
              onClick={scrollToUpload}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-yellow-400 to-amber-500 text-black font-semibold text-sm hover:from-yellow-300 hover:to-amber-400 transition-all duration-300 btn-glow"
            >
              Rate a Banana
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative min-h-screen flex flex-col items-center justify-center px-4 pt-20">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="text-center max-w-3xl mx-auto"
        >
          <motion.div
            className="text-7xl sm:text-8xl mb-4 inline-block"
            animate={{ y: [0, -12, 0] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            🍌
          </motion.div>
          <h1 className="text-5xl sm:text-7xl md:text-8xl font-black bg-gradient-to-r from-yellow-200 via-yellow-400 to-amber-500 bg-clip-text text-transparent leading-tight banana-glow">
            Rate Your Banana
          </h1>
          <p className="text-lg sm:text-xl text-white/50 mt-6 max-w-xl mx-auto leading-relaxed">
            Upload a banana photo and our AI will score it from 1.00 to 10.00 with brutally honest (and hilarious) commentary.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center mt-10">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={scrollToUpload}
              className="px-8 py-4 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 text-black font-bold text-lg hover:from-yellow-300 hover:to-amber-400 transition-all duration-300 btn-glow flex items-center gap-2 justify-center"
            >
              <Upload className="w-5 h-5" /> Upload Banana
            </motion.button>
            {!user?.isPremium && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowPremiumSection(true)}
                className="px-8 py-4 rounded-xl border border-yellow-400/30 text-yellow-400 font-semibold text-lg hover:bg-yellow-400/5 transition-all duration-300 flex items-center gap-2 justify-center"
              >
                <Crown className="w-5 h-5" /> Upgrade to Premium
              </motion.button>
            )}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
          className="absolute bottom-8 flex flex-col items-center text-white/30 cursor-pointer"
          onClick={scrollToUpload}
        >
          <span className="text-sm mb-1">Scroll to rate</span>
          <ChevronDown className="w-5 h-5 animate-bounce" />
        </motion.div>
      </section>

      {/* Upload Section */}
      <section ref={uploadRef} className="py-20 px-4 relative">
        <div className="max-w-2xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl font-bold text-center mb-2 bg-gradient-to-r from-yellow-300 to-amber-400 bg-clip-text text-transparent">
              Upload Your Banana
            </h2>
            <p className="text-white/40 text-center mb-8">
              {user?.isPremium ? 'Unlimited ratings • Premium member' : `${user?.ratingsToday || 0}/1 free rating used today`}
            </p>

            {!preview ? (
              <motion.div
                whileHover={{ borderColor: 'rgba(255, 215, 0, 0.4)' }}
                className={`relative rounded-2xl border-2 border-dashed ${
                  dragging
                    ? 'border-yellow-400 bg-yellow-400/5'
                    : 'border-yellow-400/20'
                } transition-all duration-300 p-16 text-center cursor-pointer group`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <motion.div
                  animate={dragging ? { scale: 1.1 } : { scale: 1 }}
                  className="flex flex-col items-center"
                >
                  <div className="w-16 h-16 rounded-full bg-yellow-400/10 flex items-center justify-center mb-4 group-hover:bg-yellow-400/20 transition-colors">
                    <Upload className="w-8 h-8 text-yellow-400/60 group-hover:text-yellow-400 transition-colors" />
                  </div>
                  <p className="text-lg text-white/60 group-hover:text-white/80 transition-colors">
                    Drop your banana photo here
                  </p>
                  <p className="text-sm text-white/30 mt-2">or click to browse • JPG, PNG, WebP up to 10MB</p>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="glass-card rounded-2xl overflow-hidden"
              >
                <div className="relative">
                  <img
                    src={preview}
                    alt="Banana preview"
                    className="w-full max-h-[400px] object-contain bg-black/40"
                  />
                  <button
                    onClick={clearUpload}
                    className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 flex items-center justify-center hover:bg-black/80 transition-colors"
                  >
                    <X className="w-4 h-4 text-white/80" />
                  </button>
                </div>
                <div className="p-6">
                  <div className="flex gap-3">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={analyzeBanana}
                      disabled={analyzing || !imageData}
                      className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 text-black font-bold text-lg hover:from-yellow-300 hover:to-amber-400 transition-all duration-300 btn-glow disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {analyzing ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> Analyzing...</>
                      ) : (
                        <><Zap className="w-5 h-5" /> Analyze My Banana</>
                      )}
                    </motion.button>
                    <button
                      onClick={clearUpload}
                      className="px-4 py-3.5 rounded-xl border border-white/10 text-white/60 hover:text-white hover:border-white/20 transition-all"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>

          {/* Loading Animation */}
          <AnimatePresence>
            {analyzing && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="mt-8 text-center"
              >
                <div className="glass-card rounded-2xl p-10">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                    className="text-6xl inline-block mb-4"
                  >
                    🍌
                  </motion.div>
                  <p className="text-lg text-yellow-400/80 font-medium">Consulting the Banana Oracle...</p>
                  <p className="text-sm text-white/30 mt-2">Our AI is carefully examining every curve and spot</p>
                  <div className="mt-4 flex justify-center gap-1">
                    {[0, 0.2, 0.4].map((delay) => (
                      <motion.div
                        key={delay}
                        className="w-2 h-2 rounded-full bg-yellow-400"
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 1, repeat: Infinity, delay }}
                      />
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error Message */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-6"
              >
                <div className={`rounded-xl p-4 border ${
                  limitReached
                    ? 'bg-amber-400/5 border-amber-400/20'
                    : 'bg-red-400/5 border-red-400/20'
                }`}>
                  <p className={`text-sm ${
                    limitReached ? 'text-amber-300' : 'text-red-300'
                  }`}>{error}</p>
                  {limitReached && (
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={handleUpgrade}
                      className="mt-3 px-6 py-2 rounded-lg bg-gradient-to-r from-yellow-400 to-amber-500 text-black font-semibold text-sm btn-glow"
                    >
                      <Crown className="w-4 h-4 inline mr-1" /> Upgrade to Premium - ₹499
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Result Card */}
          <AnimatePresence>
            {result && (
              <motion.div
                ref={resultRef}
                initial={{ opacity: 0, y: 40, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ type: 'spring', damping: 20, stiffness: 100 }}
                className="mt-8"
              >
                <div className="glass-card-strong rounded-2xl overflow-hidden">
                  {/* Score Display */}
                  <div className="p-8 sm:p-10 text-center relative">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', delay: 0.2 }}
                      className="mb-2"
                    >
                      <span className="text-sm font-medium text-white/40 uppercase tracking-wider">
                        Banana Score
                      </span>
                    </motion.div>
                    <motion.div
                      className={`text-7xl sm:text-8xl font-black bg-gradient-to-b ${getScoreGradient(result.score)} bg-clip-text text-transparent score-glow leading-none`}
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: 'spring', delay: 0.3, damping: 12 }}
                    >
                      {displayScore.toFixed(2)}
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.6 }}
                      className="mt-2"
                    >
                      <span className="text-sm text-white/30">out of 10.00</span>
                    </motion.div>
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.8 }}
                      className="mt-4"
                    >
                      <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-gradient-to-r ${getScoreGradient(result.score)} text-black font-bold text-sm`}>
                        {scoreInfo?.emoji} {scoreInfo?.label}
                      </span>
                    </motion.div>
                    {/* Commentary */}
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 1 }}
                      className="text-lg text-yellow-100/70 mt-6 italic max-w-md mx-auto leading-relaxed"
                    >
                      "{result.commentary}"
                    </motion.p>
                  </div>

                  {/* Breakdown (Premium) */}
                  {result.breakdown && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 1.2 }}
                      className="px-8 sm:px-10 pb-6 border-t border-white/5 pt-6"
                    >
                      <h3 className="text-sm font-semibold text-white/40 uppercase tracking-wider mb-4 flex items-center gap-2">
                        <Crown className="w-4 h-4 text-yellow-400" /> Detailed Breakdown
                      </h3>
                      <div className="space-y-4">
                        {[
                          { key: 'color', label: 'Color & Ripeness', icon: '🎨' },
                          { key: 'bruise_level', label: 'Bruise Level', icon: '🩹' },
                          { key: 'curve', label: 'Curve Aesthetics', icon: '🌙' },
                        ].map(({ key, label, icon }, i) => (
                          <div key={key}>
                            <div className="flex justify-between items-center text-sm mb-1.5">
                              <span className="text-white/50 flex items-center gap-2">
                                <span>{icon}</span> {label}
                              </span>
                              <span className="text-yellow-400 font-semibold">
                                {result.breakdown[key]?.toFixed(1)}/10
                              </span>
                            </div>
                            <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                              <motion.div
                                className="h-full rounded-full bg-gradient-to-r from-yellow-500 to-amber-400"
                                initial={{ width: 0 }}
                                animate={{ width: `${(result.breakdown[key] / 10) * 100}%` }}
                                transition={{ duration: 1, delay: 1.4 + i * 0.2 }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {/* Not premium - tease breakdown */}
                  {!result.breakdown && !result.isPremium && (
                    <div className="px-8 sm:px-10 pb-6 border-t border-white/5 pt-6">
                      <div className="text-center py-4">
                        <div className="text-white/20 text-sm mb-2">🔒 Detailed breakdown available for Premium members</div>
                        <button
                          onClick={handleUpgrade}
                          className="text-yellow-400 text-sm font-medium hover:text-yellow-300 transition-colors"
                        >
                          Unlock with Premium →
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="px-8 sm:px-10 pb-8 flex flex-col sm:flex-row gap-3">
                    {user?.isPremium && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={generateCertificate}
                        className="flex-1 py-3 rounded-xl bg-gradient-to-r from-yellow-400/20 to-amber-400/20 border border-yellow-400/20 text-yellow-400 font-semibold hover:from-yellow-400/30 hover:to-amber-400/30 transition-all flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4" /> Download Certificate
                      </motion.button>
                    )}
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={clearUpload}
                      className="flex-1 py-3 rounded-xl border border-white/10 text-white/60 font-semibold hover:text-white hover:border-white/20 transition-all flex items-center justify-center gap-2"
                    >
                      <Upload className="w-4 h-4" /> Rate Another Banana
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Free vs Premium Section */}
      <section className="py-20 px-4 relative">
        <div className="max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-4xl font-bold bg-gradient-to-r from-yellow-300 to-amber-400 bg-clip-text text-transparent">
              Free vs Premium
            </h2>
            <p className="text-white/40 mt-3">Unlock the full banana experience</p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-6 max-w-3xl mx-auto">
            {/* Free Plan */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="glass-card rounded-2xl p-8"
            >
              <h3 className="text-xl font-bold text-white/80 mb-1">Free Plan</h3>
              <p className="text-3xl font-black text-white/60 mb-6">₹0</p>
              <ul className="space-y-3">
                {[
                  { text: '1 rating per day', included: true },
                  { text: 'AI score & commentary', included: true },
                  { text: 'Detailed breakdown', included: false },
                  { text: 'Unlimited ratings', included: false },
                  { text: 'PDF Certificate', included: false },
                ].map((item, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm">
                    {item.included ? (
                      <Check className="w-4 h-4 text-green-400 flex-shrink-0" />
                    ) : (
                      <X className="w-4 h-4 text-white/20 flex-shrink-0" />
                    )}
                    <span className={item.included ? 'text-white/70' : 'text-white/30'}>{item.text}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Premium Plan */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="rounded-2xl p-8 relative overflow-hidden border border-yellow-400/20 bg-gradient-to-br from-yellow-400/5 to-amber-400/5"
            >
              <div className="absolute top-3 right-3 px-2 py-1 rounded-md bg-yellow-400/20 text-yellow-400 text-xs font-bold">POPULAR</div>
              <h3 className="text-xl font-bold text-yellow-400 mb-1 flex items-center gap-2">
                <Crown className="w-5 h-5" /> Premium
              </h3>
              <p className="mb-6">
                <span className="text-3xl font-black text-yellow-400">₹499</span>
                <span className="text-white/40 text-sm ml-2">one-time</span>
              </p>
              <ul className="space-y-3 mb-8">
                {[
                  'Unlimited ratings',
                  'AI score & commentary',
                  'Detailed AI breakdown',
                  'Downloadable PDF Certificate',
                  'Support banana science',
                ].map((text, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm">
                    <Check className="w-4 h-4 text-yellow-400 flex-shrink-0" />
                    <span className="text-white/70">{text}</span>
                  </li>
                ))}
              </ul>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleUpgrade}
                disabled={user?.isPremium || paymentLoading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 text-black font-bold text-lg hover:from-yellow-300 hover:to-amber-400 transition-all duration-300 btn-glow disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {user?.isPremium ? (
                  <><ShieldCheck className="w-5 h-5" /> Already Premium</>
                ) : paymentLoading ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</>
                ) : (
                  <><Sparkles className="w-5 h-5" /> Upgrade Now</>
                )}
              </motion.button>
            </motion.div>
          </div>

          {/* Merch Link */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mt-12"
          >
            <a
              href="https://bananamerch.myshopify.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-yellow-400/20 text-yellow-400/70 hover:text-yellow-400 hover:border-yellow-400/40 transition-all text-sm font-medium"
            >
              🛍️ Get Banana Merch <ExternalLink className="w-4 h-4" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 px-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">🍌</span>
            <span className="text-sm font-semibold text-white/40">BananaScore</span>
          </div>
          <p className="text-xs text-white/20">© {new Date().getFullYear()} BananaScore. Every banana deserves a fair rating.</p>
        </div>
      </footer>

      {/* Hidden Certificate for capture */}
      <div
        ref={certificateRef}
        style={{
          position: 'absolute',
          left: '-9999px',
          top: '0',
          width: '1200px',
          height: '800px',
          opacity: 0,
          background: 'linear-gradient(135deg, #0a0a0a 0%, #1a1500 50%, #0a0a0a 100%)',
          padding: '60px',
          fontFamily: 'Inter, sans-serif',
          color: 'white',
          overflow: 'hidden',
        }}
      >
        {/* Gold borders */}
        <div style={{ position: 'absolute', inset: '20px', border: '3px solid #FFD700', borderRadius: '16px', opacity: 0.6 }} />
        <div style={{ position: 'absolute', inset: '30px', border: '1px solid rgba(255,215,0,0.2)', borderRadius: '12px' }} />
        {/* Corner decorations */}
        <div style={{ position: 'absolute', top: '40px', left: '40px', fontSize: '32px' }}>🍌</div>
        <div style={{ position: 'absolute', top: '40px', right: '40px', fontSize: '32px' }}>🍌</div>
        <div style={{ position: 'absolute', bottom: '40px', left: '40px', fontSize: '32px' }}>🍌</div>
        <div style={{ position: 'absolute', bottom: '40px', right: '40px', fontSize: '32px' }}>🍌</div>
        {/* Content */}
        <div style={{ textAlign: 'center', position: 'relative', zIndex: 1, paddingTop: '40px' }}>
          <div style={{ fontSize: '16px', color: 'rgba(255,215,0,0.6)', letterSpacing: '4px', textTransform: 'uppercase', fontWeight: 600 }}>
            Official Certificate of Banana Excellence
          </div>
          <div style={{ fontSize: '48px', fontWeight: 900, marginTop: '20px', color: '#FFD700' }}>
            BananaScore™
          </div>
          <div style={{ fontSize: '14px', color: 'rgba(255,255,255,0.3)', marginTop: '8px' }}>
            Established in the pursuit of banana perfection
          </div>
          <div style={{ marginTop: '40px' }}>
            <div style={{ fontSize: '120px', fontWeight: 900, color: '#FFD700', lineHeight: 1 }}>
              {result?.score?.toFixed(2) || '0.00'}
            </div>
            <div style={{ fontSize: '16px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>out of 10.00</div>
          </div>
          <div style={{ marginTop: '24px' }}>
            <span style={{
              display: 'inline-block',
              padding: '6px 20px',
              borderRadius: '20px',
              background: 'rgba(255,215,0,0.15)',
              border: '1px solid rgba(255,215,0,0.3)',
              color: '#FFD700',
              fontSize: '14px',
              fontWeight: 700
            }}>
              {scoreInfo?.emoji} {scoreInfo?.label}
            </span>
          </div>
          <div style={{ fontSize: '18px', color: 'rgba(255,215,0,0.7)', marginTop: '24px', fontStyle: 'italic', maxWidth: '600px', margin: '24px auto 0', lineHeight: 1.5 }}>
            "{result?.commentary || ''}"
          </div>
          <div style={{ marginTop: '40px', fontSize: '13px', color: 'rgba(255,255,255,0.25)' }}>
            Certified on {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
          <div style={{ marginTop: '12px', fontSize: '12px', color: 'rgba(255,215,0,0.3)' }}>
            🍌 Where Every Banana Finds Its Rating 🍌
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
