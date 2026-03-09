#!/usr/bin/env python3

import requests
import json
import base64
import time
from PIL import Image, ImageDraw
import io

# Test configuration
BASE_URL = "https://banana-critic.preview.emergentagent.com/api"
TEST_USER_ID = "test-user-banana-critic-2024"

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
            print(f"Data: {json.dumps(data, indent=2)}")
        
        if method == 'GET':
            response = requests.get(url, params=params, timeout=30)
        elif method == 'POST':
            response = requests.post(url, json=data, timeout=60)  # Longer timeout for image processing
        else:
            raise ValueError(f"Unsupported method: {method}")
            
        print(f"Status: {response.status_code}")
        
        try:
            response_data = response.json()
            print(f"Response: {json.dumps(response_data, indent=2)}")
        except:
            print(f"Response (text): {response.text}")
            response_data = {"error": "Invalid JSON response", "text": response.text}
            
        return response.status_code, response_data
        
    except Exception as e:
        print(f"❌ ERROR: {str(e)}")
        return None, {"error": str(e)}

def main():
    print("🍌 BananaScore Backend API Test Suite")
    print("=" * 50)
    
    test_results = {}
    
    # Test 1: Root endpoint (basic connectivity)
    print("\n1. Testing Root Endpoint")
    status, data = test_api_endpoint('GET', '/')
    test_results['root'] = {'status': status, 'working': status == 200}
    
    # Test 2: Register User
    print("\n2. Testing User Registration")
    register_data = {"userId": TEST_USER_ID}
    status, data = test_api_endpoint('POST', '/register-user', register_data)
    test_results['register_user'] = {
        'status': status, 
        'working': status == 200 and 'user' in data,
        'data': data
    }
    
    if test_results['register_user']['working']:
        print("✅ User registration successful")
    else:
        print("❌ User registration failed")
    
    # Test 3: Check User
    print("\n3. Testing User Check")
    status, data = test_api_endpoint('GET', '/check-user', params={'userId': TEST_USER_ID})
    test_results['check_user'] = {
        'status': status,
        'working': status == 200 and 'user' in data and data['user'] is not None,
        'data': data
    }
    
    if test_results['check_user']['working']:
        print("✅ User check successful")
        user_data = data['user']
        print(f"User isPremium: {user_data.get('isPremium')}")
        print(f"User ratingsToday: {user_data.get('ratingsToday')}")
    else:
        print("❌ User check failed")
    
    # Test 4: Analyze Banana (Core Feature)
    print("\n4. Testing Banana Analysis (Core Feature)")
    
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
    test_results['analyze_banana'] = {
        'status': status,
        'working': status == 200 and 'score' in data and 'commentary' in data,
        'data': data
    }
    
    if test_results['analyze_banana']['working']:
        print("✅ Banana analysis successful")
        print(f"Score: {data.get('score')}")
        print(f"Commentary: {data.get('commentary')}")
        print(f"Breakdown visible: {data.get('breakdown') is not None}")
        print(f"User isPremium: {data.get('isPremium')}")
        
        # Check if image was uploaded to Cloudinary
        if 'imageUrl' in data and data['imageUrl']:
            print("✅ Image uploaded to Cloudinary")
        else:
            print("⚠️ No Cloudinary URL returned")
            
    else:
        print("❌ Banana analysis failed")
    
    # Test 5: Rate Limiting (try analyze again immediately)
    print("\n5. Testing Rate Limiting (Second Analysis)")
    
    # Create another test image
    test_image_2 = create_test_banana_image()
    analyze_data_2 = {
        "userId": TEST_USER_ID,
        "image": test_image_2,
        "mimeType": "image/jpeg"
    }
    
    status, data = test_api_endpoint('POST', '/analyze-banana', analyze_data_2)
    test_results['rate_limiting'] = {
        'status': status,
        'working': status == 429 and data.get('limitReached') == True,
        'data': data
    }
    
    if test_results['rate_limiting']['working']:
        print("✅ Rate limiting working correctly (429 status)")
        print(f"Limit message: {data.get('error')}")
    else:
        print("❌ Rate limiting not working as expected")
        if status == 200:
            print("⚠️ Second analysis was allowed (possible issue with rate limiting)")
    
    # Test 6: Create Razorpay Order
    print("\n6. Testing Razorpay Order Creation")
    order_data = {"userId": TEST_USER_ID}
    status, data = test_api_endpoint('POST', '/create-order', order_data)
    test_results['create_order'] = {
        'status': status,
        'working': status == 200 and all(key in data for key in ['orderId', 'amount', 'currency', 'key']),
        'data': data
    }
    
    if test_results['create_order']['working']:
        print("✅ Order creation successful")
        print(f"Order ID: {data.get('orderId')}")
        print(f"Amount: ₹{data.get('amount', 0) / 100}")
        print(f"Currency: {data.get('currency')}")
        print(f"Razorpay Key: {data.get('key')}")
    else:
        print("❌ Order creation failed")
    
    # Test 7: Verify Payment (Expected to fail with invalid signature)
    print("\n7. Testing Payment Verification (Expected Failure)")
    verify_data = {
        "userId": TEST_USER_ID,
        "orderId": "test_order_123",
        "paymentId": "test_payment_456",
        "signature": "invalid_signature_for_testing"
    }
    
    status, data = test_api_endpoint('POST', '/verify-payment', verify_data)
    test_results['verify_payment'] = {
        'status': status,
        'working': status == 400 and 'signature' in data.get('error', '').lower(),
        'data': data
    }
    
    if test_results['verify_payment']['working']:
        print("✅ Payment verification correctly rejects invalid signature")
        print(f"Error message: {data.get('error')}")
    else:
        print("❌ Payment verification not working correctly")
    
    # Test 8: Get Ratings History
    print("\n8. Testing Ratings History")
    status, data = test_api_endpoint('GET', '/ratings', params={'userId': TEST_USER_ID})
    test_results['ratings_history'] = {
        'status': status,
        'working': status == 200 and 'ratings' in data and isinstance(data['ratings'], list),
        'data': data
    }
    
    if test_results['ratings_history']['working']:
        print("✅ Ratings history retrieval successful")
        ratings_count = len(data.get('ratings', []))
        print(f"Total ratings found: {ratings_count}")
        
        if ratings_count > 0:
            latest_rating = data['ratings'][0]
            print(f"Latest rating score: {latest_rating.get('score')}")
            print(f"Latest rating date: {latest_rating.get('createdAt')}")
    else:
        print("❌ Ratings history retrieval failed")
    
    # Summary
    print("\n" + "=" * 50)
    print("🍌 TEST SUMMARY")
    print("=" * 50)
    
    total_tests = len(test_results)
    passing_tests = sum(1 for result in test_results.values() if result['working'])
    
    for test_name, result in test_results.items():
        status_icon = "✅" if result['working'] else "❌"
        print(f"{status_icon} {test_name}: {'PASS' if result['working'] else 'FAIL'} (Status: {result['status']})")
    
    print(f"\nOverall: {passing_tests}/{total_tests} tests passing")
    
    # Critical Issues Check
    critical_failures = []
    
    if not test_results['register_user']['working']:
        critical_failures.append("User registration not working")
    
    if not test_results['check_user']['working']:
        critical_failures.append("User check not working") 
        
    if not test_results['analyze_banana']['working']:
        critical_failures.append("Banana analysis (core feature) not working")
    
    if critical_failures:
        print(f"\n🚨 CRITICAL ISSUES FOUND:")
        for issue in critical_failures:
            print(f"   - {issue}")
    else:
        print(f"\n✅ All critical APIs are working!")
        
        # Check minor issues
        minor_issues = []
        if not test_results['rate_limiting']['working']:
            minor_issues.append("Rate limiting not functioning properly")
        if not test_results['create_order']['working']:
            minor_issues.append("Razorpay order creation issues")
        
        if minor_issues:
            print(f"\n⚠️ Minor Issues:")
            for issue in minor_issues:
                print(f"   - {issue}")
    
    return test_results

if __name__ == "__main__":
    try:
        results = main()
        print(f"\n🏁 Testing completed successfully!")
    except Exception as e:
        print(f"\n💥 Testing failed with error: {str(e)}")