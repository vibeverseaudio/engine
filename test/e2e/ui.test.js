import { test, expect } from '@playwright/test';

test.describe('AI Music Engine Web UI', () => {
  test('page loads with header and title', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('AI Music Samples');
    await expect(page.locator('.logo')).toContainText('AI MUSIC');
    await expect(page.locator('.status-dot').first()).toBeVisible();
  });

  test('compose tab is active by default', async ({ page }) => {
    await page.goto('/');
    const composeTab = page.locator('.tab-btn[data-tab="compose"]');
    await expect(composeTab).toHaveClass(/active/);
    await expect(page.locator('#tab-compose')).toHaveClass(/active/);
  });

  test('tab switching works', async ({ page }) => {
    await page.goto('/');

    // Switch to Samples tab
    await page.click('.tab-btn[data-tab="samples"]');
    await expect(page.locator('.tab-btn[data-tab="samples"]')).toHaveClass(/active/);
    await expect(page.locator('#tab-samples')).toHaveClass(/active/);
    await expect(page.locator('#tab-compose')).not.toHaveClass(/active/);

    // Switch to Stems tab
    await page.click('.tab-btn[data-tab="stems"]');
    await expect(page.locator('.tab-btn[data-tab="stems"]')).toHaveClass(/active/);
    await expect(page.locator('#tab-stems')).toHaveClass(/active/);

    // Switch back to Compose tab
    await page.click('.tab-btn[data-tab="compose"]');
    await expect(page.locator('.tab-btn[data-tab="compose"]')).toHaveClass(/active/);
    await expect(page.locator('#tab-compose')).toHaveClass(/active/);
  });

  test('sample browser loads samples', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');

    // Wait for samples to load
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');
    const countText = await page.locator('#sampleCount').textContent();
    const count = parseInt(countText);
    expect(count).toBeGreaterThan(0);
  });

  test('sample filter dropdowns are populated', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');

    // Wait for samples to load
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');

    // Type filter should have options beyond "All Types"
    const typeOptions = await page.locator('#filterType option').count();
    expect(typeOptions).toBeGreaterThan(1);

    // Key filter should have options beyond "All Keys"
    const keyOptions = await page.locator('#filterKey option').count();
    expect(keyOptions).toBeGreaterThan(1);
  });

  test('sample filtering by type works', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');

    const initialCount = parseInt(await page.locator('#sampleCount').textContent());

    // Filter by bass type
    await page.selectOption('#filterType', 'bass');

    const filteredCount = parseInt(await page.locator('#sampleCount').textContent());
    expect(filteredCount).toBeLessThan(initialCount);
    expect(filteredCount).toBeGreaterThan(0);
  });

  test('sample search works', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');

    // Search for kick samples
    await page.fill('#sampleSearch', 'kick');

    const countText = await page.locator('#sampleCount').textContent();
    const count = parseInt(countText);
    expect(count).toBeGreaterThan(0);

    // All visible sample names should contain "kick"
    const firstSampleName = await page.locator('.sample-name-cell').first().textContent();
    expect(firstSampleName.toLowerCase()).toContain('kick');
  });

  test('sample preview button exists and is clickable', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');

    // Preview button should exist
    const previewBtn = page.locator('.play-btn-sm').first();
    await expect(previewBtn).toBeVisible();
  });

  test('sample use button assigns to slot', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="samples"]');
    await expect(page.locator('#sampleCount')).not.toContainText('Loading');

    // Filter to bass samples
    await page.selectOption('#filterType', 'bass');
    await page.waitForTimeout(200);

    // Click "Use" on first sample
    const useBtn = page.locator('.use-btn').first();
    await expect(useBtn).toBeVisible();
    await useBtn.click();

    // Status bar should confirm the selection
    await expect(page.locator('#statusText')).toContainText('Selected');
  });

  test('compose form has all controls', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('#genre')).toBeVisible();
    await expect(page.locator('#key')).toBeVisible();
    await expect(page.locator('#bpm')).toBeVisible();
    await expect(page.locator('#structure')).toBeVisible();
    await expect(page.locator('#useMarkov')).toBeAttached();
    await expect(page.locator('#humanize')).toBeAttached();
    await expect(page.locator('#composeBtn')).toBeVisible();
  });

  test('compose generates a track', async ({ page }) => {
    test.setTimeout(120_000);

    await page.goto('/');

    // Fill in form
    await page.selectOption('#genre', 'lofi');
    await page.selectOption('#key', 'C');
    await page.fill('#bpm', '90');
    await page.selectOption('#structure', 'minimal');

    // Click generate
    await page.click('#composeBtn');

    // Button should show loading state
    await expect(page.locator('#composeBtn')).toHaveClass(/loading/);

    // Wait for composition to appear (this takes a while)
    await expect(page.locator('.composition-card').first()).toBeVisible({ timeout: 120_000 });

    // The newest card should show the composition details (newest = first)
    const card = page.locator('.composition-card').first();
    await expect(card.locator('.badge-genre')).toContainText('lofi');
    await expect(card.locator('.badge-key')).toContainText('C');
  });

  test('stems tab has import controls', async ({ page }) => {
    await page.goto('/');
    await page.click('.tab-btn[data-tab="stems"]');

    await expect(page.locator('#stemDir')).toBeVisible();
    await expect(page.locator('#stemSensitivity')).toBeVisible();
    await expect(page.locator('#stemImportBtn')).toBeVisible();
  });

  // ─── Kit UI ─────────────────────────────────────────────────

  test('kit selector is present', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#kitSelect')).toBeVisible();
  });

  test('drift slider is present and updates value', async ({ page }) => {
    await page.goto('/');
    const slider = page.locator('#driftSlider');
    await expect(slider).toBeVisible();

    // Change value
    await slider.fill('50');
    await slider.dispatchEvent('input');
    await expect(page.locator('#driftValue')).toContainText('50%');
  });

  test('auto-generate kit button is clickable', async ({ page }) => {
    await page.goto('/');
    const btn = page.locator('button', { hasText: 'Auto-Generate Kit' });
    await expect(btn).toBeVisible();
  });

  test('save-as-kit button is present', async ({ page }) => {
    await page.goto('/');
    const btn = page.locator('button', { hasText: 'Save as Kit' });
    await expect(btn).toBeVisible();
  });

  // ─── Effects grid ─────────────────────────────────────────────

  test('effects grid is visible with headers', async ({ page }) => {
    await page.goto('/');
    const grid = page.locator('#trackEffectsGrid');
    await expect(grid).toBeVisible();

    // Check column headers
    const headers = grid.locator('thead th');
    const count = await headers.count();
    expect(count).toBeGreaterThanOrEqual(8); // Track + R + D + E + C + S + Ch + B + SC

    // Verify specific headers by title attribute
    await expect(grid.locator('th[title="Reverb"]')).toBeVisible();
    await expect(grid.locator('th[title="Delay"]')).toBeVisible();
    await expect(grid.locator('th[title="Compressor"]')).toBeVisible();
    await expect(grid.locator('th[title="Saturation"]')).toBeVisible();
  });

  test('effects grid has track rows', async ({ page }) => {
    await page.goto('/');
    const rows = page.locator('#effectsTableBody tr');
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
  });

  test('effects grid toggle buttons are clickable', async ({ page }) => {
    await page.goto('/');
    const btn = page.locator('#effectsTableBody .fx-toggle').first();
    await expect(btn).toBeVisible();

    const hadOn = await btn.evaluate(el => el.classList.contains('on'));
    await btn.click();
    const hasOn = await btn.evaluate(el => el.classList.contains('on'));
    expect(hasOn).not.toBe(hadOn);
  });

  // ─── AI panel ─────────────────────────────────────────────────

  test('AI offline status is shown', async ({ page }) => {
    await page.goto('/');
    // AI status dot should be offline (no server running during tests)
    await expect(page.locator('#aiHeaderStatus .ai-status-dot')).toBeVisible();
  });

  test('AI offline instructions are visible', async ({ page }) => {
    await page.goto('/');
    // Wait for status check to complete
    await page.waitForTimeout(2000);
    await expect(page.locator('#aiPanelOffline')).toBeVisible();
  });

  test('AI generate button exists', async ({ page }) => {
    await page.goto('/');
    // Button exists in the DOM but is hidden when AI server is offline
    await expect(page.locator('#aiGenerateBtn')).toBeAttached();
  });

  test('AI prompt input exists', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#aiPrompt')).toBeAttached();
  });

  test('AI type selector has options', async ({ page }) => {
    await page.goto('/');
    const options = page.locator('#aiType option');
    const count = await options.count();
    expect(count).toBeGreaterThanOrEqual(2); // one-shot and loop
  });

  test('AI duration slider exists', async ({ page }) => {
    await page.goto('/');
    // Slider exists in the DOM but is hidden when AI server is offline
    await expect(page.locator('#aiDuration')).toBeAttached();
  });

  // ─── Composition management ───────────────────────────────────

  test('delete button appears on composition cards', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');

    // Need at least one composition — check if one exists
    const cards = page.locator('.composition-card');
    const count = await cards.count();

    if (count > 0) {
      const deleteBtn = cards.first().locator('.card-delete');
      await expect(deleteBtn).toBeVisible();
    }
  });

  test('composition title is clickable for rename', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');

    const cards = page.locator('.composition-card');
    const count = await cards.count();

    if (count > 0) {
      const title = cards.first().locator('.card-title');
      await expect(title).toBeVisible();
      // Title has onclick handler for rename
      const onclick = await title.getAttribute('onclick');
      expect(onclick).toContain('startRename');
    }
  });

  // ─── Stem controls ───────────────────────────────────────────

  test('stem mute/solo buttons exist on compositions with stems', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');

    const cards = page.locator('.composition-card');
    const count = await cards.count();

    if (count > 0) {
      // Expand stems if there's a toggle
      const stemRows = cards.first().locator('.stem-mute');
      const muteCount = await stemRows.count();

      if (muteCount > 0) {
        await expect(stemRows.first()).toBeVisible();
        const soloBtn = cards.first().locator('.stem-solo').first();
        await expect(soloBtn).toBeVisible();
      }
    }
  });

  test('stem volume sliders exist on compositions with stems', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');

    const cards = page.locator('.composition-card');
    const count = await cards.count();

    if (count > 0) {
      const sliders = cards.first().locator('.stem-volume');
      const sliderCount = await sliders.count();

      if (sliderCount > 0) {
        await expect(sliders.first()).toBeVisible();
      }
    }
  });

  // ─── Compose params ───────────────────────────────────────────

  test('drift value is included in compose request', async ({ page }) => {
    await page.goto('/');

    // Set drift to 50%
    const slider = page.locator('#driftSlider');
    await slider.fill('50');

    // Intercept the compose request to verify drift is included
    const requestPromise = page.waitForRequest(req =>
      req.url().includes('/api/compose') && req.method() === 'POST'
    );

    // Start compose (don't wait for it to finish)
    await page.click('#composeBtn');

    const request = await requestPromise;
    const postData = JSON.parse(request.postData());
    expect(postData.drift).toBe(0.5);
  });

  test('trackEffects are included in compose request', async ({ page }) => {
    await page.goto('/');

    // Toggle an effect button (disable a default-on effect like reverb)
    const btn = page.locator('#effectsTableBody .fx-toggle').first();
    await btn.click();

    // Intercept compose request
    const requestPromise = page.waitForRequest(req =>
      req.url().includes('/api/compose') && req.method() === 'POST'
    );

    await page.click('#composeBtn');

    const request = await requestPromise;
    const postData = JSON.parse(request.postData());
    expect(postData.trackEffects).toBeDefined();
  });
});
