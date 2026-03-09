#!/usr/bin/env python3

import requests
import json
import base64
import time
from PIL import Image, ImageDraw
import io

# Test configuration
BASE_URL = "https://banana-critic.preview.emergentagent.com/api"
TEST_USER_ID = "test-user-banana-quick-2024"

def create_test_banana_image():
    """Create a test banana-like image with visual content"""
    # Create a 300x400 image with banana-like colors and shapes
    img = Image.new('RGB', (300, 400), color='white')
    draw = ImageDraw.Draw(img)
    
    # Draw banana shape with gradient-like effect
    # Banana body (yellow)
    draw.ellipse([50, 50, 250, 350], fill='#FFD700')  # Golden yellow
    draw.ellipse([60, 60, 240, 340], fill='#FFEF94')  # Light yellow
    
    # Add some brown spots (ripeness indicators)
    draw.ellipse([80, 120, 100, 140], fill='#8B4513')  # Brown spot
    draw.ellipse([180, 200, 200, 220], fill='#8B4513')  # Brown spot
    draw.ellipse([120, 280, 140, 300], fill='#8B4513')  # Brown spot
    
    # Add stem area (green/brown)
    draw.ellipse([140, 40, 160, 70], fill='#228B22')  # Green stem
    
    # Add some texture lines
    draw.line([70, 100, 230, 120], fill='#DAA520', width=2)
    draw.line([70, 150, 230, 170], fill='#DAA520', width=2)
    draw.line([70, 200, 230, 220], fill='#DAA520', width=2)
    
    # Convert to base64
    buffer = io.BytesIO()
    img.save(buffer, format='JPEG', quality=85)
    img_data = buffer.getvalue()
    return base64.b64encode(img_data).decode('utf-8')

def test_api_endpoint(method, endpoint, data=None, params=None):
    """Generic API test function"""
    url = f"{BASE_URL}{endpoint}"
    
    try:
        print(f"\n🔍 Testing {method} {endpoint}")
        print(f"URL: {url}")
        
        if data:
            print(f"Data keys: {list(data.keys())}")
        
        if method == 'GET':
            response = requests.get(url, params=params, timeout=30)
        elif method == 'POST':
            response = requests.post(url, json=data, timeout=90)  # Longer timeout for image processing
        else:
            raise ValueError(f"Unsupported method: {method}")
            
        print(f"Status: {response.status_code}")
        
        try:
            response_data = response.json()
            print(f"Response keys: {list(response_data.keys())}")
            if 'error' in response_data:
                print(f"Error: {response_data['error'][:200]}...")
        except:
            print(f"Response (text): {response.text[:200]}")
            response_data = {"error": "Invalid JSON response", "text": response.text}
            
        return response.status_code, response_data
        
    except Exception as e:
        print(f"❌ ERROR: {str(e)}")
        return None, {"error": str(e)}

def main():
    print("🍌 Quick Banana Analysis Test")
    print("=" * 40)
    
    # Test 1: Register User first
    print("\n1. Testing User Registration")
    register_data = {"userId": TEST_USER_ID}
    status, data = test_api_endpoint('POST', '/register-user', register_data)
    
    if status == 200:
        print("✅ User registered")
    else:
        print("❌ User registration failed")
        return
    
    # Test 2: Analyze Banana
    print("\n2. Testing Banana Analysis (Core Feature)")
    
    # Create test banana image
    print("Generating test banana image...")
    banana_image_b64 = create_test_banana_image()
    print(f"Image size: {len(banana_image_b64)} characters")
    
    analyze_data = {
        "userId": TEST_USER_ID,
        "image": banana_image_b64,
        "mimeType": "image/jpeg"
    }
    
    status, data = test_api_endpoint('POST', '/analyze-banana', analyze_data)
    
    if status == 200:
        print("✅ Banana analysis successful!")
        print(f"Score: {data.get('score')}")
        print(f"Commentary: {data.get('commentary')}")
        print(f"Breakdown visible: {data.get('breakdown') is not None}")
        print(f"User isPremium: {data.get('isPremium')}")
        
        # Check if image was uploaded to Cloudinary
        if 'imageUrl' in data and data['imageUrl']:
            print("✅ Image uploaded to Cloudinary")
        else:
            print("⚠️ No Cloudinary URL returned")
            
        return True
    else:
        print("❌ Banana analysis failed")
        if 'error' in data:
            print(f"Error: {data['error']}")
        return False

if __name__ == "__main__":
    try:
        success = main()
        if success:
            print(f"\n🎉 Core feature test PASSED!")
        else:
            print(f"\n💥 Core feature test FAILED!")
    except Exception as e:
        print(f"\n💥 Testing failed with error: {str(e)}")