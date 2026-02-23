# PhishGuard Extension

A Chrome/Edge extension (Manifest V3) that intercepts link clicks on any page and checks if the URL is suspicious before navigation. Uses local heuristics to detect phishing attempts and shows a modal warning when suspicious links are detected.

Now expanded into a cross-platform phishing detection system with three integrated components:

1. **Browser Integration** - Enhanced browser extension with email scanning
2. **Android App** - Mobile endpoint for SMS phishing detection
3. **Enterprise API** - Backend service for enterprise integration

## Features

- Intercepts all link clicks (including dynamically added links)
- Checks URLs against multiple phishing heuristics locally
- Shows a modal warning with reasons when suspicious URLs are detected
- Allows users to Cancel or Proceed with navigation
- Options page to whitelist trusted domains
- Privacy-preserving (all checks done locally)
- Email scanning for webmail services (Gmail, Outlook, Yahoo)
- Android app for SMS phishing detection
- Enterprise REST API for business integration
- **Global URL Interception** - Detects navigation from clicks, pastes, or manual entry
- **Warning Page Redirection** - Redirects to custom warning page for suspicious URLs
- **Session-based Proceed Option** - Temporarily whitelist URLs when user chooses to proceed
- **Enhanced Paste Detection** - Improved interception of pasted URLs in address bar
- **Smart Domain Whitelisting** - Trusted domains bypass warnings completely
- **Improved Scoring System** - Risk-based scoring (0-100) instead of binary detection
- **User Feedback Learning** - "Report as Safe" button to improve detection
- **Reduced False Positives** - Legitimate URLs like YouTube, Google, Amazon are allowed
- **Fixed Paste Navigation** - Now properly intercepts URLs pasted into address bar

## Heuristics Used

1. HTTP links (no SSL): +40 points
2. '@' symbol in URL (can hide true destination): +30 points
3. IP address hosts: +40 points
4. Punycode/Unicode characters (homograph attacks): +35 points
5. Many subdomains: +20 points
6. URL shorteners: +25 points
7. High path entropy (obfuscated URLs): +15 points
8. Very long URLs: +10 points
9. Suspicious keywords ("login", "verify", "secure", etc.): +25 points
10. Domain not in safe list: +15 points
11. Anchor text mismatch: +25 points
12. Known malicious domains (e.g., domains ending with .lhr.life): 100 points

## Cross-Platform Architecture

### 1. Browser Integration (Frontend)

Enhances the existing Chrome/Edge extension to scan emails for phishing links directly inside the browser.

**Features:**
- DOM scanning to extract links from mail content
- Real-time warnings or alerts on suspicious links
- Popup notifications or colored highlights
- Supports Gmail, Outlook, and Yahoo Mail
- **Global Navigation Interception** - Catches all navigation methods (click, paste, manual)
- **Custom Warning Page** - Clear, informative warnings with proceed/cancel options
- **Enhanced Paste Detection** - Improved interception of pasted URLs
- **Smart Domain Whitelisting** - Predefined safe domains bypass all checks
- **User Feedback Learning** - Report false positives to improve detection
- **Fixed Paste Navigation** - Now properly intercepts URLs pasted into address bar

### 2. Android App (Mobile Endpoint)

Lightweight Android app using Kotlin that uses the same phishing detection model.

**Features:**
- Automatic scanning of SMS content (with user permission)
- Notification alerts for phishing URLs
- Same detection heuristics as browser extension
- Privacy-focused design

### 3. Enterprise API (Backend Integration)

Exposes the phishing detection model as a secure REST API for enterprise use.

**Features:**
- POST `/api/check_url` endpoint
- API key authentication
- Rate limiting
- JSON response format
- Enterprise-grade security

## Installation

### Browser Extension

1. Open Chrome or Edge browser
2. Navigate to `chrome://extensions` (Chrome) or `edge://extensions` (Edge)
3. Enable "Developer mode" (toggle in top-right corner)
4. Click "Load unpacked" button
5. Select the folder containing this extension
6. The extension icon should now appear in your toolbar

### Android App

1. Open the project in Android Studio
2. Sync Gradle dependencies
3. Build and run on an Android device or emulator

### Backend API

1. Install dependencies:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```

2. Set API keys (optional):
   ```bash
   export PHISHGUARD_API_KEYS="key1:client1,key2:client2"
   ```

3. Run the server:
   ```bash
   python app.py
   ```

## Testing

1. Open `test.html` in your browser
2. Click on the various links to see the extension in action
3. Try adding dynamic links using the "Add Suspicious Dynamic Link" button
4. Visit the options page to add domains to your whitelist
5. Test global interception with `navigationtest.html`
6. Test paste detection with `pastetest.html` and `pastetest2.html`
7. Test improved detection with `improvedtest.html`

## Options Page

Access the options page by:
- Clicking the extension icon in the toolbar
- Right-clicking the extension icon and selecting "Options"

On the options page, you can:
- Add trusted domains that will bypass phishing checks
- Enable/disable global URL interception
- Enable/disable backend verification

## Files

- `manifest.json` - Extension configuration
- `contentScript.js` - Handles link click interception and modal display
- `emailScanner.js` - Scans webmail content for phishing links
- `heuristics.js` - Implements phishing detection algorithms
- `background.js` - Service worker for managing whitelist and global interception
- `options.html` - UI for managing trusted domains and settings
- `options.js` - Logic for saving/loading settings
- `warning.html` - Custom warning page for suspicious URLs
- `warning.js` - Logic for warning page interactions
- `safe_domains.json` - List of trusted domains
- `test.html` - Test page with various link examples
- `navigationtest.html` - Test page for global interception
- `pastetest.html` - Test page for paste detection
- `pastetest2.html` - Additional test page for paste detection
- `improvedtest.html` - Test page for improved detection

## Android App Structure

- `android/app/src/main/java/com/phishguard/` - Kotlin source files
- `MainActivity.kt` - Main application activity
- `SMSReceiver.kt` - SMS interception component
- `PhishGuardDetector.kt` - Phishing detection logic
- `AndroidManifest.xml` - App permissions and components

## Backend API

- `backend/app.py` - Flask application with REST endpoints
- `backend/requirements.txt` - Python dependencies
- POST `/api/check_url` - URL phishing detection endpoint

## Development

To modify the extension:

1. Make changes to the relevant files
2. Reload the extension in `chrome://extensions` (click the reload icon)
3. Test your changes

## Console Logging

The extension logs information to the console for debugging:
- `[PhishGuard]` - Content script logs
- `[PhishHeur]` - Heuristics evaluation logs
- `[PhishGuard Email]` - Email scanner logs

To view logs:
1. Navigate to a page with links
2. Open Developer Tools (F12)
3. Click on the Console tab
4. Interact with links to see logging output

## Privacy

All URL checking is done locally in your browser. No data is sent to external servers. The whitelist is stored locally in your browser's sync storage.

For the Android app, all scanning is performed locally on the device. No message content is transmitted to external servers unless backend verification is enabled.