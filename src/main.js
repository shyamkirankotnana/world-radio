import '@/styles/base.css';
import '@/styles/hero.css';
import '@/styles/card.css';
import '@/styles/sections.css';
import { initScroll } from '@/scroll';
import { initUI } from '@/ui';
import { enableArcadeKeys, reducedMotion } from '@/fx';

const scroll = initScroll({ reducedMotion });
enableArcadeKeys();
initUI({ scroll });
