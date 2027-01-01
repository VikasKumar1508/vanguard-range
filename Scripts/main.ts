import { logger } from './Core/Logger';
import { GameApp } from './GameApp';

function bootstrap(): void {
  const viewport = document.getElementById('game-viewport');
  if (!viewport) {
    throw new Error('Missing #game-viewport root element.');
  }

  try {
    new GameApp(viewport);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error('Bootstrap', 'Fatal initialization error', err);
    const loading = document.getElementById('loading-screen');
    const errorScreen = document.getElementById('error-screen');
    const errorMsg = document.getElementById('error-message');
    loading?.classList.add('is-hidden');
    errorScreen?.classList.remove('is-hidden');
    if (errorMsg) errorMsg.textContent = message;
  }
}

window.addEventListener('error', (event) => {
  logger.error('WindowError', event.message || 'Unhandled runtime error', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  logger.error('UnhandledRejection', String(event.reason));
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
