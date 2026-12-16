// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
import './styles.css';
import './ui/app-shell.css';
import './app/application.css';
import './ui/styles/layout.css';
import './ui/styles/frame.css';
import './ui/styles/title.css';
import './ui/styles/commands.css';
import './ui/styles/windows.css';
import './ui/styles/dialogue.css';
import './ui/styles/targets.css';
import { createSteamEdition } from './ui/steam-edition';
import { createWebPurchase } from './ui/episode-purchase';
import { createIntroductionApplication } from './app/application';

const host = document.querySelector('main');
if (host === null) throw new Error('The application host is missing.');
try {
  const mode = new URLSearchParams(location.search).get('edition');
  const steam = location.protocol === 'nq:' || (import.meta.env.DEV && mode === 'steam');
  const commercialWeb = !steam && import.meta.env.VITE_EPISODE_ONE_EDITION === 'web';
  const web = commercialWeb || (!steam && mode === 'web-preview');
  let refresh = () => {};
  const edition = steam ? createSteamEdition(window, () => refresh()) : web ? createWebPurchase(window, () => refresh()) : null;
  const options = edition?.options;
  const application = createIntroductionApplication(host,
    options?.edition === 'web-preview' ? { ...options, commercialLaunch: commercialWeb } : options);
  refresh = application.refreshAccess;
  if (import.meta.hot) import.meta.hot.dispose(() => { edition?.dispose(); application.dispose(); });
} catch {
  const heading = document.createElement('h1'), message = document.createElement('p');
  heading.textContent = 'Network Quest'; message.setAttribute('role', 'alert');
  message.textContent = 'The adventure could not be loaded. No progress was saved. Reload to try again.';
  host.replaceChildren(heading, message);
}
