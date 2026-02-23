// enhanced_warning.js - Enhanced warning page logic
(function() {
  // Get URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  const targetUrl = urlParams.get('url');
  const reasonsParam = urlParams.get('reasons');
  const confidenceParam = urlParams.get('confidence');
  const requestId = urlParams.get('requestId');
  const detailsParam = urlParams.get('details');
  const methodParam = urlParams.get('method');
  
  // DOM elements
  const targetUrlElement = document.getElementById('target-url');
  const reasonsListElement = document.getElementById('reasons-list');
  const confidenceTextElement = document.getElementById('confidence-text');
  const confidenceLevelElement = document.getElementById('confidence-level');
  const proceedBtn = document.getElementById('proceed-btn');
  const backBtn = document.getElementById('back-btn');
  const reportSafeBtn = document.getElementById('report-safe-btn');
  const moreInfoBtn = document.getElementById('more-info-btn');
  const detectionMethodElement = document.getElementById('detection-method');
  const heuristicScoreElement = document.getElementById('heuristic-score');
  const certificateStatusElement = document.getElementById('certificate-status');
  const virustotalResultsElement = document.getElementById('virustotal-results');
  
  // Display target URL
  if (targetUrl) {
    targetUrlElement.textContent = decodeURIComponent(targetUrl);
  } else {
    targetUrlElement.textContent = 'Unknown URL';
  }
  
  // Display confidence level
  let confidence = 0;
  if (confidenceParam) {
    confidence = parseFloat(confidenceParam) || 0;
  }
  
  // Update confidence display
  updateConfidenceDisplay(confidence);
  
  // Display reasons
  if (reasonsParam) {
    try {
      const reasons = JSON.parse(decodeURIComponent(reasonsParam));
      if (Array.isArray(reasons) && reasons.length > 0) {
        reasonsListElement.innerHTML = '';
        reasons.forEach(reason => {
          const li = document.createElement('li');
          li.textContent = reason;
          reasonsListElement.appendChild(li);
        });
      } else {
        reasonsListElement.innerHTML = '<li>No specific reasons provided</li>';
      }
    } catch (e) {
      reasonsListElement.innerHTML = '<li>Could not load reasons</li>';
    }
  } else {
    reasonsListElement.innerHTML = '<li>No reasons provided</li>';
  }
  
  // Display detection method and details
  if (methodParam) {
    detectionMethodElement.textContent = decodeURIComponent(methodParam);
  }
  
  // Parse and display details if available
  if (detailsParam) {
    try {
      const details = JSON.parse(decodeURIComponent(detailsParam));
      
      // Display heuristic score
      if (details.heuristics) {
        heuristicScoreElement.textContent = (details.heuristics.score * 100).toFixed(1) + '%';
      }
      
      // Display certificate status
      if (details.certificate) {
        certificateStatusElement.textContent = details.certificate.valid ? 
          'Valid' : `Invalid: ${details.certificate.reason}`;
      }
      
      // Display VirusTotal results
      if (details.virustotal) {
        virustotalResultsElement.textContent = 
          `${details.virustotal.positives}/${details.virustotal.total} engines detected as malicious`;
      }
    } catch (e) {
      console.error('Error parsing details:', e);
    }
  }
  
  // Update confidence display
  function updateConfidenceDisplay(confidence) {
    const percentage = Math.min(100, Math.max(0, Math.round(confidence * 100)));
    confidenceLevelElement.style.width = percentage + '%';
    
    // Set color based on confidence level
    if (confidence < 0.3) {
      confidenceTextElement.textContent = `Risk Level: Low (${percentage}% confidence)`;
      confidenceLevelElement.style.backgroundColor = '#27ae60'; // Green
    } else if (confidence < 0.7) {
      confidenceTextElement.textContent = `Risk Level: Medium (${percentage}% confidence)`;
      confidenceLevelElement.style.backgroundColor = '#f39c12'; // Orange
    } else {
      confidenceTextElement.textContent = `Risk Level: High (${percentage}% confidence)`;
      confidenceLevelElement.style.backgroundColor = '#e74c3c'; // Red
    }
  }
  
  // Proceed button handler
  proceedBtn.addEventListener('click', function() {
    if (requestId && targetUrl) {
      // Send message to background script to allow this URL
      chrome.runtime.sendMessage({
        type: 'allowUrl',
        requestId: requestId,
        url: targetUrl
      }, function(response) {
        if (response && response.success) {
          // Redirect to the original URL
          window.location.href = targetUrl;
        } else {
          alert('Error allowing URL. Please try again.');
        }
      });
    } else {
      // If we don't have requestId, just redirect
      if (targetUrl) {
        window.location.href = targetUrl;
      } else {
        alert('Cannot proceed - URL not found');
      }
    }
  });
  
  // Back button handler
  backBtn.addEventListener('click', function() {
    // Try to go back, if not possible, close the tab
    if (window.history.length > 1) {
      window.history.back();
    } else {
      // Close the tab if we can't go back
      window.close();
    }
  });
  
  // More information button handler
  moreInfoBtn.addEventListener('click', function() {
    // Show more detailed information about the detection
    alert('PhishGuard uses multiple detection methods:\n\n' +
          '1. Heuristic Analysis: Checks URL structure and patterns\n' +
          '2. Certificate Validation: Verifies SSL/TLS certificates\n' +
          '3. Threat Intelligence: Checks against VirusTotal database\n\n' +
          'The confidence score represents how certain we are that this is a malicious site.');
  });
  
  // Report as safe button handler
  reportSafeBtn.addEventListener('click', function() {
    if (targetUrl) {
      try {
        const urlObj = new URL(decodeURIComponent(targetUrl));
        const domain = urlObj.hostname;
        
        // Send message to background script to report as safe
        chrome.runtime.sendMessage({
          type: 'reportSafe',
          domain: domain
        }, function(response) {
          if (response && response.success) {
            // Show confirmation and allow navigation
            alert('Thank you for your feedback! This domain will be trusted in the future.');
            // Proceed to the URL
            if (requestId && targetUrl) {
              chrome.runtime.sendMessage({
                type: 'allowUrl',
                requestId: requestId,
                url: targetUrl
              }, function(response) {
                if (response && response.success) {
                  window.location.href = targetUrl;
                } else {
                  window.location.href = targetUrl; // Fallback
                }
              });
            } else {
              window.location.href = targetUrl;
            }
          } else {
            alert('Error reporting as safe. Please try again.');
          }
        });
      } catch (e) {
        alert('Error processing URL. Please try again.');
      }
    }
  });
  
  // Handle case where we're not in an extension context (for testing)
  if (typeof chrome === 'undefined' || !chrome.runtime) {
    console.warn('Chrome extension APIs not available');
    
    // Add fallback behavior for testing
    proceedBtn.addEventListener('click', function() {
      if (targetUrl) {
        alert('In a real extension, this would proceed to: ' + targetUrl);
        // For testing, we'll just show an alert instead of redirecting
        window.location.href = 'about:blank';
      }
    });
    
    reportSafeBtn.addEventListener('click', function() {
      if (targetUrl) {
        alert('In a real extension, this would report as safe: ' + targetUrl);
        // For testing, we'll just show an alert
        window.location.href = 'about:blank';
      }
    });
  }
})();