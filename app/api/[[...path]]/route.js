import { MongoClient } from 'mongodb'
import { v4 as uuidv4 } from 'uuid'
import { NextResponse } from 'next/server'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { v2 as cloudinary } from 'cloudinary'
import Razorpay from 'razorpay'
import crypto from 'crypto'

// MongoDB connection
let client
let db

async function connectToMongo() {
  if (!client) {
    client = new MongoClient(process.env.MONGO_URL)
    await client.connect()
    db = client.db(process.env.DB_NAME)
  }
  return db
}

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

// Gemini AI config
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)

// Razorpay config
let razorpayInstance
try {
  razorpayInstance = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  })
} catch (err) {
  console.error('Razorpay init error:', err)
}

// CORS helper
function handleCORS(response) {
  response.headers.set('Access-Control-Allow-Origin', process.env.CORS_ORIGINS || '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  response.headers.set('Access-Control-Allow-Credentials', 'true')
  return response
}

export async function OPTIONS() {
  return handleCORS(new NextResponse(null, { status: 200 }))
}

async function handleRoute(request, { params }) {
  const { path = [] } = params
  const route = `/${path.join('/')}`
  const method = request.method

  try {
    const db = await connectToMongo()

    // Root endpoint
    if ((route === '/' || route === '/root') && method === 'GET') {
      return handleCORS(NextResponse.json({ message: 'BananaScore API v1.0 🍌' }))
    }

    // Register user
    if (route === '/register-user' && method === 'POST') {
      const body = await request.json()
      const { userId } = body

      if (!userId) {
        return handleCORS(NextResponse.json({ error: 'userId required' }, { status: 400 }))
      }

      const existingUser = await db.collection('users').findOne({ id: userId })
      if (existingUser) {
        const { _id, ...user } = existingUser
        return handleCORS(NextResponse.json({ user }))
      }

      const user = {
        id: userId,
        isPremium: false,
        ratingsToday: 0,
        lastRatingDate: null,
        totalRatings: 0,
        createdAt: new Date()
      }

      await db.collection('users').insertOne(user)
      const { _id, ...cleanUser } = user
      return handleCORS(NextResponse.json({ user: cleanUser }))
    }

    // Check user
    if (route === '/check-user' && method === 'GET') {
      const url = new URL(request.url)
      const userId = url.searchParams.get('userId')

      if (!userId) {
        return handleCORS(NextResponse.json({ error: 'userId required' }, { status: 400 }))
      }

      const user = await db.collection('users').findOne({ id: userId })
      if (!user) {
        return handleCORS(NextResponse.json({ user: null }))
      }

      // Reset daily count if new day
      const today = new Date().toDateString()
      if (user.lastRatingDate !== today) {
        await db.collection('users').updateOne(
          { id: userId },
          { $set: { ratingsToday: 0, lastRatingDate: today } }
        )
        user.ratingsToday = 0
      }

      const { _id, ...cleanUser } = user
      return handleCORS(NextResponse.json({ user: cleanUser }))
    }

    // Analyze banana
    if (route === '/analyze-banana' && method === 'POST') {
      const body = await request.json()
      const { userId, image, mimeType } = body

      if (!image || !userId) {
        return handleCORS(NextResponse.json({ error: 'Image and userId required' }, { status: 400 }))
      }

      // Check user limits
      let user = await db.collection('users').findOne({ id: userId })
      if (!user) {
        // Auto-register
        user = {
          id: userId,
          isPremium: false,
          ratingsToday: 0,
          lastRatingDate: null,
          totalRatings: 0,
          createdAt: new Date()
        }
        await db.collection('users').insertOne(user)
      }

      const today = new Date().toDateString()
      const ratingsToday = user.lastRatingDate === today ? user.ratingsToday : 0

      if (!user.isPremium && ratingsToday >= 1) {
        return handleCORS(NextResponse.json({
          error: 'Daily banana rating limit reached. Upgrade to Premium to rate more bananas! 🍌',
          limitReached: true
        }, { status: 429 }))
      }

      // Upload to Cloudinary
      let cloudinaryUrl = null
      try {
        const uploadResult = await cloudinary.uploader.upload(
          `data:${mimeType || 'image/jpeg'};base64,${image}`,
          { folder: 'banana-scores', resource_type: 'auto' }
        )
        cloudinaryUrl = uploadResult.secure_url
      } catch (err) {
        console.error('Cloudinary upload error:', err.message)
      }

      // Analyze with Gemini Vision (with retry logic for rate limits)
      const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' })

      const prompt = `You are an expert banana critic with a PhD in Bananology from the prestigious Banana University. Analyze the banana in this image and rate it from 1.00 to 10.00.

Evaluate these categories (each 1.0-10.0):
- color: How perfect is the yellow? Consider ripeness stage, evenness, and vibrancy
- bruise_level: 10 means absolutely pristine, 1 means this banana has seen better days
- curve: Is this banana blessed with an aesthetically pleasing curve?

If there is NO banana in the image, give score 0.00 and roast the user for not uploading a banana.

Return ONLY valid JSON (no markdown, no code blocks, no extra text):
{"score": 8.73, "commentary": "This banana is dangerously close to greatness.", "breakdown": {"color": 9.1, "bruise_level": 7.8, "curve": 8.4}}

The commentary must be 1-2 sentences, sarcastic, witty, and hilarious. Channel your inner Gordon Ramsay reviewing bananas. Be creative and unique each time.`

      // Retry function for Gemini API
      const callGeminiWithRetry = async (maxRetries = 3) => {
        for (let attempt = 0; attempt < maxRetries; attempt++) {
          try {
            const res = await model.generateContent([
              prompt,
              {
                inlineData: {
                  data: image,
                  mimeType: mimeType || 'image/jpeg'
                }
              }
            ])
            return res
          } catch (err) {
            console.error(`Gemini attempt ${attempt + 1} failed:`, err.message)
            if (attempt < maxRetries - 1 && (err.message?.includes('429') || err.message?.includes('quota') || err.message?.includes('Too Many'))) {
              const delay = Math.pow(2, attempt + 1) * 2000 // 4s, 8s, 16s
              console.log(`Retrying in ${delay}ms...`)
              await new Promise(r => setTimeout(r, delay))
            } else {
              throw err
            }
          }
        }
      }

      const result = await callGeminiWithRetry()
      let responseText = result.response.text()
      // Clean up response - remove markdown code blocks if present
      responseText = responseText.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim()

      let analysis
      try {
        analysis = JSON.parse(responseText)
      } catch (parseErr) {
        // Try to extract JSON from text
        const jsonMatch = responseText.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          analysis = JSON.parse(jsonMatch[0])
        } else {
          console.error('Failed to parse AI response:', responseText)
          return handleCORS(NextResponse.json({
            error: 'AI had trouble analyzing this image. Please try again.'
          }, { status: 500 }))
        }
      }

      // Ensure score is a number
      analysis.score = parseFloat(analysis.score) || 0
      if (analysis.breakdown) {
        analysis.breakdown.color = parseFloat(analysis.breakdown.color) || 0
        analysis.breakdown.bruise_level = parseFloat(analysis.breakdown.bruise_level) || 0
        analysis.breakdown.curve = parseFloat(analysis.breakdown.curve) || 0
      }

      // Update user ratings
      await db.collection('users').updateOne(
        { id: userId },
        {
          $set: { lastRatingDate: today },
          $inc: { ratingsToday: 1, totalRatings: 1 }
        }
      )

      // Store rating
      const rating = {
        id: uuidv4(),
        userId,
        score: analysis.score,
        commentary: analysis.commentary,
        breakdown: analysis.breakdown,
        imageUrl: cloudinaryUrl,
        createdAt: new Date()
      }
      await db.collection('ratings').insertOne(rating)

      const { _id, ...cleanRating } = rating
      return handleCORS(NextResponse.json({
        ...cleanRating,
        isPremium: user.isPremium,
        breakdown: user.isPremium ? analysis.breakdown : null
      }))
    }

    // Create Razorpay order
    if (route === '/create-order' && method === 'POST') {
      const body = await request.json()
      const { userId } = body

      if (!razorpayInstance) {
        return handleCORS(NextResponse.json({ error: 'Payment service unavailable' }, { status: 503 }))
      }

      const order = await razorpayInstance.orders.create({
        amount: 49900, // ₹499 in paise
        currency: 'INR',
        receipt: `banana_${Date.now()}`,
        notes: { userId }
      })

      // Store order
      await db.collection('payments').insertOne({
        id: uuidv4(),
        userId,
        orderId: order.id,
        amount: 49900,
        currency: 'INR',
        status: 'created',
        createdAt: new Date()
      })

      return handleCORS(NextResponse.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        key: process.env.RAZORPAY_KEY_ID
      }))
    }

    // Verify payment
    if (route === '/verify-payment' && method === 'POST') {
      const body = await request.json()
      const { userId, orderId, paymentId, signature } = body

      // Verify signature
      const generated = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest('hex')

      if (generated !== signature) {
        return handleCORS(NextResponse.json({ error: 'Invalid payment signature' }, { status: 400 }))
      }

      // Update user to premium
      await db.collection('users').updateOne(
        { id: userId },
        { $set: { isPremium: true, premiumSince: new Date() } }
      )

      // Update payment record
      await db.collection('payments').updateOne(
        { orderId },
        { $set: { paymentId, signature, status: 'paid', paidAt: new Date() } }
      )

      return handleCORS(NextResponse.json({ success: true, message: 'Welcome to BananaScore Premium! 🍌👑' }))
    }

    // Get user ratings history
    if (route === '/ratings' && method === 'GET') {
      const url = new URL(request.url)
      const userId = url.searchParams.get('userId')

      if (!userId) {
        return handleCORS(NextResponse.json({ error: 'userId required' }, { status: 400 }))
      }

      const ratings = await db.collection('ratings')
        .find({ userId })
        .sort({ createdAt: -1 })
        .limit(20)
        .toArray()

      const cleanRatings = ratings.map(({ _id, ...rest }) => rest)
      return handleCORS(NextResponse.json({ ratings: cleanRatings }))
    }

    // Route not found
    return handleCORS(NextResponse.json(
      { error: `Route ${route} not found` },
      { status: 404 }
    ))

  } catch (error) {
    console.error('API Error:', error)
    return handleCORS(NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    ))
  }
}

export const GET = handleRoute
export const POST = handleRoute
export const PUT = handleRoute
export const DELETE = handleRoute
export const PATCH = handleRoute
