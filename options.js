// options.js
document.addEventListener('DOMContentLoaded', function() {
  const enableInterceptionCheckbox = document.getElementById('enable-interception');
  const enableBackendCheckbox = document.getElementById('enable-backend');
  const whitelistTextarea = document.getElementById('whitelist');
  const saveButton = document.getElementById('save');
  const statusDiv = document.getElementById('status');

  // Load saved settings
  chrome.storage.sync.get(['enableGlobalInterception', 'enableBackendVerification', 'whitelist'], function(result) {
    if (result.enableGlobalInterception !== undefined) {
      enableInterceptionCheckbox.checked = result.enableGlobalInterception;
    }
    
    if (result.enableBackendVerification !== undefined) {
      enableBackendCheckbox.checked = result.enableBackendVerification;
    }
    
    if (result.whitelist) {
      whitelistTextarea.value = result.whitelist.join('\n');
    }
  });

  // Save settings
  saveButton.addEventListener('click', function() {
    const enableGlobalInterception = enableInterceptionCheckbox.checked;
    const enableBackendVerification = enableBackendCheckbox.checked;
    
    const domains = whitelistTextarea.value
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);

    // Validate domains
    const validDomains = [];
    let hasErrors = false;

    for (const domain of domains) {
      try {
        // Basic validation - check if it's a valid domain format
        if (domain.includes('.') && !domain.includes(' ') && !domain.includes('/')) {
          validDomains.push(domain.toLowerCase());
        } else {
          hasErrors = true;
        }
      } catch (e) {
        hasErrors = true;
      }
    }

    chrome.storage.sync.set({ 
      enableGlobalInterception: enableGlobalInterception,
      enableBackendVerification: enableBackendVerification,
      whitelist: validDomains 
    }, function() {
      if (chrome.runtime.lastError) {
        showStatus('Error saving settings: ' + chrome.runtime.lastError.message, 'error');
      } else {
        showStatus(
          hasErrors 
            ? 'Settings saved with some invalid entries removed.' 
            : 'Settings saved successfully!', 
          hasErrors ? 'error' : 'success'
        );
        
        // Clear status after 3 seconds
        setTimeout(() => {
          statusDiv.style.display = 'none';
        }, 3000);
      }
    });
  });

  function showStatus(message, type) {
    statusDiv.textContent = message;
    statusDiv.className = 'status ' + type;
    statusDiv.style.display = 'block';
  }
});