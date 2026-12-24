// ─── APOLLO AUDIO DECISIONS QUESTION SET ──────────────────────────────────────
// Audio Decisions answers every question in a request JOINTLY, so the same
// questions must be sent in the same order on every recording for answers to be
// comparable across sources and subjects. Never edit a question in place:
// publish a new version id instead, so stored answers stay interpretable.
//
// Validated live 2026-12-24 (33.6 s neutral read-aloud speech): read/recited 0.79,
// one voice 0.94, angry 0.01, fillers 0.008 — semantically sound.
//
// Wording follows Hume's guidance: one perceivable thing per question, judged
// from audible delivery only — never honesty, sincerity or private feelings.

const LEVELS = ['Not at all', 'Slightly', 'Moderately', 'Very', 'Extremely'];

export const QUESTION_SET = {
  id: 'apollo-affect-v1',
  context:
    'A recording submitted as evidence for a behavioral profile: a voice message, phone call or video with one or more people. ' +
    '"The main speaker" means the person who talks the most. ' +
    'Judge only the audible delivery, without inferring honesty, sincerity or private feelings.',
  questions: {
    main_angry:         { type: 'noul', instructions: "Does the main speaker's voice sound angry?" },
    main_sad:           { type: 'noul', instructions: "Does the main speaker's voice sound sad?" },
    main_nervous:       { type: 'noul', instructions: "Does the main speaker's voice sound nervous?" },
    main_happy:         { type: 'noul', instructions: "Does the main speaker's voice sound happy?" },
    main_frustrated:    { type: 'noul', instructions: "Does the main speaker's voice sound frustrated?" },
    main_contemptuous:  { type: 'noul', instructions: "Does the main speaker's voice sound contemptuous?" },
    main_sarcastic:     { type: 'noul', instructions: 'Does the main speaker sound sarcastic at any point?' },
    main_hesitant:      { type: 'noul', instructions: "Does the main speaker's delivery sound hesitant?" },
    main_fillers:       { type: 'noul', instructions: 'Does the main speaker use filler words such as um or uh?' },
    overlapping_speech: { type: 'noul', instructions: 'Do two or more people talk at the same time at any point?' },
    main_calm:          { type: 'score', instructions: 'How calm does the main speaker sound?', criteria: LEVELS },
    main_tense:         { type: 'score', instructions: 'How tense does the main speaker sound?', criteria: LEVELS },
    main_energetic:     { type: 'score', instructions: 'How energetic does the main speaker sound?', criteria: LEVELS },
    main_confident:     { type: 'score', instructions: 'How confident does the main speaker sound?', criteria: LEVELS },
    main_warm:          { type: 'score', instructions: 'How warm does the main speaker sound toward the person they are speaking to?', criteria: LEVELS },
    main_hostile:       { type: 'score', instructions: 'How hostile does the main speaker sound toward the person they are speaking to?', criteria: LEVELS },
    tone_fits_words:    { type: 'choice', instructions: "Does the main speaker's vocal tone fit the words they are saying?", criteria: [{ name: 'Fits the words' }, { name: 'Conflicts with the words' }, { name: 'None of these or unclear' }] },
    delivery_mode:      { type: 'choice', instructions: "How does the main speaker's speech come across?", criteria: [{ name: 'Spontaneous' }, { name: 'Read or recited' }, { name: 'None of these or unclear' }] },
    speaking_pace:      { type: 'choice', instructions: 'How fast does the main speaker talk?', criteria: [{ name: 'Slow' }, { name: 'Normal' }, { name: 'Fast' }, { name: 'None of these or unclear' }] },
    voice_count:        { type: 'choice', instructions: 'How many different people can be heard speaking?', criteria: [{ name: 'One' }, { name: 'Two' }, { name: 'Three or more' }, { name: 'None' }] },
    laughter:           { type: 'span', instructions: 'When does anyone laugh?' },
    sighs:              { type: 'span', instructions: 'When does anyone sigh?' },
    crying:             { type: 'span', instructions: 'When does anyone cry or sob?' },
    raised_voice:       { type: 'span', instructions: 'When does anyone raise their voice or shout?' },
  },
};