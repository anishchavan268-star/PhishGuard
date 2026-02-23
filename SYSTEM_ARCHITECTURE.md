# PhishGuard Cross-Platform System Architecture

This document describes the architecture and integration of the three components that make up the PhishGuard cross-platform phishing detection system.

## System Overview

PhishGuard is a comprehensive phishing detection system with three integrated components:

1. **Browser Extension** - Frontend protection for web browsing and webmail
2. **Android App** - Mobile protection for SMS messages
3. **Enterprise API** - Backend service for enterprise integration

All components share the same core phishing detection logic to ensure consistent protection across platforms.

## Component Architecture

### 1. Browser Extension

```
┌─────────────────────────────────────────────┐
│           Browser Extension                 │
├─────────────────────────────────────────────┤
│  Content Script                             │
│  ├── Link Interception                      │
│  ├── Heuristic Analysis                     │
│  └── Modal Warning Display                  │
│                                             │
│  Email Scanner                              │
│  ├── Webmail DOM Scanning                   │
│  ├── Link Extraction                        │
│  ├── Backend Verification (Optional)        │
│  └── Visual Link Highlighting               │
│                                             │
│  Background Script                          │
│  ├── Whitelist Management                   │
│  └── Storage Synchronization                │
│                                             │
│  Heuristics Engine (Shared)                 │
│  ├── URL Scoring Algorithm                  │
│  ├── Phishing Pattern Detection             │
│  └── Confidence Scoring                     │
└─────────────────────────────────────────────┘
```

#### Key Features

- **Real-time Link Protection**: Intercepts all link clicks and analyzes URLs before navigation
- **Webmail Integration**: Scans Gmail, Outlook, and Yahoo Mail for phishing links
- **Visual Warnings**: Highlights suspicious links with warning icons and tooltips
- **Modal Confirmation**: Shows detailed warnings before navigating to suspicious URLs
- **Whitelist Management**: Allows users to bypass checks for trusted domains

#### Supported Webmail Services

- Gmail (mail.google.com)
- Outlook (outlook.live.com, outlook.office.com)
- Yahoo Mail (*.yahoo.com)

### 2. Android App

```
┌─────────────────────────────────────────────┐
│              Android App                    │
├─────────────────────────────────────────────┤
│  SMS Receiver                               │
│  ├── Incoming Message Interception          │
│  ├── URL Extraction                         │
│  └── Phishing Analysis Trigger              │
│                                             │
│  Phishing Detector                          │
│  ├── Local Heuristic Analysis               │
│  ├── Backend API Integration (Optional)     │
│  └── Confidence Scoring                     │
│                                             │
│  Notification System                        │
│  ├── Alert Generation                       │
│  ├── User Warning Display                   │
│  └── Action Recommendations                 │
│                                             │
│  Heuristics Engine (Shared)                 │
│  ├── URL Scoring Algorithm                  │
│  ├── Phishing Pattern Detection             │
│  └── Confidence Scoring                     │
└─────────────────────────────────────────────┘
```

#### Key Features

- **SMS Monitoring**: Automatically scans incoming SMS messages for URLs
- **Real-time Alerts**: Notifies users immediately when phishing links are detected
- **Detailed Warnings**: Shows reasons why a link was flagged as suspicious
- **Privacy Focused**: All analysis performed locally on the device
- **Permission Control**: Users control what data the app can access

#### Required Permissions

- `RECEIVE_SMS` - To monitor incoming messages
- `READ_SMS` - To analyze existing messages (optional)
- `INTERNET` - To communicate with backend API (if enabled)

### 3. Enterprise API

```
┌─────────────────────────────────────────────┐
│            Enterprise API                   │
├─────────────────────────────────────────────┤
│  REST Endpoint                              │
│  ├── URL Validation                         │
│  ├── JSON Request/Response                  │
│  └── Rate Limiting                          │
│                                             │
│  Authentication Layer                       │
│  ├── API Key Verification                   │
│  ├── Client Identification                  │
│  └── Access Control                         │
│                                             │
│  Phishing Detector                          │
│  ├── Heuristic Analysis                     │
│  ├── Confidence Scoring                     │
│  └── Reason Generation                      │
│                                             │
│  Heuristics Engine (Shared)                 │
│  ├── URL Scoring Algorithm                  │
│  ├── Phishing Pattern Detection             │
│  └── Confidence Scoring                     │
└─────────────────────────────────────────────┘
```

#### Key Features

- **RESTful Interface**: Simple HTTP API for integration
- **API Key Security**: Secure authentication for enterprise clients
- **Rate Limiting**: Protection against abuse and denial of service
- **Enterprise Scale**: Designed to handle high-volume requests
- **Detailed Responses**: Provides confidence scores and reasoning

#### API Endpoint

**POST** `/api/check_url`

Request:
```json
{
  "url": "https://example.com"
}
```

Response:
```json
{
  "prediction": "phishing" or "safe",
  "confidence": 0.0-1.0,
  "reasons": ["List of reasons for the prediction"]
}
```

## Shared Heuristics Engine

All three components use the same core phishing detection logic to ensure consistent protection:

1. **Protocol Analysis** - Checks for HTTP vs HTTPS
2. **URL Structure** - Identifies suspicious patterns like @ symbols
3. **Domain Analysis** - Detects IP addresses, punycode, and suspicious subdomains
4. **Content Analysis** - Evaluates path/query entropy and URL length
5. **Known Patterns** - Blocks specific malicious domains like .lhr.life
6. **Reputation Checks** - Identifies URL shorteners and known bad actors

## Data Flow

### Browser Extension Flow

```
1. User clicks link
        ↓
2. Content script intercepts click
        ↓
3. Heuristics engine analyzes URL
        ↓
4. If suspicious → Show modal warning
        ↓
5. User chooses to proceed or cancel
```

### Email Scanning Flow

```
1. Webmail page loads
        ↓
2. Email scanner identifies message content
        ↓
3. URLs extracted from message
        ↓
4. Each URL analyzed by heuristics engine
        ↓
5. Suspicious links highlighted with warnings
```

### Android App Flow

```
1. SMS received
        ↓
2. SMS receiver intercepts message
        ↓
3. URLs extracted from message content
        ↓
4. Each URL analyzed by heuristics engine
        ↓
5. Suspicious links trigger notifications
```

### Enterprise API Flow

```
1. Client sends URL for analysis
        ↓
2. API validates authentication
        ↓
3. Rate limiter checks request frequency
        ↓
4. Heuristics engine analyzes URL
        ↓
5. JSON response sent to client
```

## Security Considerations

### Privacy

- **Browser Extension**: All analysis performed locally, no data transmitted
- **Android App**: Message content processed locally, optional backend verification
- **Enterprise API**: Only URLs are analyzed, no message content stored

### Authentication

- **API Keys**: Secure access control for enterprise clients
- **Rate Limiting**: Protection against abuse and denial of service attacks
- **Input Validation**: Protection against malformed requests

### Data Handling

- **No PII Storage**: No personally identifiable information is stored
- **Ephemeral Processing**: URLs are analyzed and discarded immediately
- **Secure Transmission**: All API communication over HTTPS

## Integration Examples

### Browser Extension Integration

The browser extension automatically integrates with web browsing and requires no additional setup for basic protection.

For email scanning:
1. Navigate to supported webmail service
2. PhishGuard automatically scans messages
3. Suspicious links are highlighted with warnings

### Android App Integration

1. Install the PhishGuard app
2. Grant SMS permissions
3. PhishGuard automatically monitors incoming messages
4. Suspicious links trigger notifications

### Enterprise API Integration

Python example:
```python
import requests

response = requests.post(
    'https://api.phishguard.com/api/check_url',
    headers={'X-API-Key': 'YOUR_API_KEY'},
    json={'url': 'https://example.com'}
)

result = response.json()
if result['prediction'] == 'phishing':
    print(f"Phishing detected with {result['confidence']} confidence")
    print("Reasons:", ", ".join(result['reasons']))
```

JavaScript example:
```javascript
fetch('https://api.phishguard.com/api/check_url', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'YOUR_API_KEY'
  },
  body: JSON.stringify({url: 'https://example.com'})
})
.then(response => response.json())
.then(data => {
  if (data.prediction === 'phishing') {
    console.log(`Phishing detected with ${data.confidence} confidence`);
    console.log('Reasons:', data.reasons.join(', '));
  }
});
```

## Deployment Considerations

### Browser Extension

- Supports Chrome and Edge browsers
- Manifest V3 compliant
- No external dependencies

### Android App

- Minimum SDK: Android 6.0 (API 23)
- Permissions requested at runtime
- Lightweight APK size

### Enterprise API

- Built with Flask for Python
- Designed for container deployment (Docker)
- Horizontal scaling supported
- Monitoring and logging capabilities

## Future Enhancements

1. **Machine Learning Integration**: Enhance heuristics with ML models
2. **Multi-language Support**: Localize warnings and interfaces
3. **Advanced Reporting**: Detailed analytics for enterprise users
4. **Mobile Browser Extension**: Protection for mobile web browsing
5. **Threat Intelligence**: Integration with real-time threat feeds