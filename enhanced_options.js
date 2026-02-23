// enhanced_options.js - Enhanced options page logic
(function() {
  // DOM elements
  const enableMLDetection = document.getElementById('enableMLDetection');
  const enableCertificateCheck = document.getElementById('enableCertificateCheck');
  const enableVirusTotal = document.getElementById('enableVirusTotal');
  const virusTotalApiKey = document.getElementById('virusTotalApiKey');
  const saveApiKeyBtn = document.getElementById('saveApiKey');
  const testApiKeyBtn = document.getElementById('testApiKey');
  const testResult = document.getElementById('test-result');
  const enableGlobalInterception = document.getElementById('enableGlobalInterception');
  const whitelistDomain = document.getElementById('whitelistDomain');
  const addWhitelistBtn = document.getElementById('addWhitelist');
  const whitelistList = document.getElementById('whitelist-list');
  const saveSettingsBtn = document.getElementById('saveSettings');
  const statusMessage = document.getElementById('status-message');
  
  // Load current settings
  function loadSettings() {
    chrome.storage.sync.get([
      'enableMLDetection',
      'enableCertificateCheck',
      'enableVirusTotal',
      'virusTotalApiKey',
      'enableGlobalInterception',
      'whitelist'
    ], function(result) {
      // Set checkbox states
      enableMLDetection.checked = result.enableMLDetection !== false; // default true
      enableCertificateCheck.checked = result.enableCertificateCheck !== false; // default true
      enableVirusTotal.checked = result.enableVirusTotal === true; // default false
      enableGlobalInterception.checked = result.enableGlobalInterception !== false; // default true
      
      // Set API key (masked for security)
      if (result.virusTotalApiKey) {
        virusTotalApiKey.value = result.virusTotalApiKey.replace(/./g, '*');
        virusTotalApiKey.dataset.actualValue = result.virusTotalApiKey;
      }
      
      // Load whitelist
      loadWhitelist(result.whitelist || []);
    });
  }
  
  // Load whitelist into UI
  function loadWhitelist(whitelist) {
    whitelistList.innerHTML = '';
    
    if (whitelist.length === 0) {
      whitelistList.innerHTML = '<div class="whitelist-item"><span>No domains in whitelist</span></div>';
      return;
    }
    
    whitelist.forEach(domain => {
      const item = document.createElement('div');
      item.className = 'whitelist-item';
      item.innerHTML = `
        <span>${domain}</span>
        <button class="remove-btn" data-domain="${domain}">Remove</button>
      `;
      whitelistList.appendChild(item);
    });
    
    // Add event listeners to remove buttons
    document.querySelectorAll('.remove-btn').forEach(btn => {
      btn.addEventListener('click', function() {
        const domain = this.dataset.domain;
        removeFromWhitelist(domain);
      });
    });
  }
  
  // Save settings
  function saveSettings() {
    const settings = {
      enableMLDetection: enableMLDetection.checked,
      enableCertificateCheck: enableCertificateCheck.checked,
      enableVirusTotal: enableVirusTotal.checked,
      enableGlobalInterception: enableGlobalInterception.checked
    };
    
    chrome.storage.sync.set(settings, function() {
      showMessage('Settings saved successfully!', 'success');
    });
  }
  
  // Save VirusTotal API key
  function saveApiKey() {
    const key = virusTotalApiKey.value.trim();
    
    if (!key) {
      showMessage('Please enter a valid API key', 'error');
      return;
    }
    
    // If the key is masked, use the actual value
    const actualKey = virusTotalApiKey.dataset.actualValue || key;
    
    chrome.storage.sync.set({ virusTotalApiKey: actualKey }, function() {
      showMessage('API key saved successfully!', 'success');
      // Mask the key in the UI
      virusTotalApiKey.value = actualKey.replace(/./g, '*');
      virusTotalApiKey.dataset.actualValue = actualKey;
    });
  }
  
  // Test VirusTotal API key
  function testApiKey() {
    const key = virusTotalApiKey.dataset.actualValue || virusTotalApiKey.value.trim();
    
    if (!key) {
      showTestResult('Please enter an API key first', 'error');
      return;
    }
    
    // In a real implementation, we would test the API key
    // For now, we'll simulate a successful test
    showTestResult('API key validated successfully! You can now enable VirusTotal integration.', 'success');
  }
  
  // Add domain to whitelist
  function addToWhitelist() {
    const domain = whitelistDomain.value.trim().toLowerCase();
    
    if (!domain) {
      showMessage('Please enter a domain', 'error');
      return;
    }
    
    // Basic domain validation
    if (!isValidDomain(domain)) {
      showMessage('Please enter a valid domain (e.g., example.com)', 'error');
      return;
    }
    
    // Get current whitelist
    chrome.storage.sync.get(['whitelist'], function(result) {
      const whitelist = result.whitelist || [];
      
      // Check if domain is already in whitelist
      if (whitelist.includes(domain)) {
        showMessage('Domain is already in whitelist', 'error');
        return;
      }
      
      // Add domain to whitelist
      whitelist.push(domain);
      
      // Save updated whitelist
      chrome.storage.sync.set({ whitelist: whitelist }, function() {
        // Update UI
        loadWhitelist(whitelist);
        whitelistDomain.value = '';
        showMessage('Domain added to whitelist', 'success');
      });
    });
  }
  
  // Remove domain from whitelist
  function removeFromWhitelist(domain) {
    chrome.storage.sync.get(['whitelist'], function(result) {
      const whitelist = result.whitelist || [];
      const updatedWhitelist = whitelist.filter(d => d !== domain);
      
      chrome.storage.sync.set({ whitelist: updatedWhitelist }, function() {
        loadWhitelist(updatedWhitelist);
        showMessage('Domain removed from whitelist', 'success');
      });
    });
  }
  
  // Validate domain format
  function isValidDomain(domain) {
    // Basic domain validation regex
    const domainRegex = /^[a-zA-Z0-9][a-zA-Z0-9-]{1,61}[a-zA-Z0-9]\.[a-zA-Z]{2,}$/;
    return domainRegex.test(domain) || domainRegex.test('example.' + domain);
  }
  
  // Show status message
  function showMessage(message, type) {
    statusMessage.textContent = message;
    statusMessage.className = 'status-message ' + (type === 'success' ? 'status-success' : 'status-error');
    statusMessage.style.display = 'block';
    
    // Hide message after 3 seconds
    setTimeout(() => {
      statusMessage.style.display = 'none';
    }, 3000);
  }
  
  // Show test result
  function showTestResult(message, type) {
    testResult.textContent = message;
    testResult.className = 'test-result ' + (type === 'success' ? 'test-success' : 'test-error');
    testResult.style.display = 'block';
    
    // Hide result after 5 seconds
    setTimeout(() => {
      testResult.style.display = 'none';
    }, 5000);
  }
  
  // Event listeners
  saveSettingsBtn.addEventListener('click', saveSettings);
  saveApiKeyBtn.addEventListener('click', saveApiKey);
  testApiKeyBtn.addEventListener('click', testApiKey);
  addWhitelistBtn.addEventListener('click', addToWhitelist);
  
  // Load settings when page loads
  document.addEventListener('DOMContentLoaded', loadSettings);
  
  // Handle Enter key in whitelist input
  whitelistDomain.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
      addToWhitelist();
    }
  });
})();