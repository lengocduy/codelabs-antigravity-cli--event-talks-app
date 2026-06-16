/**
 * BigQuery Release Notes Hub & Share Tracker
 * Frontend Application Logic
 */

// Application State
let updatesList = [];
let selectedUpdates = new Set();
let isSelectMode = false;
let currentDraftType = 'single'; // 'single', 'combined', 'thread'

// Constants
const TWITTER_CHAR_LIMIT = 280;
const TCO_LINK_LENGTH = 23; // Twitter counts all URLs as 23 chars

// DOM Elements
const elements = {
    timeline: document.getElementById('updatesTimeline'),
    emptyState: document.getElementById('emptyState'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    filterChips: document.getElementById('filterChips'),
    refreshBtn: document.getElementById('refreshBtn'),
    refreshSpinner: document.getElementById('refreshSpinner'),
    selectModeBtn: document.getElementById('selectModeBtn'),
    
    // Stats
    statTotal: document.getElementById('stat-total'),
    statFeature: document.getElementById('stat-feature'),
    statIssue: document.getElementById('stat-issue'),
    statChange: document.getElementById('stat-change'),
    
    // Bulk bar
    bulkBar: document.getElementById('bulkActionBar'),
    selectedCount: document.getElementById('selectedCount'),
    bulkClearBtn: document.getElementById('bulkClearBtn'),
    bulkTweetBtn: document.getElementById('bulkTweetBtn'),
    
    // Modal
    tweetModal: document.getElementById('tweetModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    tweetContent: document.getElementById('tweetContent'),
    charCount: document.getElementById('charCount'),
    charProgressCircle: document.getElementById('charProgressCircle'),
    hashtagChips: document.getElementById('hashtagChips'),
    copyTweetBtn: document.getElementById('copyTweetBtn'),
    sendTweetBtn: document.getElementById('sendTweetBtn'),
    tweetSubmitText: document.getElementById('tweetSubmitText'),
    threadOptionLabel: document.getElementById('threadOptionLabel'),
    threadCheckbox: document.getElementById('threadCheckbox'),
    threadPreview: document.getElementById('threadPreview'),
    threadTweetsList: document.getElementById('threadTweetsList'),
    
    // Active filters
    activeFiltersInfo: document.getElementById('activeFiltersInfo'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    resetSearchBtn: document.getElementById('resetSearchBtn')
};

// Circle progress ring configuration
const circleRadius = 12;
const circleCircumference = 2 * Math.PI * circleRadius;
if (elements.charProgressCircle) {
    elements.charProgressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    elements.charProgressCircle.style.strokeDashoffset = circleCircumference;
}

/* ----------------------------------------------------
   1. API CALLS & FEED INITIALIZATION
   ---------------------------------------------------- */

// Fetch updates from the Flask server
async function fetchUpdates(bypassCache = false) {
    showLoading();
    try {
        const url = `/api/updates${bypassCache ? '?bypass_cache=true' : ''}`;
        const response = await fetch(url);
        const data = await response.json();
        
        if (data.success) {
            updatesList = data.updates;
            updateStats(updatesList);
            renderTimeline(updatesList);
            
            if (bypassCache) {
                showToast('Feed refreshed with latest updates!', 'success');
            }
        } else {
            showToast(`Error: ${data.error || 'Failed to fetch updates'}`, 'error');
            showEmptyState();
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showToast('Network error while fetching feed. Please check if server is running.', 'error');
        showEmptyState();
    } finally {
        hideLoading();
    }
}

// Reset loader and show skeleton loader
function showLoading() {
    elements.refreshSpinner.classList.add('spinning');
    elements.refreshBtn.disabled = true;
    
    // Inject skeletons
    elements.timeline.innerHTML = `
        <div class="skeleton-loader">
            <div class="skeleton-card"><div class="skeleton-header"></div><div class="skeleton-body"></div><div class="skeleton-footer"></div></div>
            <div class="skeleton-card"><div class="skeleton-header"></div><div class="skeleton-body"></div><div class="skeleton-footer"></div></div>
            <div class="skeleton-card"><div class="skeleton-header"></div><div class="skeleton-body"></div><div class="skeleton-footer"></div></div>
        </div>
    `;
    elements.emptyState.style.display = 'none';
}

function hideLoading() {
    elements.refreshSpinner.classList.remove('spinning');
    elements.refreshBtn.disabled = false;
}

// Update statistics panel
function updateStats(updates) {
    elements.statTotal.textContent = updates.length;
    
    const features = updates.filter(u => u.type.toLowerCase() === 'feature').length;
    const issues = updates.filter(u => u.type.toLowerCase() === 'issue').length;
    const changes = updates.filter(u => ['change', 'deprecation'].includes(u.type.toLowerCase())).length;
    
    elements.statFeature.textContent = features;
    elements.statIssue.textContent = issues;
    elements.statChange.textContent = changes;
}

/* ----------------------------------------------------
   2. RENDERING TIMELINE & CUSTOM CARDS
   ---------------------------------------------------- */

// Render the updates timeline in the DOM
function renderTimeline(updates) {
    if (!updates || updates.length === 0) {
        showEmptyState();
        return;
    }
    
    elements.emptyState.style.display = 'none';
    elements.timeline.innerHTML = '';
    
    // Add central line back if there is content
    const line = document.createElement('div');
    line.className = 'timeline-line';
    elements.timeline.appendChild(line);
    
    const feedContainer = document.createElement('div');
    feedContainer.className = 'timeline-feed';
    
    updates.forEach((update) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'timeline-card-wrapper';
        
        // Build card HTML
        const isSelected = selectedUpdates.has(update.id);
        const typeClass = `type-${update.type.toLowerCase()}`;
        
        wrapper.innerHTML = `
            <article class="update-card ${typeClass} ${isSelected ? 'selected' : ''}" data-id="${update.id}">
                <!-- Checkbox overlay -->
                <div class="card-select-overlay">
                    <div class="custom-checkbox" aria-label="Select update for tweeting"></div>
                </div>
                
                <!-- Card Header -->
                <div class="card-header">
                    <div class="card-meta">
                        <span class="card-badge">${update.type}</span>
                        <time class="card-date" datetime="${update.date_iso || ''}">${update.date}</time>
                    </div>
                </div>
                
                <!-- Card Body (Parsed Feed HTML) -->
                <div class="card-body">
                    ${update.html}
                </div>
                
                <!-- Card Footer (Actions) -->
                <div class="card-footer">
                    <button class="btn-icon-only btn-copy-link" data-tooltip="Copy Direct Link" data-link="${update.link}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                        </svg>
                    </button>
                    <button class="btn-icon-only btn-copy-text" data-tooltip="Copy Text Content">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                    </button>
                    <button class="btn-icon-only btn-share-tweet" data-tooltip="Tweet this Update">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                    </button>
                </div>
            </article>
        `;
        
        // Setup Card Interaction Events
        const card = wrapper.querySelector('.update-card');
        
        // Card click handler (handles selection)
        card.addEventListener('click', (e) => {
            // If user clicks a link, button, or icon inside the card, don't toggle selection (unless in select mode and it's the checkbox itself)
            if (e.target.closest('a') || e.target.closest('.btn-icon-only')) {
                return;
            }
            
            if (isSelectMode) {
                toggleCardSelection(update.id, card);
            } else {
                // If not in select mode, highlight card or click checkbox directly
                if (e.target.closest('.card-select-overlay')) {
                    // Turn on select mode and select it
                    toggleSelectMode(true);
                    toggleCardSelection(update.id, card);
                }
            }
        });
        
        // Copy Link button event
        const copyLinkBtn = wrapper.querySelector('.btn-copy-link');
        copyLinkBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const url = copyLinkBtn.getAttribute('data-link');
            navigator.clipboard.writeText(url).then(() => {
                showToast('Link copied to clipboard!', 'success');
            }).catch(err => {
                showToast('Failed to copy link', 'error');
            });
        });
        
        // Copy Text button event
        const copyTextBtn = wrapper.querySelector('.btn-copy-text');
        copyTextBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            navigator.clipboard.writeText(update.text).then(() => {
                showToast('Text copied to clipboard!', 'success');
            }).catch(err => {
                showToast('Failed to copy text', 'error');
            });
        });
        
        // Share Tweet button event
        const shareTweetBtn = wrapper.querySelector('.btn-share-tweet');
        shareTweetBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openTweetComposer([update]);
        });
        
        feedContainer.appendChild(wrapper);
    });
    
    elements.timeline.appendChild(feedContainer);
}

function showEmptyState() {
    elements.timeline.innerHTML = '';
    elements.emptyState.style.display = 'block';
}

/* ----------------------------------------------------
   3. SELECTION & BULK ACTIONS
   ---------------------------------------------------- */

// Toggle Selection Mode
function toggleSelectMode(forceState = null) {
    isSelectMode = forceState !== null ? forceState : !isSelectMode;
    
    if (isSelectMode) {
        document.body.classList.add('select-mode-active');
        elements.selectModeBtn.classList.add('active');
        elements.selectModeBtn.querySelector('span').textContent = 'Cancel Select';
    } else {
        document.body.classList.remove('select-mode-active');
        elements.selectModeBtn.classList.remove('active');
        elements.selectModeBtn.querySelector('span').textContent = 'Select Mode';
        clearSelection();
    }
}

// Toggle individual card selection
function toggleCardSelection(id, cardElement) {
    if (selectedUpdates.has(id)) {
        selectedUpdates.delete(id);
        cardElement.classList.remove('selected');
    } else {
        selectedUpdates.add(id);
        cardElement.classList.add('selected');
    }
    
    updateBulkActionBar();
}

// Clear all selected updates
function clearSelection() {
    selectedUpdates.clear();
    document.querySelectorAll('.update-card.selected').forEach(card => {
        card.classList.remove('selected');
    });
    updateBulkActionBar();
}

// Update the bottom bulk action float bar
function updateBulkActionBar() {
    const count = selectedUpdates.size;
    elements.selectedCount.textContent = count;
    
    if (count > 0) {
        elements.bulkBar.classList.add('visible');
    } else {
        elements.bulkBar.classList.remove('visible');
        if (isSelectMode && count === 0) {
            // Optional: keep bar visible or toggle off
        }
    }
}

/* ----------------------------------------------------
   4. SEARCHING & FILTERING
   ---------------------------------------------------- */

// Filter updates based on active query and category chip
function applyFilters() {
    const query = elements.searchInput.value.toLowerCase().trim();
    const activeChip = elements.filterChips.querySelector('.chip.active');
    const category = activeChip ? activeChip.getAttribute('data-filter') : 'all';
    
    // Toggle Search clear button visibility
    elements.clearSearchBtn.style.display = query ? 'flex' : 'none';
    
    // Filter logic
    const filtered = updatesList.filter(update => {
        const matchesSearch = query === '' || 
            update.text.toLowerCase().includes(query) || 
            update.type.toLowerCase().includes(query) || 
            update.date.toLowerCase().includes(query);
            
        const matchesCategory = category === 'all' || 
            update.type.toLowerCase() === category;
            
        return matchesSearch && matchesCategory;
    });
    
    // Toggle reset filters helper label
    if (query !== '' || category !== 'all') {
        elements.activeFiltersInfo.style.display = 'flex';
        elements.activeFiltersInfo.querySelector('.info-text').textContent = 
            `Filtered: Showing ${filtered.length} of ${updatesList.length} updates.`;
    } else {
        elements.activeFiltersInfo.style.display = 'none';
    }
    
    renderTimeline(filtered);
}

// Reset all search and category filters
function resetFilters() {
    elements.searchInput.value = '';
    elements.filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    const allChip = elements.filterChips.querySelector('[data-filter="all"]');
    if (allChip) allChip.classList.add('active');
    applyFilters();
}

/* ----------------------------------------------------
   5. TWEET COMPOSER & SHARING
   ---------------------------------------------------- */

let updatesToDraft = [];

// Open the custom tweet composer modal
function openTweetComposer(updates) {
    updatesToDraft = updates;
    elements.tweetModal.classList.add('open');
    elements.tweetModal.setAttribute('aria-hidden', 'false');
    
    // Set type and layout
    if (updates.length === 1) {
        currentDraftType = 'single';
        elements.threadOptionLabel.style.display = 'none';
        elements.threadCheckbox.checked = false;
        elements.threadPreview.style.display = 'none';
        elements.tweetSubmitText.textContent = 'Tweet on X';
    } else {
        elements.threadOptionLabel.style.display = 'inline-flex';
        
        // Default to thread mode for multiple selected items
        elements.threadCheckbox.checked = true;
        currentDraftType = 'thread';
        elements.threadPreview.style.display = 'block';
        elements.tweetSubmitText.textContent = 'Post Thread';
    }
    
    // Trigger initial draft generation
    generateDraftText();
}

// Close the composer modal
function closeTweetComposer() {
    elements.tweetModal.classList.remove('open');
    elements.tweetModal.setAttribute('aria-hidden', 'true');
    // Clear state
    updatesToDraft = [];
}

// Generate drafted tweet text based on selected updates, hashtags, and thread options
function generateDraftText() {
    if (updatesToDraft.length === 0) return;
    
    // Gather active hashtags from chips
    const activeTags = Array.from(elements.hashtagChips.querySelectorAll('.hashtag-chip.active'))
        .map(chip => chip.getAttribute('data-tag'))
        .join(' ');
        
    const hashtagSpace = activeTags ? ' ' + activeTags : '';
    
    if (currentDraftType === 'single') {
        const update = updatesToDraft[0];
        
        // Target length calculation:
        // Max limit is 280. We subtract the links (always 23 chars on Twitter) and hashtags.
        // Format: "BigQuery Update (Feature - June 15, 2026): [Body] [Link] #BigQuery #GoogleCloud"
        const headerText = `BigQuery Update (${update.type} - ${update.date}): `;
        const linkPlaceholder = ` ${update.link}`;
        
        // Char counts (Twitter limits)
        const headerLen = headerText.length;
        const linkLen = TCO_LINK_LENGTH + 1; // 1 space + 23 char link
        const hashLen = hashtagSpace.length;
        
        const maxBodyLen = TWITTER_CHAR_LIMIT - headerLen - linkLen - hashLen;
        
        let bodyText = update.text;
        if (bodyText.length > maxBodyLen) {
            bodyText = bodyText.substring(0, maxBodyLen - 3) + '...';
        }
        
        elements.tweetContent.value = `${headerText}${bodyText}${linkPlaceholder}${hashtagSpace}`;
        elements.tweetContent.readOnly = false;
        updateCharCounter();
        
    } else if (currentDraftType === 'thread') {
        // In thread mode, the main text box is for the introductory tweet of the thread,
        // and we show previews for the rest of the tweets.
        const threadCount = updatesToDraft.length + 1;
        const introText = `📣 New Google Cloud BigQuery updates are here! Let's check out the details in this thread 👇 (1/${threadCount})${hashtagSpace}`;
        
        elements.tweetContent.value = introText;
        elements.tweetContent.readOnly = false;
        
        // Generate subsequent tweets preview
        renderThreadPreview(activeTags);
        updateCharCounter();
        
    } else if (currentDraftType === 'combined') {
        // Combined into a single tweet
        let intro = `📣 Multi-update Summary:\n`;
        const linkPlaceholder = `\nFull updates: ${updatesToDraft[0].link}`;
        
        const introLen = intro.length;
        const linkLen = TCO_LINK_LENGTH + 14; // spacing + link
        const hashLen = hashtagSpace.length;
        
        const availableForBody = TWITTER_CHAR_LIMIT - introLen - linkLen - hashLen;
        
        // Add abbreviated lines for each selected update
        let combinedText = '';
        updatesToDraft.forEach((update, idx) => {
            const line = `• [${update.type}] ${update.text}\n`;
            combinedText += line;
        });
        
        if (combinedText.length > availableForBody) {
            combinedText = combinedText.substring(0, availableForBody - 4) + '...\n';
        }
        
        elements.tweetContent.value = `${intro}${combinedText}${linkPlaceholder}${hashtagSpace}`;
        elements.tweetContent.readOnly = false;
        updateCharCounter();
    }
}

// Render thread tweets list
function renderThreadPreview(activeTags) {
    elements.threadTweetsList.innerHTML = '';
    const hashtagSpace = activeTags ? ' ' + activeTags : '';
    const threadCount = updatesToDraft.length + 1;
    
    updatesToDraft.forEach((update, idx) => {
        const tweetIndex = idx + 2;
        
        // Draft content for thread card
        const header = `(${tweetIndex}/${threadCount}) [${update.type} - ${update.date}]\n`;
        const linkPlaceholder = `\nRef: ${update.link}`;
        
        const headerLen = header.length;
        const linkLen = TCO_LINK_LENGTH + 6; // "\nRef: " + link
        const hashLen = hashtagSpace.length;
        
        const maxBodyLen = TWITTER_CHAR_LIMIT - headerLen - linkLen - hashLen;
        
        let bodyText = update.text;
        if (bodyText.length > maxBodyLen) {
            bodyText = bodyText.substring(0, maxBodyLen - 3) + '...';
        }
        
        const fullTweet = `${header}${bodyText}${linkPlaceholder}${hashtagSpace}`;
        
        // Add elements to modal DOM
        const tweetCard = document.createElement('div');
        tweetCard.className = 'thread-tweet-card';
        tweetCard.innerHTML = `
            <div class="thread-tweet-number">Tweet ${tweetIndex}</div>
            <p>${fullTweet.replace(/\n/g, '<br>')}</p>
            <div style="margin-top: 10px; display: flex; gap: 8px;">
                <button class="btn btn-secondary btn-sm btn-copy-thread-tweet" data-text="${fullTweet.replace(/"/g, '&quot;')}">Copy</button>
                <button class="btn btn-tweet btn-sm btn-post-thread-tweet" data-text="${fullTweet.replace(/"/g, '&quot;')}">Post on X</button>
            </div>
        `;
        
        // Add clip copy handler
        tweetCard.querySelector('.btn-copy-thread-tweet').addEventListener('click', (e) => {
            const txt = e.target.getAttribute('data-text');
            navigator.clipboard.writeText(txt).then(() => {
                showToast(`Tweet #${tweetIndex} copied!`, 'success');
            });
        });
        
        // Direct tweet click
        tweetCard.querySelector('.btn-post-thread-tweet').addEventListener('click', (e) => {
            const txt = e.target.getAttribute('data-text');
            const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(txt)}`;
            window.open(xUrl, '_blank', 'width=600,height=400');
            showToast('Twitter Web Intent opened!', 'info');
        });
        
        elements.threadTweetsList.appendChild(tweetCard);
    });
}

// Live character counter updates & progress ring drawing
function updateCharCounter() {
    const text = elements.tweetContent.value;
    
    // Count URLs as 23 characters instead of their actual length
    let tweetLength = text.length;
    
    // Simple regex to match URLs
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    
    urls.forEach(url => {
        tweetLength = tweetLength - url.length + TCO_LINK_LENGTH;
    });
    
    const remaining = TWITTER_CHAR_LIMIT - tweetLength;
    elements.charCount.textContent = remaining;
    
    // Style adjustments
    elements.charCount.classList.remove('warning', 'danger');
    elements.sendTweetBtn.disabled = false;
    
    if (remaining <= 0) {
        elements.charCount.classList.add('danger');
        if (remaining < 0) elements.sendTweetBtn.disabled = true;
    } else if (remaining < 20) {
        elements.charCount.classList.add('warning');
    }
    
    if (text.trim() === '') {
        elements.sendTweetBtn.disabled = true;
    }
    
    // Circular Progress Ring animation
    const percentage = Math.min(100, Math.max(0, (tweetLength / TWITTER_CHAR_LIMIT) * 100));
    const offset = circleCircumference - (percentage / 100) * circleCircumference;
    
    if (elements.charProgressCircle) {
        elements.charProgressCircle.style.strokeDashoffset = offset;
        
        // Change ring color depending on limits
        if (remaining <= 0) {
            elements.charProgressCircle.style.stroke = 'var(--color-issue)';
        } else if (remaining < 20) {
            elements.charProgressCircle.style.stroke = 'var(--color-deprecation)';
        } else {
            elements.charProgressCircle.style.stroke = 'var(--tweet-blue)';
        }
    }
}

// Submit / Dispatch tweet via X web intent
function submitTweet() {
    const text = elements.tweetContent.value;
    if (!text.trim() || elements.sendTweetBtn.disabled) return;
    
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(intentUrl, '_blank', 'width=600,height=400');
    showToast('X Web Intent opened for draft!', 'success');
    
    // If it's a thread, we also copy the thread tweets to clipboard or help the user post the first one.
    if (currentDraftType === 'thread') {
        showToast('Thread started! Post this first, then copy & post subsequent tweets shown in preview.', 'info');
    } else {
        closeTweetComposer();
    }
}

/* ----------------------------------------------------
   6. UTILITIES: TOAST NOTIFICATIONS
   ---------------------------------------------------- */

// Display custom styled toast notifications
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconSvg = '';
    if (type === 'success') {
        iconSvg = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    } else if (type === 'error') {
        iconSvg = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
    } else {
        iconSvg = `<svg class="toast-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
    }
    
    toast.innerHTML = `
        ${iconSvg}
        <div class="toast-content">${message}</div>
    `;
    
    container.appendChild(toast);
    
    // Fade in
    setTimeout(() => {
        toast.classList.add('show');
    }, 10);
    
    // Remove toast
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.remove();
        }, 300);
    }, 4000);
}

/* ----------------------------------------------------
   7. EVENT LISTENERS & INITS
   ---------------------------------------------------- */

function initEvents() {
    // Refresh feed
    elements.refreshBtn.addEventListener('click', () => {
        fetchUpdates(true); // Bypass cache on manual click
    });
    
    // Select Mode
    elements.selectModeBtn.addEventListener('click', () => {
        toggleSelectMode();
    });
    
    // Search input handlers
    elements.searchInput.addEventListener('input', () => {
        applyFilters();
    });
    
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        applyFilters();
    });
    
    // Filter chip clicks
    elements.filterChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip) return;
        
        elements.filterChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        applyFilters();
    });
    
    // Reset filters labels
    elements.resetFiltersBtn.addEventListener('click', resetFilters);
    elements.resetSearchBtn.addEventListener('click', resetFilters);
    
    // Bulk actions
    elements.bulkClearBtn.addEventListener('click', clearSelection);
    elements.bulkTweetBtn.addEventListener('click', () => {
        // Collect actual selected update items
        const selectedList = updatesList.filter(u => selectedUpdates.has(u.id));
        if (selectedList.length > 0) {
            openTweetComposer(selectedList);
        } else {
            showToast('No updates selected.', 'error');
        }
    });
    
    // Modal events
    elements.closeModalBtn.addEventListener('click', closeTweetComposer);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeTweetComposer();
        }
    });
    
    // Live char count key listeners
    elements.tweetContent.addEventListener('input', updateCharCounter);
    
    // Modal Copy and Tweet buttons
    elements.copyTweetBtn.addEventListener('click', () => {
        const text = elements.tweetContent.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Draft copied to clipboard!', 'success');
        }).catch(() => {
            showToast('Failed to copy text', 'error');
        });
    });
    
    elements.sendTweetBtn.addEventListener('click', submitTweet);
    
    // Hashtags chip click triggers
    elements.hashtagChips.addEventListener('click', (e) => {
        const chip = e.target.closest('.hashtag-chip');
        if (!chip) return;
        
        chip.classList.toggle('active');
        generateDraftText();
    });
    
    // Thread mode checkbox toggle
    elements.threadCheckbox.addEventListener('change', () => {
        if (elements.threadCheckbox.checked) {
            currentDraftType = 'thread';
            elements.threadPreview.style.display = 'block';
            elements.tweetSubmitText.textContent = 'Post Thread';
        } else {
            currentDraftType = 'combined';
            elements.threadPreview.style.display = 'none';
            elements.tweetSubmitText.textContent = 'Tweet Combined';
        }
        generateDraftText();
    });
}

// Start application
document.addEventListener('DOMContentLoaded', () => {
    initEvents();
    fetchUpdates(false); // Normal load (utilizes server cache)
});
