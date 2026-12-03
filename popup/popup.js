document.addEventListener("DOMContentLoaded", () => {
  const startButton = document.getElementById("start-btn");
  const delayRange = document.getElementById("delay-range");
  const delayValue = document.getElementById("delay-value");
  const pulseDot = document.getElementById("pulse-dot");
  const statusText = document.getElementById("status-text");
  const statusDetail = document.getElementById("status-detail");
  const progressContainer = document.getElementById("progress-container");
  const progressBarFill = document.getElementById("progress-bar-fill");
  const progressPercent = document.getElementById("progress-percent");
  const progressCount = document.getElementById("progress-count");

  // Support card elements
  const supportCard = document.getElementById("support-card");
  const supportTitle = document.getElementById("support-title");
  const supportDesc = document.getElementById("support-desc");

  // Domain warning elements
  const domainWarningBox = document.getElementById("domain-warning-box");
  const downloadControls = document.getElementById("download-controls");
  const currentDomainBadge = document.getElementById("current-domain-badge");
  const openScribdBtn = document.getElementById("open-scribd-btn");
  const openSlideShareBtn = document.getElementById("open-slideshare-btn");

  let activeTabId = null;

  const SLIDESHARE_NON_DECK_PREFIXES = [
    "/category/",
    "/explore",
    "/search",
    "/upload",
    "/login",
    "/signup",
    "/saved",
    "/about",
    "/popular",
    "/featured",
    "/settings",
    "/notifications",
    "/dashboard",
    "/top",
    "/developers",
    "/privacy",
    "/terms"
  ];

  // Helper functions for domain checking
  function getHostname(urlString) {
    try {
      return new URL(urlString).hostname;
    } catch (e) {
      return "";
    }
  }

  function isScribdDomain(urlString) {
    try {
      const hostname = new URL(urlString).hostname.toLowerCase();
      return hostname === "scribd.com" || hostname.endsWith(".scribd.com");
    } catch (e) {
      return false;
    }
  }

  function isScribdDocument(urlString) {
    return isScribdDomain(urlString) && (
      urlString.includes("/document/") ||
      urlString.includes("/doc/") ||
      urlString.includes("/embed")
    );
  }

  function isSlideShareDomain(urlString) {
    try {
      const hostname = new URL(urlString).hostname.toLowerCase();
      return hostname === "slideshare.net" || hostname.endsWith(".slideshare.net");
    } catch (e) {
      return false;
    }
  }

  function isSlideSharePresentation(urlString) {
    if (!isSlideShareDomain(urlString)) return false;
    try {
      const path = new URL(urlString).pathname.toLowerCase();
      if (path.startsWith("/slideshow/") || path.startsWith("/embed_code/")) {
        return true;
      }
      if (SLIDESHARE_NON_DECK_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix))) {
        return false;
      }
      const segments = path.split("/").filter(Boolean);
      return segments.length >= 2;
    } catch (e) {
      return false;
    }
  }

  function navigateToSite(targetUrl) {
    if (typeof chrome !== "undefined" && chrome.tabs) {
      if (activeTabId) {
        chrome.tabs.get(activeTabId, (tab) => {
          const currentUrl = tab ? (tab.url || "") : "";
          if (currentUrl.startsWith("chrome://") || currentUrl.startsWith("edge://") || currentUrl.startsWith("about:")) {
            chrome.tabs.create({ url: targetUrl });
          } else {
            chrome.tabs.update(activeTabId, { url: targetUrl });
          }
          window.close();
        });
      } else {
        chrome.tabs.create({ url: targetUrl });
        window.close();
      }
    } else {
      window.open(targetUrl, "_blank");
    }
  }

  // 1. Sync delay slider with displayed text value
  delayRange.addEventListener("input", (e) => {
    delayValue.innerText = `${e.target.value}ms`;
  });

  // 2. Check if active tab is on Scribd or SlideShare
  if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const activeTab = tabs[0];
      if (!activeTab) return;

      activeTabId = activeTab.id;
      const url = activeTab.url || "";
      const hostname = getHostname(url);
      const isScribd = isScribdDomain(url);
      const isSlideShare = isSlideShareDomain(url);

      if (!isScribd && !isSlideShare) {
        domainWarningBox.classList.remove("hidden");
        downloadControls.classList.add("hidden");

        if (hostname) {
          currentDomainBadge.innerText = hostname;
        } else if (url.startsWith("chrome://") || url.startsWith("edge://") || url.startsWith("about:")) {
          currentDomainBadge.innerText = "Browser page";
        } else {
          currentDomainBadge.innerText = "Unsupported site";
        }
        return;
      }

      domainWarningBox.classList.add("hidden");
      downloadControls.classList.remove("hidden");

      if (isScribd) {
        if (!isScribdDocument(url)) {
          startButton.disabled = true;
          startButton.querySelector(".btn-text").innerText = "Open a Scribd document";
          statusText.innerText = "No document open";
          statusDetail.innerText = "Navigate to a specific Scribd document page to save it as a PDF.";
          pulseDot.className = "status-dot active";
        } else {
          startButton.disabled = false;
          startButton.querySelector(".btn-text").innerText = "Prepare PDF";
          statusText.innerText = "Scribd document detected";
          statusDetail.innerText = "Scrolls all pages, then opens Print → Save as PDF.";
          pulseDot.className = "status-dot idle";
        }
      } else if (isSlideShare) {
        if (!isSlideSharePresentation(url)) {
          startButton.disabled = true;
          startButton.querySelector(".btn-text").innerText = "Open a SlideShare deck";
          statusText.innerText = "No slideshow open";
          statusDetail.innerText = "Navigate to a specific SlideShare presentation to save it as a PDF.";
          pulseDot.className = "status-dot active";
        } else {
          startButton.disabled = false;
          startButton.querySelector(".btn-text").innerText = "Prepare PDF";
          statusText.innerText = "SlideShare deck detected";
          statusDetail.innerText = "Loads HD slides, then opens Print → Save as PDF.";
          pulseDot.className = "status-dot idle";
        }
      }
    });
  }

  // 3. Handle navigation to Scribd / SlideShare from unsupported domains
  if (openScribdBtn) {
    openScribdBtn.addEventListener("click", () => navigateToSite("https://www.scribd.com"));
  }
  if (openSlideShareBtn) {
    openSlideShareBtn.addEventListener("click", () => navigateToSite("https://www.slideshare.net"));
  }

  // 4. Send START_DOWNLOAD to content script, injecting dynamically if needed
  function sendStartDownloadMessage(tabId, scrollDelay, siteLabel, allowInjectRetry = true) {
    chrome.tabs.sendMessage(tabId, { action: "START_DOWNLOAD", scrollDelay }, () => {
      if (!chrome.runtime.lastError) return;

      if (allowInjectRetry && chrome.scripting && chrome.scripting.executeScript) {
        chrome.scripting.executeScript(
          { target: { tabId }, files: ["constants.js", "content.js"] },
          () => {
            if (chrome.runtime.lastError) {
              showRefreshRequired(siteLabel);
              return;
            }
            sendStartDownloadMessage(tabId, scrollDelay, siteLabel, false);
          }
        );
      } else {
        showRefreshRequired(siteLabel);
      }
    });
  }

  function showRefreshRequired(siteLabel) {
    statusText.innerText = "Refresh required";
    statusDetail.innerText = `Reload this ${siteLabel} tab, then click Prepare PDF again.`;
    pulseDot.className = "status-dot error";

    startButton.disabled = false;
    startButton.querySelector(".btn-text").innerText = "Prepare PDF";
    progressContainer.classList.add("hidden");
  }

  // 5. Handle free download action
  function startDownload(tabOrId) {
    const handleTab = async (tab) => {
      if (!tab) return;
      const tabId = tab.id;
      const url = tab.url || "";
      const scrollDelay = parseInt(delayRange.value, 10);

      // Scribd document pages redirect to the clean embed view first
      const scribdMatch = url.match(/https?:\/\/(?:[^/]+\.)?scribd\.com\/(?:document|doc)\/(\d+)/);
      if (scribdMatch) {
        const docId = scribdMatch[1];
        const embedUrl = `https://www.scribd.com/embeds/${docId}/content?start_download=true&scroll_delay=${scrollDelay}&original_url=${encodeURIComponent(url)}&doc_title=${encodeURIComponent(tab.title || "")}`;
        chrome.tabs.update(tabId, { url: embedUrl });
        window.close();
        return;
      }

      const isSlideShare = isSlideShareDomain(url);
      const siteLabel = isSlideShare ? "SlideShare" : "Scribd";

      // SlideShare pages and already-open Scribd embed pages run directly via content script
      startButton.disabled = true;
      startButton.querySelector(".btn-text").innerText = "Preparing...";
      progressContainer.classList.remove("hidden");
      progressBarFill.style.width = "0%";
      progressPercent.innerText = "0%";
      progressCount.innerText = "Starting...";

      pulseDot.className = "status-dot active";
      statusText.innerText = "Preparing PDF";
      statusDetail.innerText = isSlideShare
        ? "Connecting to the SlideShare presentation..."
        : "Connecting to the Scribd document...";

      sendStartDownloadMessage(tabId, scrollDelay, siteLabel, true);
    };

    if (tabOrId && typeof tabOrId === "object" && tabOrId.id) {
      return handleTab(tabOrId);
    } else if (tabOrId) {
      return new Promise((resolve) => chrome.tabs.get(tabOrId, (t) => resolve(handleTab(t))));
    } else {
      return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs && tabs[0]) resolve(handleTab(tabs[0]));
          else resolve();
        });
      });
    }
  }

  startButton.addEventListener("click", () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0]) {
        startDownload(tabs[0]);
      } else if (activeTabId) {
        startDownload(activeTabId);
      }
    });
  });

  // 6. Listen for progress updates from the content script
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (sender && sender.tab && sender.tab.id && activeTabId && sender.tab.id !== activeTabId) {
        return;
      }
      if (message.action === "PROGRESS") {
        updateUI(message);
      } else if (message.action === "ERROR") {
        handleError(message.message);
      } else if (message.action === "CANCELLED") {
        pulseDot.className = "status-dot idle";
        statusText.innerText = "Cancelled";
        statusDetail.innerText = "Click Prepare PDF whenever you want to try again.";
        progressContainer.classList.add("hidden");
        startButton.disabled = false;
        startButton.querySelector(".btn-text").innerText = "Prepare PDF";
      }
    });
  }

  function updateUI(msg) {
    const unit = msg.unit || "Page";

    if (msg.status === "scrolling") {
      pulseDot.className = "status-dot active";
      statusText.innerText = unit === "Slide" ? "Scanning slides..." : "Loading pages...";
      statusDetail.innerText = unit === "Slide"
        ? "Scrolling through the deck to find every slide."
        : "Scrolling through the document so every page loads.";

      const percent = Math.round((msg.current / msg.total) * 100) || 0;
      progressBarFill.style.width = `${percent}%`;
      progressPercent.innerText = `${percent}%`;
      progressCount.innerText = `${unit} ${msg.current} / ${msg.total}`;
    } else if (msg.status === "loading_slides") {
      pulseDot.className = "status-dot active";
      statusText.innerText = "Loading HD slides...";
      statusDetail.innerText = "Fetching high-resolution slide images.";

      const percent = Math.round((msg.current / msg.total) * 100) || 0;
      progressBarFill.style.width = `${percent}%`;
      progressPercent.innerText = `${percent}%`;
      progressCount.innerText = `${unit} ${msg.current} / ${msg.total}`;
    } else if (msg.status === "rendering") {
      pulseDot.className = "status-dot active";
      statusText.innerText = "Formatting layout...";
      statusDetail.innerText = "Setting page dimensions for clean printing.";

      progressBarFill.style.width = "95%";
      progressPercent.innerText = "95%";
      progressCount.innerText = "Almost ready...";
    } else if (msg.status === "printing") {
      pulseDot.className = "status-dot active";
      statusText.innerText = "Print dialog opened";
      statusDetail.innerText = "Choose “Save as PDF” as the destination to save.";

      progressBarFill.style.width = "100%";
      progressPercent.innerText = "100%";
      progressCount.innerText = "Ready to save";
    } else if (msg.status === "completed") {
      pulseDot.className = "status-dot success";
      statusText.innerText = "PDF ready";
      statusDetail.innerText = "Page restored. You can prepare another document anytime.";

      startButton.disabled = false;
      startButton.querySelector(".btn-text").innerText = "Prepare PDF";

      if (supportCard && supportTitle && supportDesc) {
        supportCard.classList.add("highlight");
        supportTitle.innerText = "PDF saved! Find this useful?";
        supportDesc.innerText = "If this saved you time or a subscription, consider buying me a coffee.";
      }
    }
  }

  function handleError(errMessage) {
    pulseDot.className = "status-dot error";
    statusText.innerText = "Could not prepare PDF";
    statusDetail.innerText = errMessage || "Something went wrong. Please try again.";

    startButton.disabled = false;
    startButton.querySelector(".btn-text").innerText = "Try again";
  }

  // 7. Bind APP_CONFIG dynamically to HTML elements
  if (typeof APP_CONFIG !== "undefined") {
    const versionEl = document.getElementById("app-version");
    if (versionEl && APP_CONFIG.VERSION) versionEl.innerText = `v${APP_CONFIG.VERSION}`;

    if (APP_CONFIG.DEFAULT_SCROLL_DELAY_MS && delayRange && delayValue) {
      delayRange.value = APP_CONFIG.DEFAULT_SCROLL_DELAY_MS;
      delayValue.innerText = `${APP_CONFIG.DEFAULT_SCROLL_DELAY_MS}ms`;
    }

    const projectLink = document.getElementById("btn-rate");
    if (projectLink && APP_CONFIG.PROJECT_URL) {
      projectLink.setAttribute("href", APP_CONFIG.PROJECT_URL);
    }

    const issuesLink = document.getElementById("btn-feedback");
    if (issuesLink && APP_CONFIG.ISSUES_URL) {
      issuesLink.setAttribute("href", APP_CONFIG.ISSUES_URL);
    }

    const supportLink = document.getElementById("btn-support");
    if (supportLink && APP_CONFIG.SUPPORT_URL) {
      supportLink.setAttribute("href", APP_CONFIG.SUPPORT_URL);
    }
  }

  // 8. Open external links safely in a new tab
  document.querySelectorAll(".external-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const url = link.getAttribute("href");
      if (url && url !== "#") {
        if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, "_blank", "noopener,noreferrer");
        }
      }
    });
  });
});
