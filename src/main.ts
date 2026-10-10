import { GameApp } from './app/GameApp';
import './styles/main.css';
import './styles/menus.css';
import './styles/responsive.css';

const root = document.getElementById('app');
if (!root) throw new Error('NEON DRIFT could not find its root element.');

const app = new GameApp(root);
app.start();
