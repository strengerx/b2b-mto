import { LOG_LEVEL } from './env.js';

const levels = ['error', 'warn', 'info', 'debug'];
export const logger = Object.fromEntries(levels.map((level, index) => [
    level, (...args) => {
        if (index <= levels.indexOf(LOG_LEVEL)) console[level](...args);
    }
]));
