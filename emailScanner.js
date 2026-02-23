// emailScanner.js - Scans email content for phishing links in webmail services
(function() {
  // Supported webmail services
  const SUPPORTED_SERVICES = {
    'mail.google.com': 'Gmail',
    'outlook.live.com': 'Outlook',
    'outlook.office.com': 'Outlook',
    'yahoo.com': 'Yahoo Mail'
  };

  // Check if we're on a supported webmail service
  function isSupportedWebmail() {
    const hostname = window.location.hostname;
    return Object.keys(SUPPORTED_SERVICES).some(domain => 
      hostname.includes(domain)
    );
  }

  // Extract links from email content
  function extractEmailLinks() {
    // Selectors for different email services
    const selectors = {
      'Gmail': [
        'div[role="main"] a[href]',  // Gmail main content
        '.a3s a[href]',              // Gmail message body
        '.gs a[href]'                // Gmail sender info
      ],
      'Outlook': [
        '.allowTextSelection a[href]',  // Outlook message body
        '.extiw a[href]',               // Outlook links
        '.owa-body a[href]'             // Outlook body
      ],
      'Yahoo Mail': [
        '.message-body a[href]',        // Yahoo message body
        '#message-body a[href]'         // Yahoo message container
      ]
    };

    const service = getCurrentService();
    if (!service) return [];

    const links = [];
    const serviceSelectors = selectors[service] || [];
    
    serviceSelectors.forEach(selector => {
      const elements = document.querySelectorAll(selector);
      elements.forEach(el => {
        if (el.href && !links.includes(el.href)) {
          links.push({
            url: el.href,
            element: el,
            text: el.textContent.trim() || el.innerText.trim()
          });
        }
      });
    });

    return links;
  }

  // Get current webmail service
  function getCurrentService() {
    const hostname = window.location.hostname;
    for (const [domain, service] of Object.entries(SUPPORTED_SERVICES)) {
      if (hostname.includes(domain)) {
        return service;
      }
    }
    return null;
  }

  // Send link to backend for verification
  async function verifyLinkWithBackend(url) {
    try {
      // In a real implementation, this would call your backend API
      // For now, we'll use the local heuristics
      const result = window.PhishHeur.scoreUrl(url);
      return {
        prediction: result.score >= 0.5 ? 'phishing' : 'safe',
        confidence: result.score,
        reasons: result.reasons
      };
    } catch (error) {
      console.error('[PhishGuard Email] Error verifying link:', error);
      return null;
    }
  }

  // Highlight suspicious links in email
  function highlightSuspiciousLink(linkObj, verificationResult) {
    if (!verificationResult || verificationResult.prediction !== 'phishing') {
      return;
    }

    // Add warning icon and tooltip
    const warningIcon = document.createElement('span');
    warningIcon.innerHTML = ' ⚠️';
    warningIcon.title = 'Phishing detected: ' + verificationResult.reasons.join(', ');
    warningIcon.style.color = 'red';
    warningIcon.style.cursor = 'help';
    
    // Insert warning icon after the link
    linkObj.element.parentNode.insertBefore(warningIcon, linkObj.element.nextSibling);
    
    // Add hover effect
    linkObj.element.style.borderBottom = '2px dashed red';
    
    // Add click event to show detailed warning
    linkObj.element.addEventListener('click', function(e) {
      const confirmed = confirm(
        '⚠️ Phishing Warning!\n\n' +
        'This link has been flagged as potentially dangerous:\n' + linkObj.url + '\n\n' +
        'Reasons:\n' + verificationResult.reasons.join('\n') + '\n\n' +
        'Are you sure you want to proceed?'
      );
      
      if (!confirmed) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
  }

  // Scan email content for links
  async function scanEmailContent() {
    if (!isSupportedWebmail()) {
      return;
    }

    const links = extractEmailLinks();
    console.log('[PhishGuard Email] Found ' + links.length + ' links in email content');

    // Verify each link
    for (const linkObj of links) {
      try {
        const result = await verifyLinkWithBackend(linkObj.url);
        if (result) {
          highlightSuspiciousLink(linkObj, result);
        }
      } catch (error) {
        console.error('[PhishGuard Email] Error processing link:', linkObj.url, error);
      }
    }
  }

  // Observe DOM changes to scan new emails
  function observeEmailContent() {
    const observer = new MutationObserver(function(mutations) {
      let shouldScan = false;
      
      mutations.forEach(function(mutation) {
        // Check if email content was added/changed
        mutation.addedNodes.forEach(function(node) {
          if (node.nodeType === 1) { // Element node
            // Check if this is likely an email content container
            if (node.querySelector && (
                node.querySelector('a[href]') || 
                (node.matches && node.matches('a[href]')))) {
              shouldScan = true;
            }
          }
        });
      });
      
      if (shouldScan) {
        // Debounce scanning to avoid excessive processing
        clearTimeout(window.phishGuardEmailScanTimeout);
        window.phishGuardEmailScanTimeout = setTimeout(scanEmailContent, 1000);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Initialize email scanner
  function initEmailScanner() {
    if (!isSupportedWebmail()) {
      return;
    }

    console.log('[PhishGuard Email] Initializing email scanner for ' + getCurrentService());
    
    // Initial scan
    setTimeout(scanEmailContent, 2000);
    
    // Observe for new content
    observeEmailContent();
  }

  // Run when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmailScanner);
  } else {
    initEmailScanner();
  }

  // Also run on load event
  window.addEventListener('load', function() {
    setTimeout(initEmailScanner, 3000);
  });
})();