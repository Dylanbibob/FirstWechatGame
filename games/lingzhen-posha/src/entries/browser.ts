import { GameApp } from '../game/GameApp';
import { BrowserAdapter } from '../platform/browserAdapter';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #game-canvas element');
}

const adapter = new BrowserAdapter(canvas);
const app = new GameApp(adapter);
app.start();
