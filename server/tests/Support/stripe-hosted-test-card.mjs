// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
// A private stdin pipe supplies the URL of a freshly verified, open test Checkout Session.
import { chromium } from 'playwright';

const input = [];
for await (const chunk of process.stdin) input.push(chunk);
const value = Buffer.concat(input).toString().trim();
const url = URL.canParse(value) ? new URL(value) : null;
if (!url || url.origin !== 'https://checkout.stripe.com' || url.username || url.password ||
    !/^\/[cg]\/pay\/cs_test_[A-Za-z0-9]+$/.test(url.pathname)) {
  throw new Error('Expected a hosted sandbox session.');
}
let stage = 'launch';
let browser;
try {
  const address = JSON.parse(process.env.NQ_STRIPE_SANDBOX_CA_ADDRESS ?? '{}');
  const expectedTax = Number(process.env.NQ_STRIPE_SANDBOX_EXPECTED_TAX_CENTS);
  if (address.country !== 'CA' || !Number.isSafeInteger(expectedTax) || expectedTax <= 0) throw new Error('Missing Canadian test scenario.');
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage({ locale: 'en-US', reducedMotion: 'reduce', viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(9000);
  // A successful test payment must never visit the game return URL or drive a status recheck.
  await page.route(/^https:\/\/127\.0\.0\.1[:/]/, route => route.abort());
  stage = 'hosted sandbox and price';
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.getByText('Sandbox', { exact: true }).first().waitFor();
  await page.getByText('$4.99', { exact: true }).first().waitFor();
  stage = 'contact email';
  let form;
  for (let attempt = 0; attempt < 40 && !form; attempt++) {
    for (const frame of page.frames()) {
      if (await frame.locator('input[autocomplete=email]').first().isVisible()) { form = frame; break; }
    }
    if (!form) await new Promise(resolve => setTimeout(resolve, 200));
  }
  if (!form) throw new Error('Hosted fields unavailable.');
  await form.locator('input[autocomplete=email]').fill('spec003-sandbox@example.invalid');
  stage = 'test card number';
  await form.locator('input[autocomplete=cc-number]').fill('4242424242424242');
  stage = 'test card expiry';
  await form.locator('input[autocomplete=cc-exp]').fill('1234');
  stage = 'test card security code';
  await form.locator('input[autocomplete=cc-csc]').fill('123');
  stage = 'billing name';
  await form.locator('input[autocomplete=cc-name],input[autocomplete~="name"]').first().fill('Synthetic Network Quest');
  stage = 'Canadian billing address';
  await form.locator('select[autocomplete~="country"],select[autocomplete~="country-name"]').selectOption('CA');
  const manual = form.getByText(/enter address manually/i).first();
  if (await manual.isVisible()) await manual.click();
  stage = 'Canadian street';
  const line1 = form.locator('input[autocomplete~="address-line1"],input[autocomplete~="street-address"],#billingAddress-addressLine1Input');
  await line1.fill(address.line1);
  await line1.press('Escape');
  stage = 'Canadian city';
  await form.locator('input[autocomplete~="address-level2"],#billingAddress-localityInput').fill(address.city);
  stage = 'Canadian province';
  const province = form.locator('select[autocomplete~="address-level1"],input[autocomplete~="address-level1"],#billingAddress-administrativeAreaInput')
    .filter({ visible: true }).first();
  if (await province.evaluate(field => field.tagName === 'SELECT')) {
    const names = { AB:'Alberta', BC:'British Columbia', MB:'Manitoba', NB:'New Brunswick', NL:'Newfoundland and Labrador',
      NS:'Nova Scotia', NT:'Northwest Territories', NU:'Nunavut', ON:'Ontario', PE:'Prince Edward Island', QC:'Quebec',
      SK:'Saskatchewan', YT:'Yukon' };
    const key = await province.evaluate((field, { state, name }) => Array.from(field.options).find(option =>
      [state, 'CA-' + state].includes(option.value) || option.label.normalize('NFD').replace(/\p{M}/gu, '') === name
    )?.value, {state:address.state, name:names[address.state]});
    if (!key) throw new Error('Province unavailable.');
    await province.selectOption(key);
  } else {
    await province.fill(address.state);
  }
  stage = 'Canadian postal code';
  const postal = form.locator('input[autocomplete~="postal-code"]');
  await postal.fill(address.postal_code);
  await postal.press('Tab');
  stage = 'displayed automatic tax and gross total';
  // The desktop summary may show one combined levy or separate provincial and federal amounts.
  await page.waitForFunction(taxCents => {
    const summary = document.body.innerText;
    const prices = Array.from(summary.matchAll(/\$\s*(\d+\.\d{2})(?!\d)/g), match => Math.round(Number(match[1]) * 100));
    const taxes = Array.from(summary.matchAll(/\b(?:tax(?:es)?|HST|GST|PST|QST)\b[^\n$]*\s+\$\s*(\d+\.\d{2})(?!\d)/gi),
      match => Math.round(Number(match[1]) * 100));
    return prices.includes(499) && prices.includes(499 + taxCents)
      && (taxes.includes(taxCents) || taxes.reduce((sum, value) => sum + value, 0) === taxCents);
  }, expectedTax, { timeout: 20000 });
  stage = 'pay in sandbox';
  const pay = form.locator('button[type="submit"]:visible').filter({ hasText: /^\s*Pay\b/i });
  await pay.click();
  // Wait for the hosted form to finish submitting. The PHP parent independently verifies settlement.
  await page.waitForURL(url => url.hostname === '127.0.0.1' || url.protocol === 'chrome-error:', { timeout: 20000 }).catch(() => {});
} catch {
  process.stderr.write(`Hosted form stopped at ${stage}.\n`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
