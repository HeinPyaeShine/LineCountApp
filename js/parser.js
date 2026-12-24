const TIMESTAMP_RE = /^\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}/;
const MYANMAR_DIGITS = '၀၁၂၃၄၅၆၇၈၉';

export function calculateInclusiveLines(start, end) {
  return Math.abs(end - start) + 1;
}

function normalizeEpisodeKey(ep) {
  const clean = String(ep || '').trim();
  if (!clean || clean === '?' || clean.toUpperCase() === 'E?') return '?';
  return clean.toLowerCase();
}

export function buildDuplicateKey(rec) {
  const name = (rec.project_name || '').trim().toLowerCase();
  const ep = normalizeEpisodeKey(rec.episode);
  return `${name}|${ep}|${rec.start_line}|${rec.end_line}`;
}

export function formatRecordLine(rec) {
  const rawEp = (rec.episode || '').trim();
  const ep = !rawEp || rawEp.toUpperCase() === 'E?' ? '?' : rawEp;
  return `${rec.project_name} ${ep} (${rec.start_line}-${rec.end_line})=${rec.total_lines}`;
}

export async function readSrtText(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function toAsciiDigits(str) {
  return str.replace(/[၀-၉]/g, (ch) => String(MYANMAR_DIGITS.indexOf(ch)));
}

function isAsciiAlnum(ch) {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122)
  );
}

function isBounded(text, start, end) {
  return !isAsciiAlnum(text[start - 1]) && !isAsciiAlnum(text[end]);
}

function removeSpan(text, index, length) {
  if (index < 0 || length <= 0) return text;
  return `${text.slice(0, index)} ${text.slice(index + length)}`;
}

function maskSpans(pattern, text) {
  return text.replace(pattern, (match) => ' '.repeat(match.length));
}

function maskBounded(pattern, text) {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  return text.replace(re, (match, ...args) => {
    const offset = args[args.length - 2];
    return isBounded(text, offset, offset + match.length)
      ? ' '.repeat(match.length)
      : match;
  });
}

function stripCopySuffix(stem) {
  let clean = stem.replace(/\s*-\s*copy$/i, '');
  const dupMatch = clean.match(/\s*\(([1-9])\)$/);
  if (dupMatch) {
    const prefix = clean.slice(0, dupMatch.index);
    if (/\d/.test(toAsciiDigits(prefix))) {
      clean = prefix;
    }
  }
  return clean;
}

function extractLineRange(text, { allowReversed = false, allowUnderscore = false, cueInfo = null } = {}) {
  const norm = toAsciiDigits(text);
  let masked = maskSpans(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, norm);
  masked = maskSpans(/\b\d{1,2}-\d{1,2}-\d{4}\b/g, masked);

  const dashRe = /(\d{1,6}\s*[-–—~]\s*\d{1,6})/g;
  let lastDash = null;
  let match;

  while ((match = dashRe.exec(masked)) !== null) {
    const token = match[1];
    const startIdx = match.index;
    const endIdx = startIdx + token.length;
    if (!isBounded(norm, startIdx, endIdx)) continue;

    const [rawStart, rawEnd] = token.split(/\s*[-–—~]\s*/);
    const start = Number(rawStart);
    const end = Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1) continue;
    if (!allowReversed && start > end) continue;

    lastDash = { start, end, index: startIdx, length: token.length };
  }

  if (lastDash) return lastDash;
  if (!allowUnderscore) return null;

  const candidates = [];
  const underRe = /(\d{1,6})_(\d{1,6})/g;

  while ((match = underRe.exec(masked)) !== null) {
    const [full, rawStart, rawEnd] = match;
    const startIdx = match.index;
    const endIdx = startIdx + full.length;
    underRe.lastIndex = startIdx + rawStart.length + 1;

    if (!isBounded(norm, startIdx, endIdx)) continue;

    const start = Number(rawStart);
    const end = Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || start >= end) continue;

    const rangeLen = end - start + 1;
    const atStart = norm.slice(0, startIdx).replace(/[\s\[(_\-.,]/g, '') === '';
    const isEndYear = end >= 1900 && end <= 2099;
    let exactCue = false;
    let nearCue = false;

    if (cueInfo?.valid) {
      const cc = cueInfo.cueCount;
      exactCue = (cueInfo.start === start && cueInfo.end === end) || rangeLen === cc;
      nearCue = Math.abs(rangeLen - cc) <= Math.max(10, cc * 0.35);
    }

    if (isEndYear && !nearCue) continue;
    if (!atStart && end < 20 && !nearCue) continue;

    const score = (exactCue ? 100 : 0) + (nearCue ? 50 : 0) + (atStart ? 20 : 0);
    candidates.push({
      score,
      index: startIdx,
      range: { start, end, index: startIdx, length: full.length }
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.score - b.score || a.index - b.index);
  return candidates[candidates.length - 1].range;
}

const TECH_MASKS = [
  /[\[(][0-9a-fA-F]{8}[\])]/gi,
  /\d{3,4}x\d{3,4}/gi,
  /\d{3,4}[pi]/gi,
  /[248]k/gi,
  /(?:x|h)\.?26[45]/gi,
  /\d{1,2}bit/gi,
  /\d{1,3}(?:\.\d+)?fps/gi,
  /av1/gi,
  /(?:ddp?|ac|mp|eac)[\s._-]*\d(?:\.\d)?/gi,
  /\d\.\d/g,
  /\d{4}-\d{1,2}-\d{1,2}/g,
  /\d{1,2}-\d{1,2}-\d{4}/g,
  /\d+(?:st|nd|rd|th)[\s._-]*(?:season|cour|part)/gi,
  /(?:season|s|cour)[\s._-]*\d{1,2}/gi,
  /(?:part|pt|vol(?:ume)?|ch(?:apter)?|disc|cd|ova|ona)[\s._-]*\d{1,3}/gi,
  /\d+(?:st|nd|rd|th)/gi,
  /v\d+/gi,
  /(?:19|20)\d{2}/g
];

function extractEpisode(text) {
  const norm = toAsciiDigits(text);

  const explicitRules = [
    {
      re: /(S\d{1,2}\s*E\d{1,4})(?:v\d+)?/gi,
      checkBounds: true,
      format: (m) => m[1].replace(/\s+/g, '').toUpperCase()
    },
    {
      re: /((?:ep(?:isode)?|e)[\s._-]*0*(\d{1,4}))(?:v\d+|end)?/gi,
      checkBounds: true,
      skip: (m) => /^e[\s._-]/i.test(m[1]) && Number(m[2]) >= 1900 && Number(m[2]) <= 2099,
      format: (m) => `E${Number(m[2])}`
    },
    {
      re: /(အပိုင်း[\s._-]*(\d{1,4}))/g,
      checkBounds: true,
      format: (m) => `E${Number(m[2])}`
    },
    {
      re: /(#[\s._-]*0*(\d{1,4}))/g,
      checkBounds: true,
      format: (m) => `E${Number(m[2])}`
    },
    {
      re: /(第\s*0*(\d{1,4})\s*[話集])/g,
      checkBounds: false,
      format: (m) => `E${Number(m[2])}`
    },
    {
      re: /(0*(\d{1,4})\s*[話集])/g,
      checkBounds: true,
      format: (m) => `E${Number(m[2])}`
    }
  ];

  for (const rule of explicitRules) {
    let match;
    while ((match = rule.re.exec(norm)) !== null) {
      if (rule.checkBounds && !isBounded(norm, match.index, match.index + match[0].length)) {
        continue;
      }
      if (rule.skip?.(match)) continue;
      return {
        episode: rule.format(match),
        index: match.index,
        length: match[1].length
      };
    }
  }

  let masked = norm;
  for (const mask of TECH_MASKS) {
    masked = maskBounded(mask, masked);
  }

  const bareRe = /(0*(\d{1,4}))(?:v\d+|end)?/gi;
  let lastBare = null;
  let match;

  while ((match = bareRe.exec(masked)) !== null) {
    if (!isBounded(masked, match.index, match.index + match[0].length)) continue;
    const num = Number(match[2]);
    if (num >= 0 && num <= 1999) {
      lastBare = {
        episode: `E${num}`,
        index: match.index,
        length: match[1].length
      };
    }
  }

  return lastBare || { episode: '?', index: -1, length: 0 };
}

function cleanSeriesName(raw) {
  let name = raw.replace(/_/g, ' ');
  if (!name.includes(' ') || (name.match(/\./g) || []).length >= 2) {
    name = name.replace(/\./g, ' ');
  }

  name = name
    .replace(/[\[(]\s*[0-9a-fA-F]{8}\s*[\])]/g, ' ')
    .replace(/\(\s*\d{3,4}[pi]\s*\)|\[\s*\d{3,4}[pi]\s*\]/gi, ' ')
    .replace(/(^|[\s._\-])\d{3,4}[pi](?=$|[\s._\-])/gi, '$1 ')
    .replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ')
    .replace(/^[\s\-–—_.,:;]+|[\s\-–—_.,:;]+$/g, '')
    .replace(/\s*-\s*-\s*/g, ' - ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return name || 'Untitled';
}

export function parseSrtContent(rawText) {
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  let timestampCount = 0;
  let cueNumberCount = 0;
  let minCue = Infinity;
  let maxCue = -Infinity;

  for (let i = 0; i < lines.length; i++) {
    if (!TIMESTAMP_RE.test(lines[i])) continue;
    timestampCount++;

    for (let j = i - 1; j >= 0 && j >= i - 2; j--) {
      const prev = lines[j].trim();
      if (!prev) continue;
      if (/^\d+$/.test(prev)) {
        const cueNum = Number(prev);
        if (cueNum >= 1) {
          cueNumberCount++;
          if (cueNum < minCue) minCue = cueNum;
          if (cueNum > maxCue) maxCue = cueNum;
        }
      }
      break;
    }
  }

  if (timestampCount === 0) {
    return { valid: false, error: 'No valid subtitle timestamps found.' };
  }

  if (cueNumberCount > 0) {
    return {
      valid: true,
      start: minCue,
      end: maxCue,
      total: calculateInclusiveLines(minCue, maxCue),
      cueCount: timestampCount
    };
  }

  return {
    valid: true,
    start: 1,
    end: timestampCount,
    total: timestampCount,
    cueCount: timestampCount
  };
}

export function parseSrtFile(fileName, content) {
  const rawStem = stripCopySuffix(fileName.replace(/\.srt$/i, ''));
  const cueInfo = parseSrtContent(content);

  const range = extractLineRange(rawStem, {
    allowReversed: false,
    allowUnderscore: true,
    cueInfo
  });
  const afterRange = range ? removeSpan(rawStem, range.index, range.length) : rawStem;
  const ep = extractEpisode(afterRange);
  const afterEpisode = ep.index >= 0 ? removeSpan(afterRange, ep.index, ep.length) : afterRange;
  const projectName = cleanSeriesName(afterEpisode);

  if (range) {
    return {
      valid: true,
      record: {
        project_name: projectName,
        episode: ep.episode,
        start_line: range.start,
        end_line: range.end,
        total_lines: calculateInclusiveLines(range.start, range.end),
        source: 'filename',
        file_name: fileName
      }
    };
  }

  if (!cueInfo.valid) {
    return { valid: false, error: `Could not read "${fileName}": ${cueInfo.error}` };
  }

  return {
    valid: true,
    record: {
      project_name: projectName,
      episode: ep.episode,
      start_line: cueInfo.start,
      end_line: cueInfo.end,
      total_lines: cueInfo.total,
      source: 'content',
      file_name: fileName
    }
  };
}

export function validateRecordFields({ projectName, episode, startLine, endLine }) {
  const cleanName = String(projectName || '').trim();
  const cleanEp = String(episode || '').trim() || '?';
  const start = Number(startLine);
  const end = Number(endLine);

  if (!cleanName) {
    return { valid: false, error: 'Series name cannot be empty.' };
  }
  if (!Number.isInteger(start) || start < 1 || !Number.isInteger(end) || end < 1) {
    return { valid: false, error: 'Start and end lines must be whole numbers (1 or more).' };
  }

  return {
    valid: true,
    record: {
      project_name: cleanName,
      episode: cleanEp,
      start_line: start,
      end_line: end,
      total_lines: calculateInclusiveLines(start, end)
    }
  };
}

export function parseBatchInput(rawInput, existingRecords) {
  const tokens = rawInput
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s && !/^subtitle records$/i.test(s) && !/^total\s*=/i.test(s));

  if (tokens.length === 0) {
    return { validRecords: [], errors: ['Enter at least one subtitle range (e.g. Tank Chair Ep7 1-52).'] };
  }

  const existingKeys = new Set(existingRecords.map(buildDuplicateKey));
  const batchKeys = new Set();
  const validRecords = [];
  const errors = [];
  let lastSeries = '';

  for (const token of tokens) {
    const cleanedToken = token.replace(/=\s*\d+\s*$/, '').trim();
    const range = extractLineRange(cleanedToken, { allowReversed: true, allowUnderscore: false });

    if (!range) {
      errors.push(`Invalid range: "${token}". Use format like "Tank Chair Ep7 1-52".`);
      continue;
    }

    const afterRange = removeSpan(cleanedToken, range.index, range.length);
    const ep = extractEpisode(afterRange);
    const afterEpisode = ep.index >= 0 ? removeSpan(afterRange, ep.index, ep.length) : afterRange;
    const rawSeries = cleanSeriesName(afterEpisode);

    const projectName = rawSeries !== 'Untitled' ? rawSeries : (lastSeries || 'Untitled');
    if (projectName !== 'Untitled') lastSeries = projectName;

    const record = {
      project_name: projectName,
      episode: ep.episode,
      start_line: range.start,
      end_line: range.end,
      total_lines: calculateInclusiveLines(range.start, range.end),
      source: 'manual',
      file_name: ''
    };

    const key = buildDuplicateKey(record);
    if (existingKeys.has(key) || batchKeys.has(key)) {
      errors.push(`Duplicate skipped: "${formatRecordLine(record)}".`);
      continue;
    }

    batchKeys.add(key);
    validRecords.push(record);
  }

  return { validRecords, errors };
}
