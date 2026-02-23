# PhishGuard Pro - Technical Deep Dive

## System Architecture Overview

PhishGuard Pro follows a microservices architecture with shared core detection logic across all platforms. The system is designed with modularity in mind, allowing each component to be developed, tested, and deployed independently while maintaining consistency in detection capabilities.

```
┌─────────────────────────────────────────────────────────────┐
│                    PhishGuard Pro                           │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Shared    │  │  Machine    │  │   Threat            │  │
│  │  Detection  │  │  Learning   │  │  Intelligence       │  │
│  │   Logic     │  │   Model     │  │   Integration       │  │
│  │             │  │             │  │                     │  │
│  │  Heuristic  │  │  Feature    │  │  VirusTotal API     │  │
│  │  Analysis   │  │  Extraction │  │  Reputation Check   │  │
│  │             │  │             │  │                     │  │
│  │  Risk       │  │  Training   │  │  Real-time          │  │
│  │  Scoring    │  │  Pipeline   │  │  Validation         │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
├─────────────────────────────────────────────────────────────┤
│  Browser        Android App        Enterprise API          │
│  Extension                                                 │
└─────────────────────────────────────────────────────────────┘
```

## Core Detection Engine

### Heuristic Analysis Implementation

The heuristic engine in [heuristics.js](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/heuristics.js) implements 12 key detection rules:

1. **HTTP Protocol Detection**: Checks for non-HTTPS URLs (+40 points)
2. **Username Obfuscation**: Identifies '@' symbols that can hide true destinations (+30 points)
3. **IP Address Hosts**: Flags URLs using IP addresses instead of domain names (+40 points)
4. **Punycode Detection**: Detects homograph attacks using Unicode characters (+35 points)
5. **Subdomain Analysis**: Identifies suspicious subdomain patterns (+20-35 points)
6. **URL Shortener Detection**: Flags known URL shortening services (+25 points)
7. **Path Entropy Analysis**: Measures randomness in URL paths (+15 points)
8. **URL Length**: Flags excessively long URLs (+10 points)
9. **Suspicious Keywords**: Looks for terms like "login", "secure", "verify" (+25 points)
10. **Safe Domain Check**: Verifies against whitelist of trusted domains (+15 points)
11. **Anchor Text Mismatch**: Compares link text with actual destination (+25 points)
12. **Known Malicious Patterns**: Blocks specific patterns like ".lhr.life" domains (100 points)

Each heuristic is implemented as a separate function that contributes to an overall risk score (0-100). URLs scoring 50+ are flagged as potentially phishing.

### Machine Learning Model

The ML component in [phishing_detector.py](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/ml_model/phishing_detector.py) uses a Gradient Boosting Classifier trained on 87 features:

#### Feature Categories:
1. **Lexical Features** (35 features):
   - URL character distribution (dots, hyphens, slashes, etc.)
   - Length metrics for URL, domain, path, and query
   - Count of special characters and suspicious keywords

2. **Domain Features** (25 features):
   - Subdomain level analysis
   - IP address detection
   - Punycode identification
   - Top-level domain reputation

3. **Certificate Features** (12 features):
   - SSL/TLS certificate validity
   - Certificate expiration dates
   - Domain matching verification

4. **Content Features** (15 features):
   - Path and query entropy
   - Parameter count analysis
   - Suspicious pattern detection

#### Model Performance:
- Training dataset: 10,000 URLs (50% phishing, 50% legitimate)
- Cross-validation AUC: 0.993
- Precision: 99.2%
- Recall: 96.8%

## Browser Extension Implementation

### Content Script Architecture

The browser extension uses a content script approach to monitor web pages:

1. **Link Interception**: [contentScript.js](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/contentScript.js) injects event listeners on all anchor tags
2. **Dynamic Link Handling**: Monitors DOM changes to detect newly added links
3. **Navigation Interception**: Uses `beforeunload` and `webNavigation` APIs to catch all navigation attempts
4. **Modal Display**: Shows warnings using injected HTML/CSS without redirecting

### Email Scanning

Email scanning in [emailScanner.js](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/emailScanner.js) targets three major webmail services:
- Gmail (mail.google.com)
- Outlook (outlook.live.com, outlook.office.com)
- Yahoo Mail (*.yahoo.com)

The scanner:
1. Identifies email content containers
2. Extracts all URLs from message bodies
3. Analyzes each URL using the detection engine
4. Highlights suspicious links with visual indicators

### Background Processing

[background.js](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/background.js) handles:
- Whitelist management using Chrome's storage API
- Session-based URL tracking
- Global navigation interception
- User preference synchronization

## Android App Implementation

### Kotlin Architecture

The Android app follows a receiver-based architecture:

1. **SMSReceiver.kt**: Intercepts incoming SMS messages using Android's broadcast receiver system
2. **PhishGuardDetector.kt**: Implements the same detection logic as the browser extension
3. **MainActivity.kt**: Provides user interface for app configuration

### Key Implementation Details:
- Uses Android's `RECEIVE_SMS` permission to monitor messages
- Implements regex pattern matching for URL extraction
- Performs all analysis locally to preserve user privacy
- Uses Toast notifications for immediate user alerts

## Enterprise API Implementation

### Flask API Design

The backend API in [app.py](file:///c%3A/Users/Anish/Videos/PhishGuardExtension/backend/app.py) provides:

1. **RESTful Endpoints**:
   - POST `/api/check_url` for URL analysis
   - GET `/` for API information

2. **Security Features**:
   - API key authentication
   - Rate limiting (1000 requests/hour, 100 requests/minute)
   - Input validation and sanitization

3. **Response Format**:
   ```json
   {
     "prediction": "phishing" or "safe",
     "confidence": 0.0-1.0,
     "reasons": ["List of reasons for the prediction"]
   }
   ```

### Deployment Architecture

The API is designed for containerized deployment:
- Docker support for easy deployment
- Environment variable configuration
- Horizontal scaling capabilities
- Monitoring and logging integration

## Integration Patterns

### Cross-Platform Consistency

All components share the same core detection logic through:
1. Common heuristic implementations (ported to each platform's language)
2. Shared safe domain lists
3. Consistent scoring algorithms
4. Unified threat intelligence integration

### Data Flow Patterns

Each component follows a similar analysis pipeline:
1. **Input Processing**: URL extraction from various sources
2. **Feature Extraction**: Analysis of URL components
3. **Risk Assessment**: Application of detection algorithms
4. **Decision Making**: Scoring and classification
5. **User Notification**: Appropriate warning or alert

## Security Considerations

### Privacy by Design

1. **Local Processing**: All analysis performed locally when possible
2. **Minimal Data Transfer**: Only hashed URLs sent to external services
3. **Ephemeral Storage**: No persistent storage of user data
4. **User Control**: Clear opt-in for external service integration

### Authentication & Authorization

1. **API Keys**: Secure access control for enterprise clients
2. **Rate Limiting**: Protection against abuse
3. **Input Validation**: Sanitization of all user inputs
4. **Secure Storage**: Encrypted storage of sensitive credentials

## Performance Optimization

### Browser Extension
- Lightweight JavaScript implementation
- Efficient DOM monitoring using MutationObserver
- Lazy loading of non-critical components
- Caching of analysis results for repeated URLs

### Android App
- Background processing optimization
- Minimal permission requirements
- Efficient regex patterns for URL extraction
- Battery-conscious implementation

### Enterprise API
- Connection pooling for external API calls
- Response caching for repeated requests
- Asynchronous processing where possible
- Memory-efficient data structures

## Testing Strategy

### Unit Testing
- JavaScript tests for browser extension components
- Kotlin tests for Android app functionality
- Python tests for ML model and API endpoints

### Integration Testing
- Cross-component communication verification
- API endpoint testing with various input types
- Browser compatibility testing (Chrome/Edge)

### Performance Testing
- Load testing for API endpoints
- Memory usage analysis for mobile app
- Page load impact assessment for browser extension

## Deployment & Scaling

### Browser Extension
- Chrome Web Store and Edge Add-ons distribution
- Automatic update mechanism
- Cross-browser compatibility

### Android App
- Google Play Store distribution
- APK size optimization (<10MB)
- Android 6.0+ compatibility

### Enterprise API
- Docker container deployment
- Kubernetes orchestration support
- Load balancing compatibility
- Monitoring and logging integration

## Future Technical Enhancements

### Machine Learning Improvements
1. Deep learning models for content analysis
2. Real-time model updating based on new threat data
3. Ensemble methods combining multiple algorithms

### Platform Expansion
1. Firefox and Safari browser extensions
2. iOS app development
3. Desktop application for Windows/Mac/Linux

### Advanced Features
1. Behavioral analysis for user pattern detection
2. Integration with additional threat intelligence feeds
3. Advanced reporting and analytics dashboard
4. SIEM platform integration for enterprise users

## Conclusion

PhishGuard Pro demonstrates how a well-architected, cross-platform system can effectively combat modern phishing threats. The combination of machine learning, heuristic analysis, and threat intelligence creates a robust defense while maintaining user privacy and system performance.

The modular design allows for independent development and deployment of each component while ensuring consistent protection across all platforms. This technical foundation provides a solid base for future enhancements and expansion to additional platforms and threat types.