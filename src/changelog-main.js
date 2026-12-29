import './styles/vune-tokens.css';
import { mountChangelogPage } from './pages/Changelog.js';

const root = document.querySelector('#changelog-app');
if (root) {
  mountChangelogPage(root);
}
