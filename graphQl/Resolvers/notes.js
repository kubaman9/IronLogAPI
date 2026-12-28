const User = require('../../models/user');
const { annotateDates } = require('../../lib/noteDates');
const { buildImport } = require('../../lib/importNotes');
const { MODELS, thinkingConfigFor, MAX_OUTPUT_TOKENS, IMPORT_DAILY_LIMIT, MAX_NOTE_CHARS } = require('../../lib/aiConfig');

// Categories the app understands — the model must map every lift to one of these.
const MUSCLE_TYPES = ['Chest', 'Tricept', 'Bicept', 'Shoulders', 'Back', 'Abbs', 'Legs', 'Forearms', 'Cardio'];

// Gemini uses an OpenAPI-subset schema with UPPERCASE type names.
const ENTRY_SCHEMA = {
    type: 'OBJECT',
    properties: {
        date: { type: 'STRING' },
        weight: { type: 'INTEGER' },
        sets: { type: 'INTEGER' },
        reps: { type: 'INTEGER' }
    },
    required: ['date', 'weight', 'sets', 'reps']
};
const LIFT_SCHEMA = {
    type: 'OBJECT',
    properties: {
        lifts: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    name: { type: 'STRING' },
                    type: { type: 'STRING', enum: MUSCLE_TYPES },
                    weight: { type: 'INTEGER' },
                    sets: { type: 'INTEGER' },
                    reps: { type: 'INTEGER' },
                    duplicate: { type: 'BOOLEAN' },
                    entries: { type: 'ARRAY', items: ENTRY_SCHEMA }
                },
                required: ['name', 'type', 'weight', 'sets', 'reps', 'duplicate', 'entries']
            }
        }
    },
    required: ['lifts']
};

const SYSTEM = `Convert messy free-form workout notes (any format/delimiters) into structured lifts. Extract every distinct resistance exercise ONCE, even if it appears on many days.
- name: clean title-cased name, no numbers. Expand abbreviations (DB=Dumbbell, BB=Barbell, Mch=Machine, OHP=Overhead Press, RDL=Romanian Deadlift, ext=Extension).
- type: primary muscle group (allowed values only).
- weight: integer pounds. Convert kg→lb (×2.2, round). Bodyweight or none = 0. If several weights are listed for one exercise, use the highest.
- sets/reps: integers. Rep range → higher. Unknown → sets 3, reps 8.
- Cardio (running, jogging, cycling, rowing, elliptical, treadmill, stair climber, swimming, walking, etc.): type "Cardio", sets 1, reps 1, weight 0. Include these (do NOT skip them).
- Dates: a line starting "@@DATE YYYY-MM-DD@@" means every exercise after it (the rest of that line too) was done on that date, until the next @@DATE line. For each exercise, add one item to "entries" for every date it was done: date = that exact YYYY-MM-DD, with that day's weight (highest that day), sets and reps. Exercises before the first @@DATE line, or in notes with no @@DATE lines, get one entry with date "". Never invent or reformat dates.
- Ignore genuinely non-exercise lines: day labels, RPE, tempo, rest times, stretches, personal notes.
- duplicate: if an exercise already exists in the provided library (match by meaning, ignoring spelling/abbreviation/word-order), reuse that library name VERBATIM and set true; else false. Empty/absent library → always false.
Return an empty list if there are no lifts.`;

const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);

// Counts this import against the account's daily allowance (UTC day).
async function takeImportSlot(userId) {
    const user = await User.findById(userId);
    if (!user) throw new Error('User not found.');
    const today = dayKey(Date.now());
    const used = user.importDay === today ? (user.importCount || 0) : 0;
    if (used >= IMPORT_DAILY_LIMIT) {
        throw new Error("You've hit today's import limit. Try again tomorrow.");
    }
    user.importDay = today;
    user.importCount = used + 1;
    await user.save();
}

module.exports = {
    // Sends the user's pasted notes to Gemini and returns a JSON string of parsed
    // lifts, each with its dated history. Auth-gated and rate-limited so only
    // signed-in users can spend API budget. Returns a JSON string (the client
    // parses it) to avoid widening the GraphQL schema.
    parseWorkoutNotes: async (args, req) => {
        if (!req.isAuth) {
            throw new Error('Unauthenticated.');
        }
        const raw = (args.text || '').trim();
        if (!raw) return JSON.stringify({ lifts: [] });
        if (raw.length > MAX_NOTE_CHARS) {
            throw new Error(`That note is too long — paste up to ~${MAX_NOTE_CHARS} characters at a time.`);
        }
        const key = process.env.GEMINI_API_KEY;
        if (!key) {
            throw new Error('Import is not configured on the server yet.');
        }
        await takeImportSlot(req.userId);

        // Dates are found in code (not by the model) and marked in the text.
        const { text, dates } = annotateDates(raw, new Date());

        // Existing library names — appended to the user turn so the model can
        // dedupe semantically and reuse the user's own naming for matches.
        const library = Array.isArray(args.library)
            ? args.library.filter(Boolean).map(n => String(n).slice(0, 80)).slice(0, 300)
            : [];
        const libBlock = library.length
            ? `\n\n--- EXISTING LIBRARY (already saved; reuse these names verbatim for duplicates) ---\n${library.map(n => '- ' + n).join('\n')}`
            : '\n\n--- EXISTING LIBRARY is empty; set duplicate=false for every lift. ---';

        const userText = text + libBlock;

        let lastDetail = 'unknown';
        for (const model of MODELS) {
            const generationConfig = {
                temperature: 0,
                maxOutputTokens: MAX_OUTPUT_TOKENS,
                responseMimeType: 'application/json',
                responseSchema: LIFT_SCHEMA,
                thinkingConfig: thinkingConfigFor(model)
            };
            const body = JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM }] },
                contents: [{ role: 'user', parts: [{ text: userText }] }],
                generationConfig
            });

            // Key goes in a header, not the URL, so it never lands in request logs.
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
            let res;
            try {
                res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                    body
                });
            } catch (err) {
                lastDetail = 'fetch ' + err.message;
                console.error('parseWorkoutNotes fetch:', model, err.message);
                continue; // network blip — try the next model
            }

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                lastDetail = (res.status) + ' ' + (data && data.error && data.error.message || '');
                console.error('parseWorkoutNotes Gemini:', model, lastDetail);
                // 404 = model unavailable for this key, 429 = quota exhausted,
                // 400 can be a config this model doesn't take — try the next model.
                if (res.status === 404 || res.status === 429 || res.status === 400 || res.status >= 500) continue;
                break; // 401/403 won't be fixed by another model
            }

            const cand = data && data.candidates && data.candidates[0];
            const parts = (cand && cand.content && cand.content.parts) || [];
            const out = parts.filter(p => p && typeof p.text === 'string' && !p.thought).map(p => p.text).join('');
            if (out) {
                let parsed;
                try { parsed = JSON.parse(out); } catch { parsed = null; }
                if (parsed) return JSON.stringify({ lifts: buildImport(parsed, dates), dates: dates.length, model });
                lastDetail = '200 unparseable JSON';
            } else {
                // 200 but no text — truncated (MAX_TOKENS) or safety block. Record and try next model.
                lastDetail = '200 finishReason=' + (cand && cand.finishReason || (data && data.promptFeedback && data.promptFeedback.blockReason) || 'empty');
            }
            console.error('parseWorkoutNotes empty:', model, lastDetail);
        }

        console.error('parseWorkoutNotes exhausted models:', lastDetail);
        throw new Error('Could not read those notes. Try again in a moment.');
    }
};
