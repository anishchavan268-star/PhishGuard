// contentScript.js - Enhanced for dynamic links and whitelist checking
(function(){
  const SUSPICIOUS_THRESHOLD = 0.5; // Lowered threshold to catch more suspicious URLs

  // Check if domain is in whitelist
  function isWhitelisted(url) {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname;
      
      // Get whitelist from storage (synchronous check using cached value)
      if (window.phishGuardWhitelist) {
        return window.phishGuardWhitelist.some(domain => 
          hostname === domain || hostname.endsWith('.' + domain)
        );
      }
    } catch (e) {
      // Invalid URL
      return false;
    }
    return false;
  }

  // Load whitelist on script initialization
  function loadWhitelist() {
    try {
      chrome.storage.sync.get(['whitelist'], function(result) {
        if (result.whitelist && Array.isArray(result.whitelist)) {
          window.phishGuardWhitelist = result.whitelist;
        } else {
          window.phishGuardWhitelist = [];
        }
        debugLog("Whitelist loaded:", window.phishGuardWhitelist);
      });
    } catch (e) {
      window.phishGuardWhitelist = [];
      debugLog("Error loading whitelist:", e);
    }
  }

  function createModal() {
    if (document.getElementById('phishguard-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'phishguard-modal';
    modal.style.position = 'fixed';
    modal.style.zIndex = 2147483647;
    modal.style.left = '0';
    modal.style.top = '0';
    modal.style.width = '100%';
    modal.style.height = '100%';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.backgroundColor = 'rgba(0,0,0,0.4)';

    const box = document.createElement('div');
    box.style.width = '520px';
    box.style.maxWidth = '90%';
    box.style.background = 'white';
    box.style.borderRadius = '8px';
    box.style.padding = '16px';
    box.style.boxShadow = '0 6px 30px rgba(0,0,0,0.3)';
    box.style.fontFamily = 'Arial, sans-serif';
    box.style.color = '#111';

    box.innerHTML = `
      <h3 style="margin:0 0 8px 0;">⚠️ Suspicious Link Detected</h3>
      <div id="phishguard-modal-reasons" style="margin-bottom:12px; max-height:220px; overflow:auto;"></div>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button id="phishguard-cancel" style="padding:8px 12px; border-radius:6px; border:1px solid #ccc; background:#fff;">Cancel</button>
        <button id="phishguard-proceed" style="padding:8px 12px; border-radius:6px; border:none; background:#2d7cff; color:#fff;">Proceed anyway</button>
      </div>
      <div style="font-size:12px; color:#666; margin-top:8px;">You can add trusted domains to the extension options.</div>
    `;

    modal.appendChild(box);
    document.body.appendChild(modal);
  }

  function showModal(reasonsText, onProceed, onCancel) {
    createModal();
    const modal = document.getElementById('phishguard-modal');
    const reasonsDiv = document.getElementById('phishguard-modal-reasons');
    reasonsDiv.innerHTML = '';

    reasonsText.forEach(r => {
      const p = document.createElement('div');
      p.style.marginBottom = '6px';
      p.textContent = '• ' + r;
      reasonsDiv.appendChild(p);
    });

    modal.style.display = 'flex';

    const cancelBtn = document.getElementById('phishguard-cancel');
    const proceedBtn = document.getElementById('phishguard-proceed');

    function cleanup() {
      modal.style.display = 'none';
      cancelBtn.removeEventListener('click', onCancelClick);
      proceedBtn.removeEventListener('click', onProceedClick);
    }

    function onCancelClick() {
      cleanup();
      if (onCancel) onCancel();
    }
    function onProceedClick() {
      cleanup();
      if (onProceed) onProceed();
    }

    cancelBtn.addEventListener('click', onCancelClick);
    proceedBtn.addEventListener('click', onProceedClick);
  }

  function openUrlWithTarget(url, anchor, modifiers) {
    // preserve ctrl/cmd/shift if user used it
    if (modifiers && (modifiers.ctrlKey || modifiers.metaKey || modifiers.shiftKey)) {
      window.open(url, '_blank', 'noopener');
    } else if (anchor && anchor.target === '_blank') {
      window.open(url, '_blank', 'noopener');
    } else {
      window.location.href = url;
    }
  }

  // Debug helper to print events
  function debugLog(...args) {
    try { console.log("[PhishGuard] ", ...args); } catch(e) {}
  }

  // Handle link click event
  function handleClickEvent(e) {
    try {
      const a = e.target.closest('a');
      if (!a || !a.href) {
        debugLog("No link found in click event");
        return false;
      }

      debugLog("Click intercepted. href=", a.href);

      // If user held modifier keys (open in new tab), capture them
      const modifiers = { ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey };

      const href = a.href;
      const anchorText = (a.innerText || a.getAttribute('aria-label') || a.title || '').trim();

      // Check if domain is whitelisted
      if (isWhitelisted(href)) {
        debugLog("Domain is whitelisted. Navigating.");
        openUrlWithTarget(href, a, modifiers);
        return;
      }

      // Run heuristics
      const result = window.PhishHeur.scoreUrl(href, anchorText);
      debugLog("Heuristic score:", result);

      // Show modal if score is above threshold or if there are any reasons
      if (result.score >= SUSPICIOUS_THRESHOLD || result.reasons.length > 0) {
        if (result.score >= SUSPICIOUS_THRESHOLD) {
          debugLog("URL flagged as suspicious. Showing modal.");
        } else {
          debugLog("URL has some issues but below threshold. Showing modal for debugging.");
        }
        
        // Prevent default navigation to check
        e.preventDefault();
        e.stopPropagation();
        
        showModal(result.reasons, () => {
          openUrlWithTarget(href, a, modifiers);
        }, () => {
          // cancel: do nothing
          debugLog("User cancelled navigation to", href);
        });
      } else {
        debugLog("URL considered safe (below threshold). Navigating.");
        // Only prevent default if we're going to show a modal
        // openUrlWithTarget(href, a, modifiers);
      }
    } catch (err) {
      console.error("[PhishGuard] Error handling click:", err);
    }
    return true;
  }

  // Observe DOM for dynamically added links
  function observeLinks() {
    const observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(mutation) {
        mutation.addedNodes.forEach(function(node) {
          if (node.nodeType === 1) { // Element node
            // Check if the added node itself is a link
            if (node.tagName === 'A' && node.href) {
              attachClickListener(node);
            }
            // Check if any descendants are links
            const links = node.querySelectorAll && node.querySelectorAll('a[href]');
            if (links) {
              links.forEach(attachClickListener);
            }
          }
        });
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // Attach click listener to a link
  function attachClickListener(link) {
    // Remove existing listeners to avoid duplicates
    link.removeEventListener('click', handleClickEvent, true);
    link.addEventListener('click', handleClickEvent, true);
    
    // Also attach to bubbling phase for completeness
    link.removeEventListener('click', handleClickEvent, false);
    link.addEventListener('click', handleClickEvent, false);
    
    debugLog("Attached click listener to link:", link.href);
  }

  // Attach listeners to existing links
  function attachToExistingLinks() {
    const links = document.querySelectorAll('a[href]');
    debugLog("Attaching to", links.length, "existing links");
    links.forEach(attachClickListener);
  }

  // Initialize
  function init() {
    loadWhitelist();
    
    // Attach to existing links
    attachToExistingLinks();
    
    // Observe for new links
    observeLinks();
    
    debugLog("Content script initialized with whitelist support and dynamic link handling.");
    
    // Add a test button to force show modal (for debugging)
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || 
        window.location.pathname.includes('test.html') || window.location.pathname.includes('debug.html') ||
        window.location.pathname.includes('advancedtest.html')) {
      const testBtn = document.createElement('button');
      testBtn.textContent = 'Force Show PhishGuard Modal';
      testBtn.style.position = 'fixed';
      testBtn.style.bottom = '10px';
      testBtn.style.right = '10px';
      testBtn.style.zIndex = 2147483646;
      testBtn.style.padding = '10px';
      testBtn.style.backgroundColor = '#ff6b6b';
      testBtn.style.color = 'white';
      testBtn.style.border = 'none';
      testBtn.style.borderRadius = '5px';
      testBtn.style.cursor = 'pointer';
      
      testBtn.addEventListener('click', function() {
        showModal([
          "This is a test modal",
          "It was triggered manually for debugging",
          "The PhishGuard modal system is working"
        ], function() {
          debugLog("User clicked Proceed in test modal");
        }, function() {
          debugLog("User clicked Cancel in test modal");
        });
      });
      
      document.body.appendChild(testBtn);
      debugLog("Added test button for debugging");
    }
  }

  // Run initialization when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      debugLog("DOMContentLoaded event fired");
      init();
    });
  } else {
    debugLog("Document already loaded, initializing immediately");
    init();
  }
  
  // Also listen for messages from background script (e.g., whitelist updates)
  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'whitelistUpdate') {
        window.phishGuardWhitelist = msg.whitelist;
        debugLog("Whitelist updated:", msg.whitelist);
      }
    });
  } catch (e) {
    debugLog("Error setting up message listener:", e);
  }
  
  // Listen for all click events on the document for debugging
  document.addEventListener('click', function(e) {
    debugLog("Document click event fired:", e.target.tagName, e.target.href);
  }, true);
})();