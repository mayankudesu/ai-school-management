// Generates report card comments using Google Gemini AI.
// If no GEMINI_API_KEY is set (or Gemini fails), it falls back to a built-in writer
// so the Report Cards page always works.

import { GoogleGenAI } from '@google/genai';
import { config } from '../config.js';

const TONE_DESCRIPTIONS = {
  warm: 'Warm, encouraging, supportive, parent-friendly.',
  direct: 'Clear, constructive, straightforward, practical next steps.',
  short: 'Very concise — 1 short sentence per point, crisp and specific.',
};

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Step 1: Build the instruction prompt sent to Gemini using ONLY real student data.
function buildPrompt(student, stats, tone) {
  const firstName = student.name.split(' ')[0];
  const allowedLabels = [
    ...stats.subjects.map((s) => s.subject),
    'Attendance',
    'Homework',
  ];

  let subjectSummary = '';
  for (const s of stats.subjects) {
    const sign = s.change >= 0 ? '+' : '';
    subjectSummary += `- ${s.subject}: average ${s.average}% (${s.letter}), marks [${s.marks.join(', ')}], change ${sign}${s.change}\n`;
  }
  if (!subjectSummary) {
    subjectSummary = '- No marked work yet\n';
  }

  const daysPresent = stats.attendance.present + stats.attendance.late;
  const toneGuide = TONE_DESCRIPTIONS[tone] || TONE_DESCRIPTIONS.warm;

  return `You are a homeroom teacher writing a term report card comment for ${firstName}.
Use ONLY the facts below. Do not invent events, subjects, or numbers.
Tone: ${toneGuide}

FACTS:
Name: ${student.name}
Overall average: ${stats.average ?? 'N/A'}%
Subjects:
${subjectSummary}Attendance: ${daysPresent} of ${stats.attendance.total} days in class (${stats.attendance.late} late, ${stats.attendance.absent} absent)
Missing assignments: ${stats.missing}

FORMAT RULES:
Write 3 to 4 lines total.
Every line MUST follow the exact format:
LABEL: One sentence about that exact fact.
Where LABEL is strictly one of: ${allowedLabels.join(', ')}.
Use each LABEL at most once. No bullets, no markdown, no intro, no sign-off.`;
}

// Step 2: Parse one line like "Maths: Great improvement this term." into { from, text }.
function parseLine(line, allowedLabels) {
  // Remove accidental bullet characters or numbering at the start
  const cleaned = line.replace(/^[-*•\d.)\s]+/, '').trim();
  const colonIndex = cleaned.indexOf(':');
  if (colonIndex <= 0) return null;

  const rawLabel = cleaned.slice(0, colonIndex).replace(/\*+/g, '').trim();
  const text = cleaned.slice(colonIndex + 1).trim();
  if (!text) return null;

  // Make sure the label matches one of the allowed labels (case-insensitive)
  const matchedLabel = allowedLabels.find(
    (label) => label.toLowerCase() === rawLabel.toLowerCase(),
  );
  if (!matchedLabel) return null;

  return { from: matchedLabel, text };
}

// Step 3 (Fallback): Simple rule-based writer used when Gemini is unavailable.
function writeFallbackComment(student, stats, tone) {
  const firstName = student.name.split(' ')[0];
  const sentences = [];

  const sortedSubjects = [...stats.subjects].sort((a, b) => b.average - a.average);
  const bestSubject = sortedSubjects[0];
  const lowestSubject = sortedSubjects[sortedSubjects.length - 1];

  // Sentence 1: strongest subject
  if (bestSubject) {
    let text;
    if (tone === 'short') {
      text = `${firstName} finishes ${bestSubject.subject} on an average of ${bestSubject.average} (${bestSubject.letter}).`;
    } else if (tone === 'direct') {
      text = `${firstName}'s strongest subject is ${bestSubject.subject} with an average of ${bestSubject.average}.`;
    } else {
      text = `${firstName} has done wonderful work in ${bestSubject.subject} this term, finishing with an average of ${bestSubject.average}.`;
    }
    sentences.push({ from: bestSubject.subject, text });
  }

  // Sentence 2: subject that needs the most practice
  if (lowestSubject && bestSubject && lowestSubject.subject !== bestSubject.subject) {
    let text;
    if (tone === 'short') {
      text = `${lowestSubject.subject} is the main focus area at ${lowestSubject.average}.`;
    } else if (tone === 'direct') {
      text = `${lowestSubject.subject} sits at ${lowestSubject.average}, and regular review of marked work will help raise it.`;
    } else {
      text = `${lowestSubject.subject} is the best place to build confidence next term, and short steady practice will help.`;
    }
    sentences.push({ from: lowestSubject.subject, text });
  }

  // Sentence 3: attendance
  const { present, late, absent, total } = stats.attendance;
  if (total > 0) {
    const daysInClass = present + late;
    const text =
      absent === 0 && late <= 1
        ? `${firstName} has shown great reliability with ${daysInClass} of ${total} days in class.`
        : `${firstName} was in class ${daysInClass} of ${total} days (${absent} absent, ${late} late).`;
    sentences.push({ from: 'Attendance', text });
  }

  // Sentence 4: homework
  if (stats.missing > 0) {
    sentences.push({
      from: 'Homework',
      text: `Catching up on the ${stats.missing} missing assignments will help ${firstName} stay on track.`,
    });
  } else if (sortedSubjects.length > 0) {
    sentences.push({
      from: 'Homework',
      text: `${firstName} has kept up well with assignments throughout the term.`,
    });
  }

  return sentences;
}

// Helper: send a sentence word-by-word so the frontend shows a smooth typing effect.
async function streamSentenceWords(sentence, onPiece, signal, delayMs) {
  const words = sentence.text.match(/\S+\s*/g) || [sentence.text];
  for (const word of words) {
    if (signal && signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    onPiece({ from: sentence.from, text: word });
    if (delayMs > 0) {
      await wait(delayMs);
    }
  }
}

// Main function called by POST /api/reports/:studentId/comment.
// Streams word pieces via `onPiece` and returns the full list of saved sentences.
export async function generateCommentStream(student, stats, tone, { onPiece, signal }) {
  const allowedLabels = [
    ...stats.subjects.map((s) => s.subject),
    'Attendance',
    'Homework',
  ];

  // Try each Gemini model listed in Backend/.env
  if (config.geminiApiKey) {
    const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
    const prompt = buildPrompt(student, stats, tone);

    for (const model of config.geminiModels) {
      if (signal && signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
        });

        const rawText = response && response.text ? response.text : '';
        const sentences = [];
        for (const line of rawText.split(/\r?\n/)) {
          const parsed = parseLine(line, allowedLabels);
          if (parsed) sentences.push(parsed);
        }

        if (sentences.length > 0) {
          for (const sentence of sentences) {
            await streamSentenceWords(sentence, onPiece, signal, 25);
          }
          return sentences;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') throw err;
        console.warn(`Gemini model "${model}" failed, trying next...`);
      }
    }
  }

  // If no API key or all models failed, use the built-in fallback writer
  const fallbackSentences = writeFallbackComment(student, stats, tone);
  for (const sentence of fallbackSentences) {
    await streamSentenceWords(sentence, onPiece, signal, 35);
  }
  return fallbackSentences;
}
