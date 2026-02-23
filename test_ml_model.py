import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'ml_model'))

from ml_model.phishing_detector import PhishingDetector

def test_phishing_detector():
    """Test the phishing detector with various URLs"""
    detector = PhishingDetector()
    
    # Test URLs
    test_cases = [
        # Safe domains
        ("https://google.com", "safe"),
        ("https://youtube.com", "safe"),
        ("https://github.com", "safe"),
        ("https://microsoft.com", "safe"),
        ("https://apple.com", "safe"),
        ("https://netflix.com", "safe"),
        ("https://spotify.com", "safe"),
        ("https://amazon.com", "safe"),
        ("https://paypal.com", "safe"),
        
        # Suspicious but legitimate
        ("https://accounts.google.com", "safe"),
        ("https://login.microsoft.com", "safe"),
        ("https://secure.paypal.com", "safe"),
        
        # Clearly phishing
        ("http://example.lhr.life/login", "phishing"),
        ("http://192.168.1.1/admin", "phishing"),
        ("http://www.google.com@evil.com", "phishing"),
        ("https://bit.ly/suspicious", "phishing"),
        
        # Edge cases
        ("https://secure-bankofamerica.com", "phishing"),
        ("https://goog1e.com", "phishing"),  # Character substitution
        ("https://youtuba.com", "phishing"),  # Typosquatting
    ]
    
    print("Testing PhishGuard Pro Phishing Detector")
    print("=" * 50)
    
    correct_predictions = 0
    total_tests = len(test_cases)
    
    for url, expected in test_cases:
        result = detector.predict(url)
        predicted = result['prediction']
        
        # Check if prediction is correct
        is_correct = predicted == expected
        if is_correct:
            correct_predictions += 1
            
        # Display result
        status = "✓" if is_correct else "✗"
        print(f"{status} {url}")
        print(f"   Expected: {expected}, Predicted: {predicted} (confidence: {result['confidence']:.3f})")
        
        # Show reasons for phishing predictions
        if predicted == 'phishing':
            print(f"   Reasons: {', '.join(result['reasons'])}")
        
        print()
    
    # Calculate accuracy
    accuracy = (correct_predictions / total_tests) * 100
    print(f"Accuracy: {correct_predictions}/{total_tests} ({accuracy:.1f}%)")
    
    # Test certificate checking
    print("\nTesting Certificate Validation:")
    print("-" * 30)
    cert_test_urls = [
        "https://google.com",
        "https://expired.badssl.com",
        "http://example.com"  # No HTTPS
    ]
    
    for url in cert_test_urls:
        cert_result = detector.check_certificate(url)
        print(f"{url}: {'Valid' if cert_result['valid'] else 'Invalid'} - {cert_result['reason']}")

if __name__ == "__main__":
    test_phishing_detector()