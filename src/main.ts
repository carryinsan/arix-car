import './styles/main.css';
import { detectDeviceCapabilities } from './graphics/DeviceDetector';
import { StorageManager } from './storage/StorageManager';
import { GameEngine } from './game/GameEngine';
import { UIManager } from './ui/UIManager';

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById('renderCanvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLElement;

  const caps = await detectDeviceCapabilities();
  const storage = new StorageManager();
  await storage.init();
  const profile = await storage.loadProfile(caps.recommendedProfile, caps.isMobile);

  const game = new GameEngine(canvas, caps, profile);
  await game.init();

  new UIManager(uiRoot, game, storage);
}

bootstrap().catch((err) => {
  const uiRoot = document.getElementById('ui-root');
  if (uiRoot) {
    uiRoot.innerHTML = `<div style="padding:24px;color:#fff;font-family:sans-serif;">
      <h2>PROJECT APEX: Initialization Error</h2>
      <p>${String(err)}</p>
    </div>`;
  }
});
