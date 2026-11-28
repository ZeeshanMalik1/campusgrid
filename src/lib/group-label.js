/* Class-group labels — one parser, used by the PDF/ICS/JSON importers and by the
   "add missing records" path, so a label from any source resolves to the same
   programme / track / intake / semester tuple the rest of the app understands. */

export const PROGRAMMES = [
  ['BS in Computer Science - Specialization in Software Engineering', 'BSCS-SE'],
  ['BS in Computer Science - Specialization in Data Science', 'BSCS-DS'],
  ['BS in Software Engineering', 'BSSE'],
  ['MS Software Engineering (Weekend)', 'MSSE-W'],
  ['MS Software Engineering', 'MSSE'],
];

/** "BSSE Regular 1 · Fall 2025 · Sem#3" → structured group record (without an id). */
export function parseGroupLabel(raw = '') {
  const g = String(raw).replace(/\s+/g, ' ').trim().replace(/^[·\-–\s]+|[·\-–\s]+$/g, '');
  const program = PROGRAMMES.find(([full]) => g.toLowerCase().startsWith(full.toLowerCase()))?.[1]
    || PROGRAMMES.find(([, short]) => g.toUpperCase().startsWith(short))?.[1]
    || 'OTHER';
  const track = /(Regular|Self Support)\s*(\d)?/i.exec(g);
  const intake = /\(\s*(Fall|Spring)\s*(\d{4})/i.exec(g) || /·\s*(Fall|Spring)\s*(\d{4})\s*·/i.exec(g);
  const sem = /Semester\s*#?\s*(\d+)/i.exec(g) || /Sem\s*#?\s*(\d+)/i.exec(g);
  const kind = /Practical/i.test(g) ? 'Practical' : /Lab\b/i.test(g) ? 'Lab' : 'Theory';
  const trackName = track ? `${track[1].replace(/\b\w/g, (c) => c.toUpperCase())}${track[2] ? ` ${track[2]}` : ''}` : 'Regular';
  const intakeName = intake ? `${intake[1][0].toUpperCase()}${intake[1].slice(1).toLowerCase()} ${intake[2]}` : '';
  const semester = sem ? Number(sem[1]) : 0;
  return {
    full: g,
    program,
    track: trackName,
    intake: intakeName,
    semester,
    kind,
    label: `${program} ${trackName} · ${intakeName || '?'} · Sem#${semester || '?'}`,
  };
}

/** Already-normalised label ("BSSE Regular 1 · Fall 2025 · Sem#3") keeps its exact text. */
export const isNormalisedLabel = (s = '') => /^[A-Z]{3,6}(-W)? .+ · .+ · Sem#/.test(String(s).trim());
