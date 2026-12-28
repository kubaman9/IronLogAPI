// Which hosted Gemini models the notes import uses, in order. Change the model
// without touching code by setting GEMINI_MODELS in Vercel (comma-separated),
// e.g. GEMINI_MODELS=gemini-3.8-flash,gemini-3.5-flash-lite
// GEMINI_MODEL (single model) still works for older setups.
//
// gemini-3.8-flash: Google's current recommended Flash model (Dec 2026).
// gemini-3.5-flash-lite: cheaper fallback with its own quota bucket.
// gemini-2.5-flash: last resort; no shutdown announced yet.
const DEFAULT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];

const fromEnv = (process.env.GEMINI_MODELS || process.env.GEMINI_MODEL || '')
    .split(',').map(s => s.trim()).filter(Boolean);

const MODELS = fromEnv.length ? fromEnv : DEFAULT_MODELS;

// Keep thinking short: parsing notes is extraction, not reasoning, and long
// thinking costs output tokens and time on a serverless function.
function thinkingConfigFor(model) {
    if (model.startsWith('gemini-2.5')) return { thinkingBudget: 0 };
    if (/flash-lite/.test(model)) return { thinkingLevel: 'minimal' };
    return { thinkingLevel: 'low' }; // 3.x Flash rejects "minimal"
}

const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);

module.exports = {
    MODELS,
    thinkingConfigFor,
    MAX_OUTPUT_TOKENS: num(process.env.GEMINI_MAX_OUTPUT_TOKENS, 32768),
    // Imports per account per day (UTC), so one account can't run up the bill.
    IMPORT_DAILY_LIMIT: num(process.env.IMPORT_DAILY_LIMIT, 20),
    MAX_NOTE_CHARS: 12000,
};
