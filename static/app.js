// State management
let state = {
    releaseNotes: [],
    filteredNotes: [],
    selectedUpdate: null,
    searchQuery: '',
    activeTypeFilter: 'All',
    includeLink: true,
    includeHashtags: true,
    customTweetText: ''
};

// SVG Icons
const icons = {
    check: '<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>',
    twitter: '<svg viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'
};

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    feedContainer: document.getElementById('feed-container'),
    searchInput: document.getElementById('search-input'),
    filterPills: document.getElementById('filter-pills'),
    lastFetchedText: document.getElementById('last-fetched-time'),
    tweetTextarea: document.getElementById('tweet-text'),
    btnTweet: document.getElementById('btn-tweet'),
    chkIncludeLink: document.getElementById('chk-link'),
    chkIncludeHashtags: document.getElementById('chk-hashtags'),
    charCount: document.getElementById('char-count'),
    charProgressCircle: document.getElementById('char-progress-circle'),
    charSvg: document.querySelector('.char-circle'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchReleaseNotes();
});

// Event Listeners
function setupEventListeners() {
    elements.refreshBtn.addEventListener('click', fetchReleaseNotes);
    
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value.toLowerCase();
        filterAndRender();
    });
    
    // Type Filter Pills
    elements.filterPills.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-pill')) {
            document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
            e.target.classList.add('active');
            state.activeTypeFilter = e.target.dataset.type;
            filterAndRender();
        }
    });

    // Tweet Composer Inputs
    elements.tweetTextarea.addEventListener('input', (e) => {
        state.customTweetText = e.target.value;
        updateTweetComposer(false); // Update stats but don't overwrite user's typing
    });

    elements.chkIncludeLink.addEventListener('change', (e) => {
        state.includeLink = e.target.checked;
        updateTweetComposer(true); // Re-generate text
    });

    elements.chkIncludeHashtags.addEventListener('change', (e) => {
        state.includeHashtags = e.target.checked;
        updateTweetComposer(true); // Re-generate text
    });

    elements.btnTweet.addEventListener('click', triggerTweet);
}

// Fetch Release Notes from API
async function fetchReleaseNotes() {
    elements.refreshBtn.classList.add('loading');
    elements.refreshBtn.disabled = true;
    showToast('info', 'Fetching BigQuery release notes...');
    
    try {
        const response = await fetch('/api/release-notes');
        const result = await response.json();
        
        if (result.status === 'success') {
            state.releaseNotes = result.data;
            state.filteredNotes = result.data;
            
            // Set last updated time
            const now = new Date();
            elements.lastFetchedText.textContent = `Last synced: ${now.toLocaleTimeString()}`;
            
            filterAndRender();
            showToast('success', 'Release notes updated successfully!');
            
            // Automatically select first update if none is selected
            if (state.releaseNotes.length > 0 && state.releaseNotes[0].updates.length > 0) {
                const firstUpdate = state.releaseNotes[0].updates[0];
                const firstEntry = state.releaseNotes[0];
                selectUpdate(firstUpdate, firstEntry);
            }
        } else {
            showToast('error', `Error fetching feed: ${result.message}`);
            renderEmptyState('Failed to fetch release notes from Google Cloud. Please try again.');
        }
    } catch (err) {
        showToast('error', `Network error: ${err.message}`);
        renderEmptyState('Could not connect to backend server. Is the Flask app running?');
    } finally {
        elements.refreshBtn.classList.remove('loading');
        elements.refreshBtn.disabled = false;
    }
}

// Filter and Render UI
function filterAndRender() {
    let matchesCount = 0;
    const term = state.searchQuery;
    const typeFilter = state.activeTypeFilter;
    
    elements.feedContainer.innerHTML = '';
    
    state.releaseNotes.forEach(entry => {
        // Filter updates within this entry
        const matchingUpdates = entry.updates.filter(update => {
            const matchesType = (typeFilter === 'All' || update.type.toLowerCase() === typeFilter.toLowerCase());
            
            // Plain text check for search query
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = update.body;
            const plainText = tempDiv.textContent || tempDiv.innerText || '';
            const matchesSearch = !term || 
                                 plainText.toLowerCase().includes(term) || 
                                 update.type.toLowerCase().includes(term) ||
                                 entry.date.toLowerCase().includes(term);
            
            return matchesType && matchesSearch;
        });
        
        if (matchingUpdates.length > 0) {
            matchesCount += matchingUpdates.length;
            
            // Create feed group for this date
            const groupDiv = document.createElement('div');
            groupDiv.className = 'feed-group';
            
            // Group Header
            const headerDiv = document.createElement('div');
            headerDiv.className = 'feed-group-header';
            
            const titleSpan = document.createElement('span');
            titleSpan.className = 'feed-group-title';
            titleSpan.textContent = entry.date;
            
            const linkAnchor = document.createElement('a');
            linkAnchor.className = 'feed-group-link';
            linkAnchor.href = entry.link;
            linkAnchor.target = '_blank';
            linkAnchor.innerHTML = 'Docs <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/></svg>';
            
            headerDiv.appendChild(titleSpan);
            headerDiv.appendChild(linkAnchor);
            groupDiv.appendChild(headerDiv);
            
            // Group Cards
            matchingUpdates.forEach(update => {
                const card = createUpdateCard(update, entry);
                groupDiv.appendChild(card);
            });
            
            elements.feedContainer.appendChild(groupDiv);
        }
    });
    
    if (matchesCount === 0) {
        renderEmptyState('No release notes match your search query or filters.');
    }
}

// Create Card DOM Element
function createUpdateCard(update, entry) {
    const card = document.createElement('div');
    card.className = `update-card ${state.selectedUpdate && state.selectedUpdate.id === update.id ? 'selected' : ''}`;
    card.dataset.id = update.id;
    card.dataset.type = update.type;
    
    // Custom checkbox indicator
    const selector = document.createElement('div');
    selector.className = 'update-selector';
    selector.innerHTML = icons.check;
    
    // Card Details
    const details = document.createElement('div');
    details.className = 'card-details';
    
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    
    const badge = document.createElement('span');
    const lowerType = update.type.toLowerCase();
    badge.className = `badge badge-${lowerType === 'feature' || lowerType === 'issue' || lowerType === 'deprecated' || lowerType === 'changed' ? lowerType : 'generic'}`;
    badge.textContent = update.type;
    
    const date = document.createElement('span');
    date.className = 'update-date';
    date.textContent = entry.date;
    
    meta.appendChild(badge);
    meta.appendChild(date);
    
    const body = document.createElement('div');
    body.className = 'update-body';
    body.innerHTML = update.body;
    
    details.appendChild(meta);
    details.appendChild(body);
    
    // Direct Twitter Share button
    const quickTweet = document.createElement('button');
    quickTweet.className = 'quick-tweet-btn';
    quickTweet.title = 'Select and compose Tweet';
    quickTweet.innerHTML = icons.twitter;
    quickTweet.addEventListener('click', (e) => {
        e.stopPropagation();
        selectUpdate(update, entry);
        // Focus the composer
        elements.tweetTextarea.focus();
    });
    
    card.appendChild(selector);
    card.appendChild(details);
    card.appendChild(quickTweet);
    
    // Click selection
    card.addEventListener('click', () => selectUpdate(update, entry));
    
    return card;
}

// Select Release Note Update
function selectUpdate(update, entry) {
    state.selectedUpdate = update;
    state.selectedEntry = entry;
    
    // Update active visual card styles
    document.querySelectorAll('.update-card').forEach(card => {
        if (card.dataset.id === update.id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    updateTweetComposer(true);
}

// Format and update Tweet text
function updateTweetComposer(generateNewText = true) {
    if (!state.selectedUpdate) {
        elements.tweetTextarea.value = '';
        elements.tweetTextarea.disabled = true;
        elements.btnTweet.disabled = true;
        elements.chkIncludeLink.disabled = true;
        elements.chkIncludeHashtags.disabled = true;
        updateCharCounter(0);
        return;
    }
    
    elements.tweetTextarea.disabled = false;
    elements.chkIncludeLink.disabled = false;
    elements.chkIncludeHashtags.disabled = false;
    
    if (generateNewText) {
        // Build fresh text based on selections
        const typePrefix = `[BigQuery ${state.selectedUpdate.type}] `;
        
        // Strip HTML and simplify text
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = state.selectedUpdate.body;
        let plainBody = tempDiv.textContent || tempDiv.innerText || '';
        plainBody = plainBody.replace(/\s+/g, ' ').trim();
        
        let linkPart = '';
        if (state.includeLink && state.selectedEntry.link) {
            linkPart = `\n\nDocs: ${state.selectedEntry.link}`;
        }
        
        let hashtagPart = '';
        if (state.includeHashtags) {
            hashtagPart = '\n#BigQuery #GCP';
        }
        
        // Twitter limit is 280.
        // Let's figure out how much space we have for the body text
        const overheadLength = typePrefix.length + linkPart.length + hashtagPart.length;
        const availableBodySpace = 280 - overheadLength;
        
        if (plainBody.length > availableBodySpace) {
            plainBody = plainBody.substring(0, availableBodySpace - 3) + '...';
        }
        
        state.customTweetText = `${typePrefix}${plainBody}${linkPart}${hashtagPart}`;
        elements.tweetTextarea.value = state.customTweetText;
    }
    
    updateCharCounter(state.customTweetText.length);
}

// Update the circular progress bar and character count number
function updateCharCounter(length) {
    const limit = 280;
    const remaining = limit - length;
    
    elements.charCount.textContent = remaining;
    
    // Circular SVG progress bar math
    const radius = 9;
    const circumference = 2 * Math.PI * radius;
    
    // Set circle dimensions
    elements.charProgressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    
    if (length === 0) {
        elements.charProgressCircle.style.strokeDashoffset = circumference;
        elements.btnTweet.disabled = true;
        return;
    }
    
    elements.btnTweet.disabled = (length > limit);
    
    // Progress calculation
    const progress = Math.min(length / limit, 1);
    const offset = circumference - (progress * circumference);
    elements.charProgressCircle.style.strokeDashoffset = offset;
    
    // Warning and danger class states
    elements.charSvg.classList.remove('warning', 'danger');
    if (remaining <= 0) {
        elements.charSvg.classList.add('danger');
    } else if (remaining <= 20) {
        elements.charSvg.classList.add('warning');
    }
}

// Trigger Twitter intent link
function triggerTweet() {
    if (!state.selectedUpdate || state.customTweetText.length > 280 || state.customTweetText.length === 0) {
        return;
    }
    
    const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(state.customTweetText)}`;
    window.open(tweetUrl, '_blank', 'noopener,noreferrer,width=600,height=400');
    showToast('success', 'Opening Twitter Web Intent...');
}

// UI Helper: Render Empty State
function renderEmptyState(message) {
    elements.feedContainer.innerHTML = `
        <div class="empty-state">
            <svg viewBox="0 0 24 24">
                <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-1 9h-4v-2h4v2zm0-4h-4V7h4v2zM5 7h6v6H5V7zm10 11H5v-2h10v2zm4-4H5v-2h14v2z"/>
            </svg>
            <h3>No Updates Available</h3>
            <p>${message}</p>
        </div>
    `;
}

// UI Helper: Toast Notifications
let toastTimeout;
function showToast(type, message) {
    clearTimeout(toastTimeout);
    
    elements.toast.className = `toast show ${type}`;
    elements.toastMessage.textContent = message;
    
    // Icon selection
    const iconSpan = elements.toast.querySelector('.toast-icon');
    if (type === 'success') {
        iconSpan.innerHTML = '<svg fill="#10b981" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>';
    } else if (type === 'error') {
        iconSpan.innerHTML = '<svg fill="#ef4444" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>';
    } else {
        // Info / general loading
        iconSpan.innerHTML = '<svg fill="#3b82f6" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>';
    }
    
    toastTimeout = setTimeout(() => {
        elements.toast.classList.remove('show');
    }, 4000);
}
