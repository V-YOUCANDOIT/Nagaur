import { GoogleGenAI } from '@google/genai';

const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err: any = new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable Gemini features.'
    );
    err.status = 400;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeGeminiError(err: any): { status: number; message: string } {
  const rawMsg = String(err?.message || err || 'Gemini API request failed');
  const statusCode = Number(err?.status || err?.code) || 500;

  if (statusCode === 403 || /PERMISSION_DENIED/i.test(rawMsg)) {
    return {
      status: 403,
      message: 'Gemini API permission denied. Check your API key in Settings > Secrets.',
    };
  }
  if (statusCode === 400 && /API_KEY_INVALID|not configured/i.test(rawMsg)) {
    return {
      status: 400,
      message: 'Gemini API key is missing or invalid. Check Settings > Secrets.',
    };
  }
  if (statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMsg)) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Wait briefly or review your billing tier in Settings > Secrets.',
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: rawMsg,
  };
}

export interface CampaignIdea {
  title: string;
  priority: 'Urgent' | 'High' | 'Medium';
  target_area: string;
  target_segment: string;
  channel: string;
  action_steps: string[];
  hindi_slogan: string;
  estimated_impact: string;
}

export interface CampaignIdeasContext {
  scopeLabel: string;
  goal: string;
  language: 'english' | 'hindi' | 'bilingual';
  stats: {
    totalBooths: number;
    totalElectors: number;
    totalHouseholds: number;
    weakBooths: { booth_number: number; name: string; historical_turnout: number; vacant_pannas: number }[];
    pendingLabharthi: number;
    openGrievances: { category: string; count: number }[];
    youthCount: number;
    bhordaSections: string[];
    topLeadTypes: { lead_type: string; count: number }[];
  };
}

export async function generateCampaignIdeasWithGemini(
  ctx: CampaignIdeasContext
): Promise<{ model: string; summary: string; ideas: CampaignIdea[] }> {
  const ai = getGeminiClient();

  const langRule =
    ctx.language === 'hindi'
      ? 'Write all titles, action_steps, target_segment, channel, estimated_impact, and summary in clear, natural Hindi (Devanagari script).'
      : ctx.language === 'bilingual'
      ? 'Write summary and explanations primarily in clear English, with natural Hindi terms/mohalla names and a crisp Hindi campaign slogan for each idea.'
      : 'Write summary and action steps in clear, concise English. Still provide a punchy Hindi (Devanagari) slogan in hindi_slogan.';

  const systemInstruction = `You are a practical Indian grassroots election campaign strategist advising local booth committees in Rajasthan (Nagaur / Amloda and Ahore / Bhorda Booth #8 in Jalore).
Generate 5 concrete, respectful, lawful, hyper-local campaign ideas strictly grounded in the provided SQLite statistics. Focus on booth organization, Panna Pramukh outreach, voter turnout, welfare scheme (Labharthi) follow-up, civic grievance resolution, and youth/women participation.
Avoid hate speech, caste stereotyping, or illegal inducements.
${langRule}
Keep each idea actionable over the next 7–14 days.`;

  const prompt = `Campaign Focus Scope: ${ctx.scopeLabel}
Primary Goal: ${ctx.goal || 'Boost booth turnout, close vacant Panna coverage, resolve pending grievances, and improve household outreach.'}

Grounded SQLite Data:
- Booths tracked: ${ctx.stats.totalBooths}
- Registered electors (sum of rolls): ${ctx.stats.totalElectors}
- Mapped household/section pins: ${ctx.stats.totalHouseholds}
- Weak/Watchlist booths: ${JSON.stringify(ctx.stats.weakBooths)}
- Pending/unverified Labharthi beneficiaries: ${ctx.stats.pendingLabharthi}
- Open citizen grievances by category: ${JSON.stringify(ctx.stats.openGrievances)}
- First-time/Youth electors (18–26 in directory): ${ctx.stats.youthCount}
- Bhorda Booth #8 (141-Ahore, Jalore) real sections/mohallas: ${ctx.stats.bhordaSections.join('; ')}
- Active local lead queue breakdown: ${JSON.stringify(ctx.stats.topLeadTypes)}

Return a JSON object matching the schema with a concise 2-sentence strategy summary and exactly 5 ranked campaign ideas.`;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction: systemInstruction,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string', description: '2-sentence local campaign strategy overview.' },
            ideas: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Short punchy campaign idea title.' },
                  priority: { type: 'string', enum: ['Urgent', 'High', 'Medium'] },
                  target_area: { type: 'string', description: 'Specific booth number(s) or mohalla/section name.' },
                  target_segment: { type: 'string', description: 'Voter segment (e.g. Women, First-time youth, Labharthi, Farmers).' },
                  channel: { type: 'string', description: 'Primary field channel (e.g. Door-to-door Panna drive, Chaupal Sabha, WhatsApp slip).' },
                  action_steps: {
                    type: 'array',
                    items: { type: 'string' },
                    description: '3 concrete execution steps.',
                  },
                  hindi_slogan: { type: 'string', description: 'Short motivating Hindi slogan in Devanagari.' },
                  estimated_impact: { type: 'string', description: 'Expected realistic booth outcome.' },
                },
                required: [
                  'title',
                  'priority',
                  'target_area',
                  'target_segment',
                  'channel',
                  'action_steps',
                  'hindi_slogan',
                  'estimated_impact',
                ],
              },
            },
          },
          required: ['summary', 'ideas'],
        },
      },
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      throw new Error('Gemini returned an empty response.');
    }
    const parsed = JSON.parse(jsonText);
    return {
      model: MODEL_NAME,
      summary: String(parsed.summary || ''),
      ideas: Array.isArray(parsed.ideas) ? parsed.ideas : [],
    };
  } catch (err: any) {
    const normalized = normalizeGeminiError(err);
    const out: any = new Error(normalized.message);
    out.status = normalized.status;
    throw out;
  }
}

export interface GeminiExtractedVoter {
  serial_no: number;
  epic_no: string;
  full_name: string;
  guardian_name: string;
  house_no: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  mohalla: string;
}

export interface GeminiRollExtractionResult {
  metadata: {
    constituency: string;
    booth_number: number | null;
    polling_station: string;
    mohalla: string;
    sections: string[];
    total_electors_reported: number | null;
  };
  voters: GeminiExtractedVoter[];
  note: string;
}

export async function extractEciRollWithGemini(
  pdfBuffer: Buffer,
  filename: string,
  sectionHint?: string
): Promise<GeminiRollExtractionResult> {
  const ai = getGeminiClient();

  const systemInstruction = `You are an accurate OCR parser for scanned Election Commission of India (CEO Rajasthan) Hindi electoral roll PDFs.
Read the document carefully. Extract ONLY genuine information printed inside the PDF — never invent or guess fake voter entries.
Return clean Unicode Devanagari (or exact printed alphanumeric codes for EPIC numbers and House Numbers).
If the PDF is very long, prioritize extracting the cover/metadata, the full list of sections (अनुभाग), and up to 45 clearly legible voter cards (starting from the beginning or the requested section hint). Mention clearly in "note" if the roll had additional pages not included in this batch.`;

  const userPrompt = `Parse this ECI / CEO Rajasthan electoral roll PDF (${filename}).
${sectionHint ? `Focus voter extraction on section/mohalla: "${sectionHint}".` : 'Extract metadata, all section/mohalla names, and clearly legible voter cards from the first voter pages and any supplement page.'}
For each voter card include: serial_no (integer), epic_no (e.g. RJ/22/... or RFP1234567), full_name, guardian_name (father/husband/mother), house_no, age (integer 18–115), gender ("Male", "Female", or "Other"), and mohalla (section name).`;

  try {
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      store: false,
      system_instruction: systemInstruction,
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: pdfBuffer.toString('base64'),
        },
        {
          type: 'text',
          text: userPrompt,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            metadata: {
              type: 'object',
              properties: {
                constituency: { type: 'string' },
                booth_number: { type: 'integer' },
                polling_station: { type: 'string' },
                mohalla: { type: 'string' },
                sections: { type: 'array', items: { type: 'string' } },
                total_electors_reported: { type: 'integer' },
              },
              required: ['constituency', 'polling_station', 'mohalla', 'sections'],
            },
            voters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  serial_no: { type: 'integer' },
                  epic_no: { type: 'string' },
                  full_name: { type: 'string' },
                  guardian_name: { type: 'string' },
                  house_no: { type: 'string' },
                  age: { type: 'integer' },
                  gender: { type: 'string', enum: ['Male', 'Female', 'Other'] },
                  mohalla: { type: 'string' },
                },
                required: ['serial_no', 'epic_no', 'full_name', 'house_no', 'age', 'gender', 'mohalla'],
              },
            },
            note: { type: 'string' },
          },
          required: ['metadata', 'voters', 'note'],
        },
      },
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      throw new Error('Gemini returned an empty extraction response.');
    }
    const parsed = JSON.parse(jsonText);
    return {
      metadata: {
        constituency: String(parsed.metadata?.constituency || 'Rajasthan Assembly Constituency'),
        booth_number: Number.isFinite(Number(parsed.metadata?.booth_number)) ? Number(parsed.metadata.booth_number) : null,
        polling_station: String(parsed.metadata?.polling_station || ''),
        mohalla: String(parsed.metadata?.mohalla || ''),
        sections: Array.isArray(parsed.metadata?.sections) ? parsed.metadata.sections.map(String) : [],
        total_electors_reported: Number.isFinite(Number(parsed.metadata?.total_electors_reported))
          ? Number(parsed.metadata.total_electors_reported)
          : null,
      },
      voters: Array.isArray(parsed.voters) ? parsed.voters : [],
      note: String(parsed.note || ''),
    };
  } catch (err: any) {
    const normalized = normalizeGeminiError(err);
    const out: any = new Error(normalized.message);
    out.status = normalized.status;
    throw out;
  }
}
