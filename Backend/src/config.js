// All environment settings live in one place.
// To change MongoDB, port, or Gemini key, edit Backend/.env (not this file).

const isProduction = process.env.NODE_ENV === 'production';

// Read comma-separated Gemini model names into a clean array.
const defaultModels = 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.8-flash';
const rawModels = process.env.GEMINI_MODELS || defaultModels;
const geminiModels = rawModels
  .split(',')
  .map((modelName) => modelName.trim())
  .filter((modelName) => modelName.length > 0);

// In development, we provide a fallback secret so the app still starts easily.
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret && !isProduction) {
  jwtSecret = 'dev-only-change-me-fernhill-secret-key';
}

export const config = {
  production: isProduction,
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/school',
  jwtSecret,
  cookieName: 'fernhill_session',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModels,
};

if (config.production && !config.jwtSecret) {
  throw new Error('JWT_SECRET must be set in production.');
}
