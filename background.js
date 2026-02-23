// background.js
// Service worker for PhishGuard extension

// Store pending requests that are being checked
const pendingRequests = new Map();

// Store temporarily allowed URLs for the current session
const sessionWhitelist = new Set();

// Store URLs currently being checked to avoid duplicate checks
const urlsBeingChecked = new Set();

// Store user-reported safe domains
let userReportedSafeDomains = new Set();

// Shorteners that need resolution
const shorteners = ["bit.ly","tinyurl.com","t.co","goo.gl","ow.ly","is.gd","buff.ly","adf.ly", "youtu.be"];

// Listen for extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log("PhishGuard extension installed.");
  
  // Initialize storage with empty whitelist
  chrome.storage.sync.set({ 
    whitelist: [],
    userReportedSafeDomains: []
  }, () => {
    console.log("PhishGuard whitelist initialized.");
  });
  
  // Initialize settings
  chrome.storage.sync.set({ 
    enableGlobalInterception: true,
    enableBackendVerification: false
  }, () => {
    console.log("PhishGuard settings initialized.");
  });
});

// Listen for messages from content script or warning page
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'deepCheck') {
    // Placeholder: call your backend API to analyze msg.url
    // fetch('https://your-backend/score', { method:'POST', body: JSON.stringify({url: msg.url}) })
    //   .then(r => r.json()).then(res => sendResponse(res)).catch(e => sendResponse({error: true}));
    sendResponse({status: 'not-implemented'});
    return true; // indicates we will send response asynchronously if implemented
  }
  
  // Handle whitelist updates
  if (msg && msg.type === 'getWhitelist') {
    chrome.storage.sync.get(['whitelist'], (result) => {
      sendResponse({ whitelist: result.whitelist || [] });
    });
    return true; // indicates we will send response asynchronously
  }
  
  // Handle allowing a URL from the warning page
  if (msg && msg.type === 'allowUrl' && msg.requestId) {
    console.log("Allowing URL for request:", msg.requestId);
    // Add to session whitelist
    if (msg.url) {
      sessionWhitelist.add(msg.url);
      console.log("Added to session whitelist:", msg.url);
    }
    
    // Resolve the pending request
    const pending = pendingRequests.get(msg.requestId);
    if (pending) {
      pending.resolve();
      pendingRequests.delete(msg.requestId);
    }
    
    sendResponse({ success: true });
    return true;
  }
  
  // Handle reporting a URL as safe
  if (msg && msg.type === 'reportSafe' && msg.domain) {
    console.log("User reported domain as safe:", msg.domain);
    
    // Add to user-reported safe domains
    userReportedSafeDomains.add(msg.domain);
    
    // Save to storage
    chrome.storage.sync.get(['userReportedSafeDomains'], (result) => {
      const domains = result.userReportedSafeDomains || [];
      if (!domains.includes(msg.domain)) {
        domains.push(msg.domain);
        chrome.storage.sync.set({ userReportedSafeDomains: domains }, () => {
          console.log("User-reported safe domain saved:", msg.domain);
        });
      }
    });
    
    sendResponse({ success: true });
    return true;
  }
  
  // Handle getting settings
  if (msg && msg.type === 'getSettings') {
    chrome.storage.sync.get(['enableGlobalInterception', 'enableBackendVerification'], (result) => {
      sendResponse({
        enableGlobalInterception: result.enableGlobalInterception !== false, // default true
        enableBackendVerification: result.enableBackendVerification === true // default false
      });
    });
    return true;
  }
});

// Listen for storage changes to update whitelist in content scripts
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.whitelist) {
    // Broadcast whitelist update to all tabs
    chrome.tabs.query({}, (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, {
            type: 'whitelistUpdate',
            whitelist: changes.whitelist.newValue
          }).catch(() => {
            // Ignore errors (e.g., content script not loaded)
          });
        }
      });
    });
  }
  
  // Update user-reported safe domains
  if (namespace === 'sync' && changes.userReportedSafeDomains) {
    userReportedSafeDomains = new Set(changes.userReportedSafeDomains.newValue || []);
  }
});

// Listen for web navigation events
chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  // Only handle main frame navigations (not sub-resources)
  if (details.frameId !== 0) return;
  
  // Don't intercept our own warning page
  if (details.url.includes('warning.html')) return;
  
  // Check if global interception is enabled
  chrome.storage.sync.get(['enableGlobalInterception'], (result) => {
    if (result.enableGlobalInterception === false) return;
    
    // Check the URL for phishing
    handleUrlNavigation(details.url, details.tabId, details.requestId);
  });
}, {
  url: [{ urlPrefix: 'http' }, { urlPrefix: 'https' }]
});

// Listen for web request events (for paste and other navigation methods)
chrome.webRequest.onBeforeRequest.addListener((details) => {
  // Only handle main frame requests (not sub-resources)
  if (details.type !== 'main_frame') return;
  
  // Don't intercept our own warning page
  if (details.url.includes('warning.html')) return;
  
  // Check if global interception is enabled
  chrome.storage.sync.get(['enableGlobalInterception'], (result) => {
    if (result.enableGlobalInterception === false) return { cancel: false };
    
    // Check if URL is whitelisted or temporarily allowed
    if (isUrlWhitelistedSync(details.url) || sessionWhitelist.has(details.url)) {
      console.log("URL is whitelisted or temporarily allowed, allowing navigation:", details.url);
      return { cancel: false };
    }
    
    // For paste navigation, we need to handle it synchronously
    console.log("Intercepting request for URL:", details.url);
    
    // Store the tab ID for later use
    const tabId = details.tabId;
    
    // Check the URL for phishing (synchronously for webRequest)
    const isPhishing = checkUrlForPhishingSync(details.url);
    
    if (isPhishing) {
      // Redirect to warning page
      const warningUrl = chrome.runtime.getURL('warning.html') + 
        '?url=' + encodeURIComponent(details.url) + 
        '&reasons=' + encodeURIComponent(JSON.stringify(["URL flagged as potentially malicious"])) +
        '&requestId=' + details.requestId;
      
      console.log("Phishing detected, redirecting to warning page:", details.url);
      
      // Update the tab to show the warning page
      chrome.tabs.update(tabId, { url: warningUrl });
      
      // Cancel the original request
      return { cancel: true };
    }
    
    // Allow the request
    return { cancel: false };
  });
  
  // Default: allow the request
  return { cancel: false };
}, {
  urls: ['http://*/*', 'https://*/*']
}, ['blocking']);

// Function to handle URL navigation - checks for phishing and redirects if needed
function handleUrlNavigation(url, tabId, requestId) {
  // Avoid duplicate checks for the same URL
  if (urlsBeingChecked.has(url)) {
    return;
  }
  
  urlsBeingChecked.add(url);
  
  // Remove from the set after a delay to allow for navigation retries
  setTimeout(() => {
    urlsBeingChecked.delete(url);
  }, 5000);
  
  // Check if URL is whitelisted
  isUrlWhitelisted(url).then(isWhitelisted => {
    if (isWhitelisted) {
      console.log("URL is whitelisted, allowing navigation:", url);
      return;
    }
    
    // Check if URL is temporarily allowed for this session
    if (sessionWhitelist.has(url)) {
      console.log("URL is temporarily allowed, allowing navigation:", url);
      // Remove from session whitelist after use
      sessionWhitelist.delete(url);
      return;
    }
    
    // Check if domain is user-reported safe
    if (isUserReportedSafe(url)) {
      console.log("URL is user-reported safe, allowing navigation:", url);
      return;
    }
    
    // Check if URL is a shortener that needs resolution
    resolveShortUrlIfNeeded(url, tabId, requestId);
  });
}

// Function to check if a URL is whitelisted (synchronous version for webRequest)
function isUrlWhitelistedSync(url) {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // Check if the hostname is in the hardcoded safe domains
    const safeDomains = [
      "google.com", "youtube.com", "amazon.com", "linkedin.com", "github.com",
      "facebook.com", "twitter.com", "instagram.com", "microsoft.com", "apple.com"
    ];
    
    return safeDomains.some(domain => 
      hostname === domain || hostname.endsWith('.' + domain)
    );
  } catch (e) {
    return false;
  }
}

// Function to check if a URL is whitelisted
function isUrlWhitelisted(url) {
  return new Promise((resolve) => {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname;
      
      chrome.storage.sync.get(['whitelist'], (result) => {
        const whitelist = result.whitelist || [];
        const isWhitelisted = whitelist.some(domain => 
          hostname === domain || hostname.endsWith('.' + domain)
        );
        resolve(isWhitelisted);
      });
    } catch (e) {
      resolve(false);
    }
  });
}

// Function to check if a domain is user-reported safe
function isUserReportedSafe(url) {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    return userReportedSafeDomains.has(hostname);
  } catch (e) {
    return false;
  }
}

// Synchronous phishing check for webRequest (simplified)
function checkUrlForPhishingSync(url) {
  try {
    // Skip safe domains
    if (isUrlWhitelistedSync(url)) {
      return false;
    }
    
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // Check for known malicious patterns
    if (hostname.endsWith(".lhr.life")) {
      return true;
    }
    
    // Check for IP addresses
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      return true;
    }
    
    // Check for HTTP (not HTTPS)
    if (url.startsWith("http://")) {
      return true;
    }
    
    // Check for @ symbol
    if (url.includes("@")) {
      return true;
    }
    
    return false;
  } catch (e) {
    return true; // Treat malformed URLs as suspicious
  }
}

// Function to resolve short URLs if needed
function resolveShortUrlIfNeeded(url, tabId, requestId) {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // Check if this is a shortener
    if (shorteners.includes(hostname.toLowerCase())) {
      console.log("Short URL detected, resolving:", url);
      
      // In a real implementation, we would resolve the short URL
      // For now, we'll just check the original URL
      checkUrlForPhishing(url, tabId, requestId);
    } else {
      // Not a shortener, check directly
      checkUrlForPhishing(url, tabId, requestId);
    }
  } catch (e) {
    // If we can't parse the URL, check it directly
    checkUrlForPhishing(url, tabId, requestId);
  }
}

// Function to check URL for phishing (using local heuristics)
function checkUrlForPhishing(url, tabId, requestId) {
  return new Promise((resolve) => {
    // Inject heuristics script and run check
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.executeScript(tabs[0].id, {
          code: `
            try {
              const result = window.PhishHeur.scoreUrl("${url}");
              ({ isPhishing: result.score >= 50, reasons: result.reasons, confidence: result.score });
            } catch (e) {
              ({ isPhishing: false, reasons: [], confidence: 0 });
            }
          `
        }, (results) => {
          if (chrome.runtime.lastError) {
            console.error("Error executing script:", chrome.runtime.lastError);
            resolve({ isPhishing: false, reasons: [], confidence: 0 });
          } else if (results && results[0]) {
            const result = results[0];
            if (result.isPhishing) {
              // Redirect to warning page
              const warningUrl = chrome.runtime.getURL('warning.html') + 
                '?url=' + encodeURIComponent(url) + 
                '&reasons=' + encodeURIComponent(JSON.stringify(result.reasons)) +
                '&requestId=' + requestId;
              
              console.log("Phishing detected, redirecting to warning page:", url);
              
              chrome.tabs.update(tabId, { url: warningUrl });
            }
            resolve(result);
          } else {
            resolve({ isPhishing: false, reasons: [], confidence: 0 });
          }
        });
      } else {
        // Fallback: use basic heuristics if we can't inject
        resolve({ isPhishing: false, reasons: [], confidence: 0 });
      }
    });
  });
}

// Log flagged URLs for analysis
function logFlaggedUrl(url, reasons) {
  // In a real implementation, this could store to storage or send to a logging service
  console.log("PhishGuard flagged URL:", url, "Reasons:", reasons);
}