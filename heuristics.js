// heuristics.js
// Exports a function scoreUrl(url, anchorText) that returns { score: 0-100, reasons: [] }

// Safe domains list - loaded from safe_domains.json
let safeDomains = [];

// Load safe domains
try {
  // In a real extension, this would be loaded from the JSON file
  // For now, we'll define it directly
  safeDomains = [
    "google.com", "youtube.com", "amazon.com", "linkedin.com", "github.com",
    "facebook.com", "twitter.com", "instagram.com", "microsoft.com", "apple.com",
    "netflix.com", "spotify.com", "paypal.com", "ebay.com", "reddit.com",
    "wikipedia.org", "stackoverflow.com", "dropbox.com", "slack.com", "zoom.us"
  ];
} catch (e) {
  console.warn("Could not load safe domains list");
}

(function(global){
  function isIpHostname(host) {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  }

  // Check if subdomain looks like a hex string or random characters
  function hasSuspiciousSubdomain(host) {
    if (!host) return false;
    
    // Split by dots and check each part
    const parts = host.split('.');
    if (parts.length < 2) return false;
    
    // Check the subdomain (first part)
    const subdomain = parts[0];
    
    // Check for long hex-like strings (16+ characters)
    if (subdomain.length >= 16 && /^[a-f0-9]+$/i.test(subdomain)) {
      return true;
    }
    
    // Check for long random strings (16+ characters with mixed alphanumeric)
    if (subdomain.length >= 16 && /[a-z]/i.test(subdomain) && /\d/.test(subdomain)) {
      // Check if it's mostly non-word characters or has a high ratio of numbers to letters
      const numCount = (subdomain.match(/\d/g) || []).length;
      const letterCount = (subdomain.match(/[a-z]/gi) || []).length;
      if (numCount >= letterCount * 0.5) { // If numbers are at least half of the letters
        return true;
      }
    }
    
    // Check for very long random strings (12+ characters with high entropy)
    if (subdomain.length >= 12) {
      const entropy = calculateEntropy(subdomain);
      if (entropy > 3.5) {
        return true;
      }
    }
    
    return false;
  }

  function calculateEntropy(s) {
    if (!s || s.length === 0) return 0;
    const counts = {};
    for (let ch of s) counts[ch] = (counts[ch] || 0) + 1;
    let ent = 0;
    for (let c in counts) {
      const p = counts[c] / s.length;
      ent -= p * Math.log2(p);
    }
    return ent;
  }

  function extractHost(url) {
    try {
      return new URL(url).hostname;
    } catch(e) {
      return null;
    }
  }

  // Check if domain is in safe list
  function isSafeDomain(host) {
    if (!host) return false;
    
    // Check if the host or any of its parent domains are in the safe list
    const parts = host.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const domain = parts.slice(i).join('.');
      if (safeDomains.includes(domain)) {
        return true;
      }
    }
    
    return false;
  }

  // Check for suspicious keywords in path or query
  function hasSuspiciousKeywords(url) {
    const suspiciousKeywords = [
      'login', 'signin', 'sign-in', 'sign_in', 'account', 'secure', 'verify', 
      'confirm', 'update', 'authenticate', 'banking', 'wallet', 'payment',
      'paypal', 'amazon', 'google', 'facebook', 'microsoft', 'apple'
    ];
    
    const lowerUrl = url.toLowerCase();
    return suspiciousKeywords.some(keyword => lowerUrl.includes(keyword));
  }

  // Enhanced URL scoring system
  function scoreUrl(url, anchorText = "") {
    const reasons = [];
    let score = 0;

    if (!url) return { score: 100, reasons: ["Empty or invalid URL"] };

    // Normalize whitespace
    url = url.trim();

    console.log("[PhishHeur] Scoring URL:", url, "anchorText:", anchorText);

    let u;
    try {
      // If url is protocol-relative (//example.com), prefix with current page protocol for parsing
      let parseUrl = url;
      if (/^\/\//.test(url)) {
        parseUrl = window.location.protocol + url;
      }
      u = new URL(parseUrl);
      console.log("[PhishHeur] Parsed URL object:", u);
    } catch (e) {
      reasons.push("Malformed URL");
      console.warn("[PhishHeur] Malformed URL:", url, e);
      return { score: 100, reasons };
    }

    const host = extractHost(url);
    console.log("[PhishHeur] Extracted host:", host);
    
    // Check if domain is in safe list first
    if (isSafeDomain(host)) {
      console.log("[PhishHeur] Domain is in safe list, allowing:", host);
      // Return early with score 0 and no reasons to prevent any warnings
      return { score: 0, reasons: [], isPhishing: false };
    }

    // 1. Protocol check - HTTP (no SSL): +40
    try {
      const rawIsHttpLiteral = /^http:\/\//i.test(url);
      if (u.protocol === "http:" || rawIsHttpLiteral) {
        score += 40;
        reasons.push("Uses HTTP (no TLS)");
        console.log("[PhishHeur] HTTP protocol detected");
      }
    } catch (e) {
      // ignore
    }

    // 2. '@' in URL or username in parsed URL: +30
    console.log("[PhishHeur] Checking for @ symbol - url.includes('@'):", url.includes("@"), "u.username:", u.username);
    if (url.includes("@") || (u.username && u.username.length > 0)) {
      score += 30;
      reasons.push("Contains '@' which can hide true destination");
      console.log("[PhishHeur] @ symbol detected");
    }

    if (!host) {
      score += 20;
      reasons.push("Cannot parse hostname");
    } else {
      // Block links ending with ".lhr.life": +100 (maximum)
      if (host.endsWith(".lhr.life")) {
        score += 100;
        reasons.push("Known malicious domain pattern (.lhr.life)");
        console.log("[PhishHeur] Blocked .lhr.life domain detected");
      }
      
      // 3. IP address instead of domain: +40
      if (isIpHostname(host)) {
        score += 40;
        reasons.push("Hostname is an IP address");
        console.log("[PhishHeur] IP hostname detected");
      }
      
      // 4. Suspicious subdomain patterns: +35
      if (hasSuspiciousSubdomain(host)) {
        score += 35;
        reasons.push("Suspicious subdomain pattern (possible phishing)");
        console.log("[PhishHeur] Suspicious subdomain detected");
      }

      // 5. Punycode / unicode: +35
      if (host.startsWith("xn--") || /[^\x00-\x7F]/.test(host)) {
        score += 35;
        reasons.push("Punycode or unicode characters in hostname (possible homoglyph)");
        console.log("[PhishHeur] Punycode/unicode detected");
      }

      // 6. many subdomains / label count: +20
      const labels = host.split(".");
      if (labels.length >= 4) {
        score += 20;
        reasons.push("Many subdomains (could be trying to appear legitimate)");
        console.log("[PhishHeur] Many subdomains detected");
      }

      // 7. suspicious chars in domain: +10
      if (/-/.test(host) && host.split("-").length > 2) {
        score += 10;
        reasons.push("Hyphenated domain (common in phishing)");
        console.log("[PhishHeur] Hyphenated domain detected");
      }

      // 8. shortener check: +25
      const shorteners = ["bit.ly","tinyurl.com","t.co","goo.gl","ow.ly","is.gd","buff.ly","adf.ly", "youtu.be"];
      if (shorteners.includes(host.toLowerCase())) {
        score += 25;
        reasons.push("URL shortener domain (destination obfuscated)");
        console.log("[PhishHeur] URL shortener detected");
      }
      
      // 9. Domain not in whitelist: +15
      if (!isSafeDomain(host)) {
        score += 15;
        reasons.push("Domain not in safe list");
        console.log("[PhishHeur] Domain not in safe list");
      }
    }

    // 10. path/query entropy: +15
    const path = u.pathname + (u.search || "");
    console.log("[PhishHeur] Path for entropy check:", path);
    const ent = calculateEntropy(path);
    if (ent > 4.0) {
      score += 15;
      reasons.push("High entropy in path/query (looks obfuscated)");
      console.log("[PhishHeur] High entropy detected:", ent);
    }

    // 11. very long URL: +10
    if (url.length > 75) {
      score += 10;
      reasons.push("Very long URL (may hide intent)");
      console.log("[PhishHeur] Long URL detected:", url.length);
    }
    
    // 12. suspicious keywords: +25
    if (hasSuspiciousKeywords(url)) {
      score += 25;
      reasons.push("Contains suspicious keywords");
      console.log("[PhishHeur] Suspicious keywords detected");
    }

    // 13. anchor text mismatch (existing logic but with adjusted scoring)
    if (anchorText && anchorText.trim().length > 0) {
      const text = anchorText.trim().toLowerCase();
      const popular = ["paypal", "google", "facebook", "amazon", "microsoft", "apple", "bank", "login", "instagram", "follow"];
      for (let p of popular) {
        if (text.includes(p) && (!host || !host.includes(p))) {
          score += 25; // Reduced from 35 to 25
          reasons.push(`Link text mentions "${p}" but URL domain does not match`);
          console.log("[PhishHeur] Anchor text mismatch detected for:", p);
          break;
        }
      }
    }

    // Cap score at 100
    if (score > 100) score = 100;
    
    // Determine if URL is phishing based on threshold
    const isPhishing = score >= 50;
    const final = { score: Math.round(score), reasons, isPhishing };
    
    console.log("[PhishHeur] Final result:", final);
    return final;
  }

  global.PhishHeur = { scoreUrl };
})(window);