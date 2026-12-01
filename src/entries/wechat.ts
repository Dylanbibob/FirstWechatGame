import { GameApp } from '../game/GameApp';
import { WeChatAdapter } from '../platform/wechatAdapter';

const adapter = new WeChatAdapter();
const app = new GameApp(adapter);
app.start();
