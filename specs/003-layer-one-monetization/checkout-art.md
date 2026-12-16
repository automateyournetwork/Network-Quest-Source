# Episode 1 checkout art

Prepared December 10, 2026 from the published Physical Layer edition. The square product illustration and wide game wordmark have separate uses.

| Use | File in the game’s public tree | Dimensions and size | SHA-256 |
| --- | --- | --- | --- |
| Hosted Checkout logo | `assets/commerce/network-quest-logo.png` | 723 × 140 RGB PNG, 12,605 bytes | `b155f96efcd5fb8aebeaee3693aa8e82d3eebb8e7f28f4fbe5f17ad83376ce69` |
| Stripe Product image | `assets/commerce/physical-layer.jpg` | 640 × 640 RGB JPEG, 339,637 bytes | `f92f05bd1193cdd7d2d28688e09aac2fff4d67dc91f152dce8faa8adce6745f0` |

## Sources and use

**Wordmark.** The released game renders “NETWORK QUEST” in its header using Georgia, .13em tracking and gold `#f0cb83`. This PNG renders those same letters with the installed system Georgia face at 64px on the game's dark `#101b22` base. It includes 28px of horizontal padding on either side. The text-to-background contrast is 11.29:1. A muted headless Chromium rendered the raster and decoded it again at 200px wide. The checkout uses the raster export. Original game design and text by John Capobianco. [Shipped header](../../src/ui/adventure-frame.ts) · [Game colors and type](../../src/app/application.css)

**Episode art.** The official landing page features the published field guide frontispiece, *Descent to the transmission works*. Its artist credit is Network Quest / John Capobianco, generated with OpenAI ImageGen. The original artwork is offered under CC BY 4.0 to the extent the project controls those rights. For the episode product, a 720 × 720 crop begins 690px below the top at the left edge of the original PNG. The 640px JPEG retains the apprentice and Photon above the works. An image decode inspection at 72px and 40px confirmed the foreground figures remain visible. No additional artwork was generated. Suggested alt text is “The apprentice and Photon look across the copperworks beneath the mountain.” [Source and license](../../assets-src/spec001a/frontispiece.json) · [Published landing page](https://automateyournetwork.com/arcade/network-quest/)

**Published references.** On December 10, the public frontispiece returned HTTP 200 and matched the local WebP export. The landing page’s Open Graph image also returned HTTP 200. Its SHA-256 matched the 1280 × 720 published Arrival Lift room card. The card depicts the game scene without title lettering. [Published frontispiece](https://automateyournetwork.com/arcade/play/network-quest/guides/frontispiece.webp) · [Arcade card](https://automateyournetwork.com/images/arcade/network-quest.webp)

## Stripe placement

Use the wordmark as a session-level hosted Checkout logo. Stripe accepts a public image URL or a Stripe File whose purpose is `business_logo`. Its branding guidelines specify PNG or JPG, dimensions of at least 128px on each side and a file under 512 KB. The logo meets those limits. A background of `#101b22` matches the wordmark. A copper-gold `#f0cb83` button with the dark game color as its contrasting text has 11.29:1 contrast; check Stripe's actual text color on a hosted session. Rectangular corners echo the game controls. The game title is Network Quest. Use the actual merchant identity on appropriate Stripe records. [Checkout branding parameters](https://docs.stripe.com/api/checkout/sessions/create?query=branding_settings) · [Stripe branding limits](https://docs.stripe.com/get-started/account/branding)

Associate the square JPEG with the Episode 1 Product's `images` array. Checkout line items using the configured Price inherit that Product. While preparing a sandbox session before these new files are published, the existing public frontispiece is available as a catalog image URL. The intended final public files are under `https://automateyournetwork.com/arcade/play/network-quest/assets/commerce/`. Asset preparation and local checks provide no evidence of publication or Stripe-hosted appearance. [Stripe Product images](https://docs.stripe.com/api/products/update#update_product-images)

## Hosted sandbox verification

The test catalog now uses the square episode image delivered through a Stripe-hosted file link. The Checkout Session uses the Network Quest logo file directly. Both were scoped to the Network Quest test product/session. The new copy states the web edition, one-time US price and nine remaining investigations. The operator keeps both test screenshots private.
