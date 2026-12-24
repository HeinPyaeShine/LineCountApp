const TIMESTAMP_RE = /^\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}/;
const MYANMAR_DIGITS = '၀၁၂၃၄၅၆၇၈၉';

export function calculateInclusiveLines(start, end) {
  return Math.abs(end - start) + 1;
}

export function buildDuplicateKey(rec) {
  const name = (rec.project_name || '').trim().toLowerCase();
  const ep = (rec.episode || 'E?').trim().toLowerCase();
  return `${name}|${ep}|${rec.start_line}|${rec.end_line}`;
}

export function formatRecordLine(rec) {
  const ep = (rec.episode || '').trim() || 'E?';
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

function removeSpan(text, index, length) {
  if (index < 0 || length <= 0) return text;
  return `${text.slice(0, index)} ${text.slice(index + length)}`;
}

function extractLineRange(text) {
  const masked = text
    .replace(/\b\d{4}-\d{1,2}-\d{1,2}\b/g, (m) => ' '.repeat(m.length))
    .replace(/\b\d{1,2}-\d{1,2}-\d{4}\b/g, (m) => ' '.repeat(m.length));

  const re = /(?:^|[\s._\-(\[])(\d{1,6}\s*[-–—~]\s*\d{1,6})(?=$|[\s._\-.)\]])/g;
  let match;
  let last = null;

  while ((match = re.exec(masked)) !== null) {
    const token = match[1];
    const [rawStart, rawEnd] = token.split(/\s*[-–—~]\s*/);
    const start = Number(rawStart);
    const end = Number(rawEnd);

    if (Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= 1) {
      const offset = match[0].indexOf(token);
      last = { start, end, index: match.index + offset, length: token.length };
    }
    re.lastIndex = Math.max(re.lastIndex, match.index + match[0].length);
  }

  return last;
}

function extractEpisode(text) {
  const patterns = [
    {
      re: /(?:^|[\s._\-(\[])(S\d{1,2}\s*E\d{1,4})(?=$|[\s._\-)\]])/i,
      format: (raw) => raw.replace(/\s+/g, '').toUpperCase()
    },
    {
      re: /(?:^|[\s._\-(\[])((?:ep(?:isode)?|e)[\s._-]*0*(\d{1,4}))(?=$|[\s._\-)\]])/i,
      format: (_, num) => `E${Number(num)}`
    },
    {
      re: /(?:^|[\s._\-(\[])(အပိုင်း[\s._-]*([0-9၀-၉]{1,4}))(?=$|[\s._\-)\]])/u,
      format: (_, num) => `E${Number(toAsciiDigits(num))}`
    }
  ];

  for (const { re, format } of patterns) {
    const match = text.match(re);
    if (!match) continue;
    const token = match[1];
    const offset = match[0].indexOf(token);
    return {
      episode: format(token, match[2]),
      index: match.index + offset,
      length: token.length
    };
  }

  return { episode: 'E?', index: -1, length: 0 };
}

function cleanSeriesName(raw) {
  let name = raw.replace(/_/g, ' ');
  if (!name.includes(' ') || (name.match(/\./g) || []).length >= 2) {
    name = name.replace(/\./g, ' ');
  }

  name = name
    .replace(/\(\s*\)/g, ' ')
    .replace(/\[\s*\]/g, ' ')
    .replace(/\{\s*\}/g, ' ')
    .replace(/^[\s\-–—_.,:;()[\]]+|[\s\-–—_.,:;()[\]]+$/g, '')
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
  const rawStem = fileName.replace(/\.srt$/i, '');
  const withoutCopySuffix = rawStem.replace(/(\s*\(\d+\)|\s*-\s*copy)$/i, '');

  const range = extractLineRange(withoutCopySuffix);
  const afterRange = range ? removeSpan(withoutCopySuffix, range.index, range.length) : withoutCopySuffix;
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

  const parsedContent = parseSrtContent(content);
  if (!parsedContent.valid) {
    return { valid: false, error: `Could not read "${fileName}": ${parsedContent.error}` };
  }

  return {
    valid: true,
    record: {
      project_name: projectName,
      episode: ep.episode,
      start_line: parsedContent.start,
      end_line: parsedContent.end,
      total_lines: parsedContent.total,
      source: 'content',
      file_name: fileName
    }
  };
}

export function validateRecordFields({ projectName, episode, startLine, endLine }) {
  const cleanName = String(projectName || '').trim();
  const cleanEp = String(episode || '').trim() || 'E?';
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
    const range = extractLineRange(cleanedToken);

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
