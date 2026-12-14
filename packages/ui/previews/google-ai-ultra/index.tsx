import React from 'react';
import { createRoot } from 'react-dom/client';

import { GoogleAiUltraSignInPreview } from './sign-in';

const theme = new URLSearchParams(location.search).get('theme');
document.documentElement.classList.toggle(
  'dark',
  theme === 'dark' || (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches),
);

const root = document.getElementById('root');
if (root) createRoot(root).render(<GoogleAiUltraSignInPreview />);
