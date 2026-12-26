import morgan from 'morgan';
import { LOG_LEVEL } from '../../config/env.js';

morgan.token('path', req => req.path);
const minimumStatus = { debug: 0, info: 0, warn: 400, error: 500 };
export default morgan(':method :path :status - :response-time ms', {
    skip: (req, res) => res.statusCode < minimumStatus[LOG_LEVEL]
});
