// warning.js - Handles the warning page logic
(function() {
  // Get URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  const targetUrl = urlParams.get('url');
  const reasonsParam = urlParams.get('reasons');
  const requestId = urlParams.get('requestId');
  
  // DOM elements
  const targetUrlElement = document.getElementById('target-url');
  const reasonsListElement = document.getElementById('reasons-list');
  const proceedBtn = document.getElementById('proceed-btn');
  const backBtn = document.getElementById('back-btn');
  const reportSafeBtn = document.getElementById('report-safe-btn');
  
  // Display target URL
  if (targetUrl) {
    targetUrlElement.textContent = decodeURIComponent(targetUrl);
  } else {
    targetUrlElement.textContent = 'Unknown URL';
  }
  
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