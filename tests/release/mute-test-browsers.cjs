// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// Existing SAVE journeys own their browser processes and disposable profiles.
const { chromium, firefox } = require('playwright');
for (const browser of [chromium, firefox]) {
  for (const method of ['launch', 'launchPersistentContext']) {
    const launch = browser[method].bind(browser);
    const index = method === 'launch' ? 0 : 1;
    browser[method] = (...args) => {
      const options = args[index] ?? {};
      args[index] = browser === firefox
        ? { ...options, headless: true, firefoxUserPrefs: { ...options.firefoxUserPrefs, 'media.volume_scale': '0.0' } }
        : { ...options, headless: true, args: [...(options.args ?? []), '--mute-audio'] };
      return launch(...args);
    };
  }
}
