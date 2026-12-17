import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai/readiness-brief', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, assessment, runway } = req.body;
      const prompt = `Evaluate this startup's investor readiness using ONLY the provided verified and recorded attributes. Never invent external financials or metrics.

Startup: ${JSON.stringify(startup)}
Latest Readiness Assessment: ${JSON.stringify(assessment)}
Runway Snapshot: ${JSON.stringify(runway)}

Provide a concise investor-readiness brief with:
1. executiveSummary (2-3 sentences)
2. strengths (array of 2-3 specific strengths citing provided evidence)
3. criticalGaps (array of 2-3 actionable remediation items before investor outreach)
4. recommendedNextStep (1 concrete action for the programme manager)`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional venture readiness analyst at an incubator. Ground every claim strictly in the JSON evidence provided. Distinguish verified facts from gaps. Keep responses crisp, direct, and executive-ready.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              criticalGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedNextStep: { type: Type.STRING },
            },
            required: ['executiveSummary', 'strengths', 'criticalGaps', 'recommendedNextStep'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate readiness brief.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/readiness-assessment', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, documents, runway, weights } = req.body;
      const prompt = `Perform a rigorous 6-criteria Startup Readiness Passport assessment using ONLY the stored startup fields, documents, and runway snapshot provided below.

CRITICAL RULES:
- Never assume missing information is positive.
- If a field is blank, zero, or lacks supporting documents (e.g. missing website, missing financial model, missing cap table, unverified traction, short cash runway), penalise that criterion conservatively and list the exact missing evidence.
- Distinguish verified facts from unverified claims.

Stored Startup Record: ${JSON.stringify(startup)}
Linked Documents: ${JSON.stringify(documents)}
Runway Snapshot: ${JSON.stringify(runway)}
Configured Criterion Weights: ${JSON.stringify(weights)}

Evaluate each of the 6 criteria keys exactly:
- teamStrength
- productTechnology
- marketValidation
- businessModelTraction
- financialReadiness
- fundraisingReadiness

For each criterion return: key, score (0-100), aiObservations (1-2 factual sentences), missingDocuments (array of specific missing evidence items), and suggestedTask (1 concrete remediation task string).
Also return: strengths (array), weaknesses (array), recommendedActions (array), and missingEvidenceFlags (array).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional venture readiness evaluator. You strictly ground scores in stored evidence, penalise unverified claims and missing fields, and never assume missing data is positive.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              criteriaResults: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    key: { type: Type.STRING },
                    score: { type: Type.INTEGER },
                    aiObservations: { type: Type.STRING },
                    missingDocuments: { type: Type.ARRAY, items: { type: Type.STRING } },
                    suggestedTask: { type: Type.STRING },
                  },
                  required: ['key', 'score', 'aiObservations', 'missingDocuments', 'suggestedTask'],
                },
              },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingEvidenceFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['criteriaResults', 'strengths', 'weaknesses', 'recommendedActions', 'missingEvidenceFlags'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate AI readiness assessment.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/match-analysis', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, assessment, investor, mandate, deterministicResult } = req.body;
      const prompt = `Explain this startup-investor match and suggest concrete next actions using ONLY the provided records and deterministic scoring breakdown.

CRITICAL RULES:
- Never change, override, or recompute the deterministic compatibility score (${deterministicResult?.fitScore ?? 'N/A'}/100).
- Never invent traction, revenue, portfolio deals, or investor commitments not present in the JSON.
- Explicitly note any missing information or mismatches flagged in the deterministic result.

Deterministic Match Breakdown: ${JSON.stringify(deterministicResult)}
Startup: ${JSON.stringify(startup)}
Readiness Assessment: ${JSON.stringify(assessment)}
Investor: ${JSON.stringify(investor)}
Investment Mandate: ${JSON.stringify(mandate)}

Return:
- explanation: 2-3 crisp institutional sentences explaining why the deterministic score is ${deterministicResult?.fitScore ?? 'N/A'}/100, citing strengths and gaps.
- suggestedNextActions: array of 2-3 specific next steps for the programme manager before or during an introduction.
- evidenceRefs: array of 2-4 factual field citations from the input records.
- risks: array of 1-3 risks or missing data items to resolve before requesting human approval.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a capital mobilisation analyst explaining deterministic investor-startup match scores. You never fabricate facts or alter deterministic numbers. Every introduction requires human approval.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              explanation: { type: Type.STRING },
              suggestedNextActions: { type: Type.ARRAY, items: { type: Type.STRING } },
              evidenceRefs: { type: Type.ARRAY, items: { type: Type.STRING } },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['explanation', 'suggestedNextActions', 'evidenceRefs', 'risks'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        fitScore: deterministicResult?.fitScore ?? 0,
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate match analysis.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/followup-draft', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, investor, contact, introduction, alertType, followUps } = req.body;
      const prompt = `Draft a concise, polite follow-up email for an incubator programme manager to review before sending externally. Ground every detail ONLY in the provided records.

Alert Reason: ${alertType}
Startup: ${JSON.stringify(startup)}
Investor: ${JSON.stringify(investor)}
Investor Contact: ${JSON.stringify(contact)}
Introduction Record: ${JSON.stringify(introduction)}
Recent Follow-Up Activities: ${JSON.stringify(followUps)}

Provide subjectLine and bodyText (under 140 words, crisp institutional tone, clear next step or scheduling prompt, never pushy).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You draft follow-up emails for incubator programme managers reviewing active investor introductions. Never invent metrics or commitments. All drafts require human review prior to sending.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectLine: { type: Type.STRING },
              bodyText: { type: Type.STRING },
            },
            required: ['subjectLine', 'bodyText'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to draft follow-up email.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/intro-draft', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, investor, contact, match } = req.body;
      const prompt = `Draft a concise, double-opt-in warm introduction email from a programme manager to an investor contact. Use ONLY verified facts from the provided records.

Startup: ${JSON.stringify(startup)}
Investor: ${JSON.stringify(investor)}
Recipient Contact: ${JSON.stringify(contact)}
Match Rationale & Evidence: ${JSON.stringify(match)}

Provide subjectLine and bodyText (under 150 words, professional institutional tone, clear opt-in request).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You draft warm investor introductions for incubator programme managers. Never exaggerate metrics or fabricate traction. Keep drafts concise and factual.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subjectLine: { type: Type.STRING },
              bodyText: { type: Type.STRING },
            },
            required: ['subjectLine', 'bodyText'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to draft introduction.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/impact-summary', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { organisation, quarterLabel, metrics } = req.body;
      const prompt = `Write an executive quarterly impact narrative for an incubator board report using strictly the provided metrics. Clearly note that illustrative figures apply if flagged in the data.

Organisation: ${JSON.stringify(organisation)}
Period: ${quarterLabel}
Verified Metrics: ${JSON.stringify(metrics)}

Return headlineSummary (2 sentences), keyHighlights (3 bullet strings), and strategicFocusNextQuarter (1-2 sentences).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an impact intelligence analyst preparing board-level capital mobilisation and ecosystem reports. Cite only provided numbers.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headlineSummary: { type: Type.STRING },
              keyHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              strategicFocusNextQuarter: { type: Type.STRING },
            },
            required: ['headlineSummary', 'keyHighlights', 'strategicFocusNextQuarter'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate impact summary.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/runway-risk', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const { startup, runwaySnapshot, alerts, fundingRecords, thresholds } = req.body;
      const prompt = `Analyse the funding and cash runway risk for this startup strictly from the stored records provided below.

CRITICAL RULES:
- Cite ONLY the stored financial figures, dates, funding records, and alerts below.
- Never invent financial projections, future revenue growth, or unrecorded term sheets.
- Clearly distinguish verified funding commitments/receipts from unverified or pipeline (Requested / Under Discussion) opportunities.
- If net burn is zero or negative (cash-flow positive), acknowledge that cash exhaustion runway is N/A.

Startup Record: ${JSON.stringify(startup)}
Latest Runway Snapshot: ${JSON.stringify(runwaySnapshot)}
Configured Risk Thresholds (Months): ${JSON.stringify(thresholds)}
Active Alerts: ${JSON.stringify(alerts)}
Startup Funding Ledger Records: ${JSON.stringify(fundingRecords)}

Return structured JSON with:
- riskSummary: 2-3 factual sentences explaining the startup's current runway, burn drivers, and milestone exposure.
- keyRiskDrivers: array of 2-4 specific risk observations grounded in stored dates/amounts.
- recommendedActions: array of 2-4 concrete actions for the programme manager and founders.
- verificationCaveat: 1 short sentence noting which figures are verified vs estimates/pipeline.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an institutional venture portfolio risk officer. Ground every statement strictly in the stored JSON records. Never fabricate projections or convert estimates into verified facts.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskSummary: { type: Type.STRING },
              keyRiskDrivers: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommendedActions: { type: Type.ARRAY, items: { type: Type.STRING } },
              verificationCaveat: { type: Type.STRING },
            },
            required: ['riskSummary', 'keyRiskDrivers', 'recommendedActions', 'verificationCaveat'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate runway risk analysis.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/executive-report', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'AI service unavailable: GEMINI_API_KEY is not configured in server secrets.',
        });
        return;
      }

      const {
        organisation,
        periodLabel,
        displayCurrency,
        calculatedMetrics,
        readinessSummary,
        riskSummary,
        attributionSummary,
        passSummary,
        alertsSummary,
      } = req.body;

      const prompt = `Draft the 10-section institutional quarterly executive report for an incubation centre CEO, investment committee, and institutional funders.

CRITICAL DATA INTEGRITY RULES:
- Use ONLY the pre-calculated database figures provided below. NEVER recalculate, round inconsistently, or invent any KPI numbers.
- State clearly when figures represent verified Committed/Received QAR capital vs Requested/Under Discussion pipeline opportunities.
- Note any unconverted foreign currency records or illustrative demo context honestly if present.
- Keep each section concise, formal, analytical, and free of hype (2-4 sentences per narrative field).

Organisation: ${JSON.stringify(organisation)}
Reporting Period: ${periodLabel}
Display Currency: ${displayCurrency}
Database-Calculated 13 Impact KPIs & Funnel: ${JSON.stringify(calculatedMetrics)}
Readiness Cohort Summary: ${JSON.stringify(readinessSummary)}
Funding & Cliff Risk Summary: ${JSON.stringify(riskSummary)}
Capital Attribution Summary: ${JSON.stringify(attributionSummary)}
Investor Pass & Coaching Summary: ${JSON.stringify(passSummary)}
Active Alerts: ${JSON.stringify(alertsSummary)}

Return JSON containing these exact 10 fields:
1. executiveSummary
2. ecosystemOverview
3. startupReadinessAnalysis
4. investorEngagement
5. introductionPerformance
6. fundingOutcomes
7. capitalMobilised
8. fundingRisks
9. challengesAndLessons
10. nextQuarterRecommendations (array of 3-5 concrete, prioritised action items)`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a Chief Operating Analyst at an institutional startup incubator preparing an investment-committee and board impact report. Cite only verified and provided figures, clearly separate confirmed capital from pipeline, and never invent projections.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: { type: Type.STRING },
              ecosystemOverview: { type: Type.STRING },
              startupReadinessAnalysis: { type: Type.STRING },
              investorEngagement: { type: Type.STRING },
              introductionPerformance: { type: Type.STRING },
              fundingOutcomes: { type: Type.STRING },
              capitalMobilised: { type: Type.STRING },
              fundingRisks: { type: Type.STRING },
              challengesAndLessons: { type: Type.STRING },
              nextQuarterRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'executiveSummary',
              'ecosystemOverview',
              'startupReadinessAnalysis',
              'investorEngagement',
              'introductionPerformance',
              'fundingOutcomes',
              'capitalMobilised',
              'fundingRisks',
              'challengesAndLessons',
              'nextQuarterRecommendations',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({
        generatedAt: new Date().toISOString(),
        model: 'gemini-4-hydrogen',
        origin: 'ai_suggested',
        ...parsed,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to generate executive report narrative.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BridgeQ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BridgeQ server:', err);
  process.exit(1);
});
