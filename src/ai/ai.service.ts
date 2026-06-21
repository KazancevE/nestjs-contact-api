import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

export interface AiAnalysisResult {
  sentiment: 'positive' | 'neutral' | 'negative';
  requestType: 'consultation' | 'job_offer' | 'collaboration' | 'spam' | 'other';
  suggestedReply: string;
  aiProvider: 'openai' | 'anthropic' | 'fallback';
}

const FALLBACK_REPLY =
  'Спасибо за обращение! Мы получили ваше сообщение и ответим вам в ближайшее время.';

/**
 * Wraps calls to an external AI provider (OpenAI or Anthropic) to analyze
 * the sentiment/type of an incoming contact message and draft a short
 * auto-reply. If the provider is unavailable, misconfigured, or errors out,
 * the service falls back to simple heuristics so the contact flow never
 * breaks because of AI ("graceful fallback").
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly provider = (process.env.AI_PROVIDER || 'none').toLowerCase();

  async analyzeComment(comment: string, name: string): Promise<AiAnalysisResult> {
    try {
      if (this.provider === 'openai' && process.env.OPENAI_API_KEY) {
        return await this.callOpenAi(comment, name);
      }
      if (this.provider === 'anthropic' && process.env.ANTHROPIC_API_KEY) {
        return await this.callAnthropic(comment, name);
      }
      this.logger.warn(
        `AI provider "${this.provider}" not configured or no API key set — using fallback heuristics.`,
      );
      return this.heuristicFallback(comment);
    } catch (error: any) {
      this.logger.error(
        `AI call failed, falling back to heuristics: ${error.message}`,
      );
      return this.heuristicFallback(comment);
    }
  }

  private buildPrompt(comment: string, name: string) {
    return `You are an assistant for a developer's landing page contact form.
Analyze the following message from a potential client named "${name}".

Message: """${comment}"""

Respond ONLY with strict JSON, no markdown, no commentary, in this exact shape:
{
  "sentiment": "positive" | "neutral" | "negative",
  "requestType": "consultation" | "job_offer" | "collaboration" | "spam" | "other",
  "suggestedReply": "a short, friendly 1-3 sentence reply in the same language as the message"
}`;
  }

  private async callOpenAi(comment: string, name: string): Promise<AiAnalysisResult> {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const response = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model,
        messages: [
          { role: 'system', content: 'You are a precise JSON-only API.' },
          { role: 'user', content: this.buildPrompt(comment, name) },
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' },
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      },
    );

    const content = response.data.choices[0].message.content;
    const parsed = JSON.parse(content);
    return { ...parsed, aiProvider: 'openai' };
  }

  private async callAnthropic(comment: string, name: string): Promise<AiAnalysisResult> {
    const model =
      process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-20241022';
    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model,
        max_tokens: 300,
        messages: [{ role: 'user', content: this.buildPrompt(comment, name) }],
      },
      {
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      },
    );

    const text = response.data.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : text);
    return { ...parsed, aiProvider: 'anthropic' };
  }

  /**
   * Very simple keyword-based heuristic used when no AI provider is
   * configured/reachable, so the contact form never fails because of AI.
   */
  private heuristicFallback(comment: string): AiAnalysisResult {
    const lower = comment.toLowerCase();
    const negativeWords = ['плохо', 'ужас', 'разочарован', 'bad', 'terrible', 'awful'];
    const positiveWords = ['отлично', 'супер', 'спасибо', 'great', 'awesome', 'love'];
    const jobWords = ['вакансия', 'job', 'hire', 'employ', 'оффер'];
    const collabWords = ['сотрудничество', 'partner', 'collaboration', 'co-found'];
    const spamWords = ['casino', 'crypto airdrop', 'viagra', 'click here'];

    let sentiment: AiAnalysisResult['sentiment'] = 'neutral';
    if (positiveWords.some((w) => lower.includes(w))) sentiment = 'positive';
    if (negativeWords.some((w) => lower.includes(w))) sentiment = 'negative';

    let requestType: AiAnalysisResult['requestType'] = 'consultation';
    if (jobWords.some((w) => lower.includes(w))) requestType = 'job_offer';
    else if (collabWords.some((w) => lower.includes(w))) requestType = 'collaboration';
    else if (spamWords.some((w) => lower.includes(w))) requestType = 'spam';

    return {
      sentiment,
      requestType,
      suggestedReply: FALLBACK_REPLY,
      aiProvider: 'fallback',
    };
  }
}
