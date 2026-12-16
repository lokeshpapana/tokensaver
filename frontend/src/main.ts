// TokenSaver demo application
import JSZip from 'jszip';

const API_BASE = import.meta.env.PUBLIC_API_BASE || '/api';
const EXAMPLES: Record<string, string> = {
    python: `def summarize(items):
    total = sum(items)
    average = total / len(items) if items else 0
    return {
        "count": len(items),
        "total": total,
        "average": round(average, 2),
    }

samples = [12, 18, 24, 31]
print(summarize(samples))`,
    json: `{
  "project": "TokenSaver",
  "purpose": "Render text as PNG pages",
  "inputs": ["plain text", "code", "documentation"],
  "output": {
    "format": "PNG",
    "supports_multiple_pages": true
  }
}`,
    notes: `Demo checklist

1. Paste text or load a sample.
2. Compare approximate text and image token counts.
3. Convert the input into PNG page(s).
4. Preview the actual output.
5. Download a PNG or a ZIP of every page.

Image-token billing depends on the model and provider.`,
};
const TEXT_FILE_EXTENSIONS = new Set(
    'txt py js ts jsx tsx json jsonl md html htm css xml yaml yml toml ini cfg csv tsv log sql sh bash rb go rs java c cpp h hpp cs php swift kt r scala dart vue svelte'.split(' ')
);

interface RenderedPage {
    page: number;
    total_pages: number;
    width: number;
    height: number;
    tokens: number;
    data: string;
}

let renderedPages: RenderedPage[] = [];
let estimateRequestId = 0;
let conversionRequestId = 0;

// ============================================================
// Utility Functions
// ============================================================
function $(id: string): HTMLElement { return document.getElementById(id)!; }
function $$(selector: string): NodeListOf<HTMLElement> { return document.querySelectorAll(selector); }

function formatTokenCount(tokens: number): string {
    if (tokens >= 1_000_000) return (tokens / 1_000_000).toFixed(1) + 'M';
    if (tokens >= 1_000) return (tokens / 1_000).toFixed(1) + 'K';
    return tokens.toString();
}

function formatSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function countWords(text: string): number {
    return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function showLoading(show: boolean, text?: string) {
    const overlay = $('loadingOverlay');
    if (overlay) {
        overlay.classList.toggle('open', show);
        overlay.setAttribute('aria-hidden', String(!show));
    }
    if (text) {
        const loadingText = document.getElementById('loadingText');
        if (loadingText) loadingText.textContent = text;
    }
}

function showToast(message: string, type: 'success' | 'error' = 'success') {
    const container = $('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = document.createElement('div');
    icon.className = 'toast-icon';
    icon.innerHTML = `
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20">
                ${type === 'success'
                    ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>'
                    : '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>'}
            </svg>
    `;
    const messageElement = document.createElement('span');
    messageElement.className = 'toast-message';
    messageElement.textContent = message;
    const close = document.createElement('button');
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss');
    close.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="18" x2="18" y2="6"/></svg>';
    toast.append(icon, messageElement, close);
    container.appendChild(toast);
    close.addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), 5000);
}

// ============================================================
// API Client
// ============================================================
async function apiRequest(endpoint: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...options.headers as Record<string, string>,
    };

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
            const err = await response.json();
            detail = err.detail || detail;
        } catch {}
        throw new Error(detail);
    }
    return response.json();
}

// ============================================================
// Theme Toggle
// ============================================================
function initTheme() {
    const toggle = $('themeToggle');
    const sunIcon = toggle?.querySelector('.sun-icon') as HTMLElement;
    const moonIcon = toggle?.querySelector('.moon-icon') as HTMLElement;

    // Check saved preference or system preference
    const saved = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = saved ? saved === 'dark' : prefersDark;

    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    sunIcon.style.display = isDark ? 'block' : 'none';
    moonIcon.style.display = isDark ? 'none' : 'block';

    toggle?.addEventListener('click', () => {
        const isNowDark = document.documentElement.getAttribute('data-theme') !== 'dark';
        document.documentElement.setAttribute('data-theme', isNowDark ? 'dark' : 'light');
        localStorage.setItem('theme', isNowDark ? 'dark' : 'light');
        sunIcon.style.display = isNowDark ? 'block' : 'none';
        moonIcon.style.display = isNowDark ? 'none' : 'block';
    });
}

// ============================================================
// Mobile Menu
// ============================================================
function initMobileMenu() {
    const toggle = $('menuToggle');
    const drawer = $('mobileDrawer');
    const overlay = $('drawerOverlay');
    const close = $('drawerClose');

    function open() {
        drawer?.classList.add('open');
        overlay?.classList.add('open');
        toggle?.setAttribute('aria-expanded', 'true');
        overlay?.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }
    function closeMenu() {
        drawer?.classList.remove('open');
        overlay?.classList.remove('open');
        toggle?.setAttribute('aria-expanded', 'false');
        overlay?.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    toggle?.addEventListener('click', open);
    close?.addEventListener('click', closeMenu);
    overlay?.addEventListener('click', closeMenu);

    // Close on link click
    $$('.mobile-nav a').forEach(a => a.addEventListener('click', closeMenu));
}

// ============================================================
// Input Text Handling
// ============================================================
function initTextInput() {
    const input = $('inputText') as HTMLTextAreaElement;
    const countEl = $('inputCount');
    const outputInfo = $('outputInfo');
    const convertButton = $('convertBtn') as HTMLButtonElement;
    let estimateTimeout: number | undefined;

    function updateCount() {
        const text = input.value;
        const words = countWords(text);
        const chars = text.length;
        if (countEl) countEl.textContent = `${words} words, ${chars} chars`;
        convertButton.disabled = !text.trim();
        if (outputInfo && !text.trim() && renderedPages.length === 0) outputInfo.textContent = 'Your preview will appear here';
    }

    input?.addEventListener('input', () => {
        updateCount();
        clearGeneratedOutput();
        if (estimateTimeout) clearTimeout(estimateTimeout);
        estimateTimeout = window.setTimeout(estimateTokens, 500);
    });

    updateCount();
}

function clearGeneratedOutput() {
    conversionRequestId += 1;
    renderedPages = [];
    const preview = $('outputPreview');
    const placeholder = document.createElement('div');
    placeholder.className = 'preview-empty';
    placeholder.innerHTML = '<strong>Your PNG preview will appear here</strong><span>Run the sample or enter text and convert.</span>';
    preview.replaceChildren(placeholder);
    $('downloadPng').toggleAttribute('disabled', true);
    $('downloadZip').toggleAttribute('disabled', true);
    const outputInfo = $('outputInfo');
    if (outputInfo) outputInfo.textContent = 'Preview updates after conversion';
}

// ============================================================
// File Upload
// ============================================================
function initFileUpload() {
    const fileInput = $('fileInput') as HTMLInputElement;
    const inputText = $('inputText') as HTMLTextAreaElement;

    fileInput?.addEventListener('change', async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            showToast('File too large. Max 10MB.', 'error');
            fileInput.value = '';
            return;
        }

        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        if (!TEXT_FILE_EXTENSIONS.has(extension)) {
            showToast('Choose a plain-text or code file.', 'error');
            fileInput.value = '';
            return;
        }

        try {
            inputText.value = await file.text();
            inputText.dispatchEvent(new Event('input'));
            showToast(`Loaded ${file.name}`);
        } catch {
            showToast('Could not read this file as text.', 'error');
        } finally {
            fileInput.value = '';
        }
    });
}

// ============================================================
// Estimate Tokens
// ============================================================
async function estimateTokens() {
    const inputText = (document.getElementById('inputText') as HTMLTextAreaElement)?.value || '';
    if (!inputText.trim()) {
        resetStats();
        return;
    }

    const requestId = ++estimateRequestId;
    const status = $('estimateStatus');
    status.textContent = 'Estimating with approximate token heuristics…';

    try {
        const data = await apiRequest('/estimate?mode=dense', {
            method: 'POST',
            body: JSON.stringify({ text: inputText, mode: 'dense' }),
        });
        if (requestId !== estimateRequestId) return;

        $('statTextTokens').textContent = formatTokenCount(data.text_tokens);
        $('statImageTokens').textContent = formatTokenCount(data.estimated_image_tokens);
        setTokenChange(data.estimated_savings_percent);
        $('statRatio').textContent = `${(data.text_tokens / Math.max(data.estimated_image_tokens, 1)).toFixed(1)}x`;
        status.textContent = data.would_be_worse
            ? 'This heuristic estimates the image may use more tokens than the text. Actual billing varies by model/provider.'
            : 'Estimate ready. Actual image-token billing varies by model/provider.';

    } catch (e) {
        if (requestId !== estimateRequestId) return;
        console.warn('Estimate failed:', e);
        status.textContent = 'Estimate unavailable right now. You can still try converting your text.';
    }
}

function formatTokenChange(percent: number): string {
    if (percent > 0) return `${percent}% fewer`;
    if (percent < 0) return `${Math.abs(percent)}% more`;
    return 'About the same';
}

function setTokenChange(percent: number) {
    const change = $('statChange');
    change.textContent = formatTokenChange(percent);
    change.classList.toggle('savings', percent > 0);
    change.classList.toggle('loss', percent < 0);
}

function resetStats() {
    estimateRequestId += 1;
    $('statTextTokens').textContent = '—';
    $('statImageTokens').textContent = '—';
    const change = $('statChange');
    change.textContent = '—';
    change.classList.remove('savings', 'loss');
    $('statRatio').textContent = '—';
    $('estimateStatus').textContent = 'Add text to see a rough estimate. Actual image-token billing varies by model/provider.';
}

// ============================================================
// Convert to PNG
// ============================================================
async function convertToPng() {
    const inputText = (document.getElementById('inputText') as HTMLTextAreaElement)?.value || '';
    if (!inputText.trim()) {
        showToast('Please enter some text first', 'error');
        return;
    }

    const convertBtn = $('convertBtn') as HTMLButtonElement;
    const originalHtml = convertBtn?.innerHTML;
    const requestId = ++conversionRequestId;
    estimateRequestId += 1;
    $('estimateStatus').textContent = 'Converting your text into PNG page(s)…';

    try {
        showLoading(true, 'Converting to dense PNG...');
        convertBtn && (convertBtn.disabled = true);
        convertBtn && (convertBtn.innerHTML = `
            <svg class="spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0 1 10 10" stroke-opacity="1" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite"/></svg>
            Converting...
        `);

        const data = await apiRequest('/convert-text?mode=dense&line_numbers=false&optimize=true&filename=text.txt', {
            method: 'POST',
            body: JSON.stringify({ text: inputText }),
        });
        if (requestId !== conversionRequestId) return;
        if (!Array.isArray(data.pages) || data.pages.length === 0) {
            throw new Error('The converter returned no image pages.');
        }

        renderedPages = data.pages;
        renderPages(renderedPages);
        $('downloadPng').toggleAttribute('disabled', renderedPages.length === 0);
        $('downloadZip').toggleAttribute('disabled', renderedPages.length === 0);

        if (data.stats) {
            $('statTextTokens').textContent = data.stats.text_tokens_display;
            $('statImageTokens').textContent = data.stats.image_tokens_display;
            setTokenChange(data.stats.savings_percent);
            $('statRatio').textContent = `${data.stats.compression_ratio}x`;
        }

        $('outputInfo').textContent = `${renderedPages.length} PNG page${renderedPages.length === 1 ? '' : 's'} ready`;
        $('estimateStatus').textContent = 'Conversion complete. These token counts are estimates; actual image billing varies by model/provider.';
        showToast('Conversion complete!', 'success');

    } catch (err) {
        if (requestId !== conversionRequestId) return;
        const message = err instanceof Error ? err.message : 'Conversion failed.';
        $('estimateStatus').textContent = `Conversion failed: ${message}`;
        showToast(message, 'error');
    } finally {
        if (requestId === conversionRequestId) {
            showLoading(false);
            convertBtn && (convertBtn.disabled = !(document.getElementById('inputText') as HTMLTextAreaElement).value.trim());
            convertBtn && (convertBtn.innerHTML = originalHtml);
        }
    }
}

// ============================================================
// Download Helpers
// ============================================================
function renderPages(pages: RenderedPage[]) {
    const preview = $('outputPreview');
    const fragment = document.createDocumentFragment();

    pages.forEach((page) => {
        const figure = document.createElement('figure');
        figure.className = 'preview-page';
        const image = document.createElement('img');
        image.src = page.data;
        image.alt = `Generated PNG page ${page.page} of ${page.total_pages}`;
        image.loading = 'lazy';
        const caption = document.createElement('figcaption');
        caption.textContent = `Page ${page.page}/${page.total_pages} · ${page.width} × ${page.height}px · about ${formatTokenCount(page.tokens)} image tokens`;
        figure.append(image, caption);
        fragment.append(figure);
    });

    preview.replaceChildren(fragment);
}

function loadExample(name = 'python') {
    const example = EXAMPLES[name];
    if (!example) {
        showToast('That example is unavailable.', 'error');
        return;
    }

    const input = $('inputText') as HTMLTextAreaElement;
    input.value = example;
    input.dispatchEvent(new Event('input'));
    input.focus();
}

function dataUrlToPng(dataUrl: string): Blob {
    const encoded = dataUrl.split(',')[1];
    if (!encoded) throw new Error('The generated image data is invalid.');
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: 'image/png' });
}

function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function initDownloads() {
    $('loadSample')?.addEventListener('click', () => loadExample());
    $('runSample')?.addEventListener('click', async () => {
        loadExample();
        await convertToPng();
    });
    document.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((button) => {
        button.addEventListener('click', () => loadExample(button.dataset.sample));
    });

    $('downloadPng')?.addEventListener('click', () => {
        if (!renderedPages[0]) { showToast('Convert text before downloading an image.', 'error'); return; }
        saveBlob(dataUrlToPng(renderedPages[0].data), `tokensaver_page_${renderedPages[0].page}.png`);
    });

    $('downloadZip')?.addEventListener('click', async () => {
        if (renderedPages.length === 0) { showToast('Convert text before downloading pages.', 'error'); return; }
        try {
            const zip = new JSZip();
            renderedPages.forEach((page) => {
                zip.file(`tokensaver_page_${page.page}.png`, page.data.split(',')[1], { base64: true });
            });
            const blob = await zip.generateAsync({ type: 'blob' });
            saveBlob(blob, `tokensaver_pages_${Date.now()}.zip`);
            showToast(`Downloaded ${renderedPages.length} PNG page${renderedPages.length === 1 ? '' : 's'} as ZIP.`);
        } catch (error) {
            showToast(error instanceof Error ? error.message : 'Failed to create ZIP.', 'error');
        }
    });

    $('clearInput')?.addEventListener('click', () => {
        const input = $('inputText') as HTMLTextAreaElement;
        input.value = '';
        input.dispatchEvent(new Event('input'));
        clearGeneratedOutput();
        resetStats();
    });
}

// ============================================================
// Initialize
// ============================================================
function init() {
    initTheme();
    initMobileMenu();
    initTextInput();
    initFileUpload();
    initDownloads();

    // Event listeners
    $('convertBtn')?.addEventListener('click', convertToPng);
    $('estimateBtn')?.addEventListener('click', estimateTokens);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            convertToPng();
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'e') {
            e.preventDefault();
            estimateTokens();
        }
    });

    console.log('TokenSaver demo ready');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}