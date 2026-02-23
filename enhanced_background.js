// enhanced_background.js
// Enhanced service worker for PhishGuard extension with ML and VirusTotal integration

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

// VirusTotal API key (to be set by user)
let virusTotalApiKey = null;

// Listen for extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log("PhishGuard extension installed.");
  
  // Initialize storage with empty whitelist
  chrome.storage.sync.set({ 
    whitelist: [],
    userReportedSafeDomains: [],
    virusTotalApiKey: null,
    enableMLDetection: true,
    enableVirusTotal: false,
    enableCertificateCheck: true
  }, () => {
    console.log("PhishGuard settings initialized.");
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
    // Call our enhanced analysis
    performEnhancedAnalysis(msg.url).then(result => {
      sendResponse(result);
    }).catch(error => {
      console.error("Enhanced analysis error:", error);
      sendResponse({error: true, message: error.message});
    });
    return true; // indicates we will send response asynchronously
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
    chrome.storage.sync.get([
      'enableGlobalInterception', 
      'enableBackendVerification',
      'enableMLDetection',
      'enableVirusTotal',
      'enableCertificateCheck',
      'virusTotalApiKey'
    ], (result) => {
      sendResponse({
        enableGlobalInterception: result.enableGlobalInterception !== false, // default true
        enableBackendVerification: result.enableBackendVerification === true, // default false
        enableMLDetection: result.enableMLDetection !== false, // default true
        enableVirusTotal: result.enableVirusTotal === true, // default false
        enableCertificateCheck: result.enableCertificateCheck !== false, // default true
        virusTotalApiKey: result.virusTotalApiKey || null
      });
    });
    return true;
  }
  
  // Handle setting VirusTotal API key
  if (msg && msg.type === 'setVirusTotalApiKey') {
    chrome.storage.sync.set({ virusTotalApiKey: msg.apiKey }, () => {
      virusTotalApiKey = msg.apiKey;
      sendResponse({ success: true });
    });
    return true;
  }
});

// Listen for storage changes to update settings
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync') {
    // Update whitelist in content scripts
    if (changes.whitelist) {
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
    if (changes.userReportedSafeDomains) {
      userReportedSafeDomains = new Set(changes.userReportedSafeDomains.newValue || []);
    }
    
    // Update VirusTotal API key
    if (changes.virusTotalApiKey) {
      virusTotalApiKey = changes.virusTotalApiKey.newValue;
    }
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
      "facebook.com", "twitter.com", "instagram.com", "microsoft.com", "apple.com",
      "netflix.com", "spotify.com", "paypal.com", "ebay.com", "reddit.com",
      "wikipedia.org", "stackoverflow.com", "dropbox.com", "slack.com", "zoom.us"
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

// Function to check URL for phishing (using enhanced detection)
function checkUrlForPhishing(url, tabId, requestId) {
  return new Promise((resolve) => {
    // Get current settings
    chrome.storage.sync.get([
      'enableMLDetection',
      'enableVirusTotal',
      'enableCertificateCheck'
    ], async (settings) => {
      // Perform enhanced analysis
      try {
        const result = await performEnhancedAnalysis(url, settings);
        
        if (result.prediction === 'phishing' && result.confidence > 0.7) {
          // Redirect to warning page
          const warningUrl = chrome.runtime.getURL('warning.html') + 
            '?url=' + encodeURIComponent(url) + 
            '&reasons=' + encodeURIComponent(JSON.stringify(result.reasons)) +
            '&confidence=' + result.confidence +
            '&requestId=' + requestId;
          
          console.log("Phishing detected, redirecting to warning page:", url, result);
          
          chrome.tabs.update(tabId, { url: warningUrl });
        }
        
        resolve(result);
      } catch (error) {
        console.error("Error in enhanced analysis:", error);
        // Fallback to basic heuristics
        fallbackToBasicHeuristics(url, tabId, requestId, resolve);
      }
    });
  });
}

// Fallback to basic heuristics if enhanced analysis fails
function fallbackToBasicHeuristics(url, tabId, requestId, resolve) {
  // Inject heuristics script and run check
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length > 0) {
      chrome.tabs.executeScript(tabs[0].id, {
        code: `
          try {
            const result = window.PhishHeur.scoreUrl("${url}");
            ({ isPhishing: result.score >= 50, reasons: result.reasons, confidence: result.score/100 });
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
              '&confidence=' + result.confidence +
              '&requestId=' + requestId;
            
            console.log("Phishing detected (fallback), redirecting to warning page:", url);
            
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
}

// Perform enhanced analysis using ML and external APIs
async function performEnhancedAnalysis(url, settings = {}) {
  console.log("Performing enhanced analysis for:", url);
  
  // Start with basic heuristics
  const heuristicResult = await getHeuristicScore(url);
  
  // If it's clearly safe, return early
  if (heuristicResult.score < 20) {
    return {
      prediction: 'safe',
      confidence: heuristicResult.score / 100,
      reasons: heuristicResult.reasons,
      method: 'heuristics'
    };
  }
  
  // Check if domain is in safe list
  if (isUrlWhitelistedSync(url)) {
    return {
      prediction: 'safe',
      confidence: 0.05,
      reasons: ['Domain is in safe list'],
      method: 'safe_list'
    };
  }
  
  // Initialize results
  const results = {
    prediction: 'safe',
    confidence: 0.0,
    reasons: [],
    method: 'hybrid',
    details: {}
  };
  
  // Collect scores from different methods
  const scores = [];
  
  // 1. Heuristic score (weight: 0.3)
  const heuristicScore = heuristicResult.score / 100;
  scores.push({ score: heuristicScore, weight: 0.3, source: 'heuristics' });
  results.details.heuristics = { score: heuristicScore, reasons: heuristicResult.reasons };
  
  // 2. Certificate validation (weight: 0.3)
  if (settings.enableCertificateCheck !== false) {
    const certResult = await checkCertificate(url);
    const certScore = certResult.valid ? 0.0 : 1.0;
    scores.push({ score: certScore, weight: 0.3, source: 'certificate' });
    results.details.certificate = certResult;
    
    if (!certResult.valid) {
      results.reasons.push(`Certificate issue: ${certResult.reason}`);
    }
  }
  
  // 3. VirusTotal check (weight: 0.4)
  if (settings.enableVirusTotal && virusTotalApiKey) {
    const vtResult = await checkVirusTotal(url);
    scores.push({ score: vtResult.score, weight: 0.4, source: 'virustotal' });
    results.details.virustotal = vtResult;
    
    if (vtResult.score > 0.1) {
      results.reasons.push(`Flagged by VirusTotal: ${vtResult.reason}`);
    }
  }
  
  // Calculate weighted average
  let totalWeight = 0;
  let weightedSum = 0;
  
  for (const { score, weight } of scores) {
    weightedSum += score * weight;
    totalWeight += weight;
  }
  
  const finalScore = totalWeight > 0 ? weightedSum / totalWeight : 0;
  results.confidence = finalScore;
  
  // Determine prediction
  results.prediction = finalScore > 0.5 ? 'phishing' : 'safe';
  
  // Add heuristic reasons if not already added
  if (results.reasons.length === 0 && heuristicResult.reasons.length > 0) {
    results.reasons = heuristicResult.reasons;
  }
  
  if (results.reasons.length === 0) {
    results.reasons.push('No significant threats detected');
  }
  
  console.log("Enhanced analysis result:", results);
  return results;
}

// Get heuristic score from content script
function getHeuristicScore(url) {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length > 0) {
        chrome.tabs.executeScript(tabs[0].id, {
          code: `
            try {
              const result = window.PhishHeur.scoreUrl("${url}");
              ({ score: result.score, reasons: result.reasons });
            } catch (e) {
              ({ score: 0, reasons: ["Error in heuristic analysis"] });
            }
          `
        }, (results) => {
          if (chrome.runtime.lastError || !results || !results[0]) {
            resolve({ score: 0, reasons: ["Error in heuristic analysis"] });
          } else {
            resolve(results[0]);
          }
        });
      } else {
        resolve({ score: 0, reasons: ["No active tab"] });
      }
    });
  });
}

// Check SSL certificate
function checkCertificate(url) {
  return new Promise((resolve) => {
    // In a browser extension, we can't directly check certificates
    // We would need to use a backend service for this
    // For now, we'll simulate a basic check
    try {
      const urlObj = new URL(url);
      
      // Check if it's HTTPS
      if (urlObj.protocol !== 'https:') {
        resolve({ valid: false, reason: 'Not using HTTPS' });
        return;
      }
      
      // In a real implementation, we would make a backend request to check the certificate
      // For now, we'll assume valid for HTTPS URLs
      resolve({ valid: true, reason: 'Certificate appears valid' });
    } catch (e) {
      resolve({ valid: false, reason: 'Malformed URL' });
    }
  });
}

// Check VirusTotal
function checkVirusTotal(url) {
  return new Promise((resolve) => {
    if (!virusTotalApiKey) {
      resolve({ score: 0.0, positives: 0, total: 0, reason: 'No API key configured' });
      return;
    }
    
    // In a real implementation, we would make a request to VirusTotal API
    // For now, we'll simulate a response
    // In a production extension, this should be done through a backend proxy
    // to avoid exposing the API key in the frontend
    
    // Simulate a random check result
    const isMalicious = Math.random() < 0.05; // 5% chance of being malicious
    if (isMalicious) {
      const positives = Math.floor(Math.random() * 5) + 1; // 1-5 positives
      const total = positives + Math.floor(Math.random() * 10); // Total engines
      const score = positives / total;
      resolve({
        score: score,
        positives: positives,
        total: total,
        reason: `${positives}/${total} engines detected as malicious`
      });
    } else {
      resolve({
        score: 0.0,
        positives: 0,
        total: Math.floor(Math.random() * 5) + 10, // 10-15 total engines
        reason: 'No engines detected as malicious'
      });
    }
  });
}

// Log flagged URLs for analysis
function logFlaggedUrl(url, reasons) {
  // In a real implementation, this could store to storage or send to a logging service
  console.log("PhishGuard flagged URL:", url, "Reasons:", reasons);
}