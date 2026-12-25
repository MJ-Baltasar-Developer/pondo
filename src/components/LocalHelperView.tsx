import { useEffect, useMemo, useState } from 'react';
import {
  answerMoneyQuestionOffline,
  askLocalOllama,
  checkLocalOllama,
  parseReceiptOrText
} from '../domain/localHelper';
import { formatDay } from '../domain/dates';
import { formatMinorUnits } from '../domain/money';
import type { LedgerSummary, ScheduledItem, Transaction } from '../domain/types';
import { IconBills, IconCheck, IconFood, IconMessage, IconSparkles, IconWallet } from './Icons';

interface Props {
  todayIso: string;
  summary: LedgerSummary;
  scheduledItems: readonly ScheduledItem[];
  transactions: readonly Transaction[];
  onAddParsedTransaction: (tx: Transaction) => void;
}

const QUICK_PROMPTS = [
  'How am I doing this month?',
  'How much is left for food?',
  'What bills are coming up?',
  'What did I spend the most on?'
];

export function LocalHelperView({
  todayIso,
  summary,
  scheduledItems,
  transactions,
  onAddParsedTransaction
}: Props) {
  // 1. Smart Text / Receipt Drop Box
  const [receiptText, setReceiptText] = useState('');
  const { parsed, problem } = useMemo(() => {
    try {
      return { parsed: parseReceiptOrText(receiptText, todayIso), problem: null };
    } catch (err) {
      return { parsed: null, problem: (err as Error).message };
    }
  }, [receiptText, todayIso]);

  // 2. Ask About My Money (Offline + Optional Local Ollama)
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[] | null>(null);
  const [selectedModel, setSelectedModel] = useState('');

  useEffect(() => {
    let active = true;
    checkLocalOllama().then((models) => {
      if (!active) return;
      setOllamaModels(models);
      if (models && models.length > 0) setSelectedModel(models[0]);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleSaveParsed() {
    if (!parsed) return;
    onAddParsedTransaction({
      id: crypto.randomUUID(),
      date: parsed.date,
      type: parsed.type,
      amountMinor: parsed.amountMinor,
      currency: 'PHP',
      envelopeId: parsed.envelopeId,
      account: parsed.account,
      merchant: parsed.merchant,
      createdAt: new Date().toISOString()
    });
    setReceiptText('');
  }

  function bucketName(id: string): string {
    return summary.envelopeRollups.find((r) => r.envelope.id === id)?.envelope.name ?? 'No bucket';
  }

  async function handleAsk(qText: string) {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setQuestion(trimmed);

    if (ollamaModels && selectedModel) {
      setLoadingAi(true);
      try {
        const aiReply = await askLocalOllama(selectedModel, trimmed, summary);
        setAnswer(aiReply);
        setLoadingAi(false);
        return;
      } catch {
        // Gracefully fall back to instant offline engine
      }
      setLoadingAi(false);
    }

    setAnswer(answerMoneyQuestionOffline(trimmed, summary, scheduledItems, transactions));
  }

  return (
    <div className="insights-grid">
      {/* Card 1: Type or Paste Receipt Text -> Instant Entry */}
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="inline-icon-text"><IconSparkles size={18} /> Type it like a text</h2>
            <p className="card-sub">Paste a GCash text message or type a sentence, and Pondo fills in the entry</p>
          </div>
        </div>

        <label className="field">
          <span>Your text</span>
          <textarea
            className="csv-textarea"
            rows={3}
            placeholder='Try: "Paid Meralco 3,250.50 via GCash" or "Jollibee lunch 245 Maya"'
            value={receiptText}
            onChange={(e) => setReceiptText(e.target.value)}
          />
        </label>

        <div className="preset-pills">
          <button
            type="button"
            className="pill-btn inline-icon-btn"
            onClick={() => setReceiptText('Paid Meralco 3,250.50 via GCash')}
          >
            <IconBills size={14} /> Sample bill
          </button>
          <button
            type="button"
            className="pill-btn inline-icon-btn"
            onClick={() => setReceiptText('Jollibee family lunch 680 Maya')}
          >
            <IconFood size={14} /> Sample food
          </button>
          <button
            type="button"
            className="pill-btn inline-icon-btn"
            onClick={() => setReceiptText('Received 15,000 freelance payout BPI')}
          >
            <IconWallet size={14} /> Sample money in
          </button>
        </div>

        {parsed ? (
          <div className="parsed-preview">
            <div className="parsed-row">
              <strong>{parsed.merchant}</strong>
              <span className={`mono ${parsed.type === 'income' ? 'txt-green' : 'txt-coral'}`}>
                {parsed.type === 'income' ? '+' : '−'}
                {formatMinorUnits(parsed.amountMinor, 'PHP')}
              </span>
            </div>
            <div className="tx-tags">
              <span>{formatDay(parsed.date)}</span>
              <span>&bull;</span>
              <span className="wallet-chip">{parsed.account}</span>
              <span>&bull;</span>
              <span>{parsed.type === 'income' ? 'Money in' : `Bucket: ${bucketName(parsed.envelopeId)}`}</span>
            </div>
            <button type="button" className="btn-cta full inline-icon-btn" style={{ justifyContent: 'center' }} onClick={handleSaveParsed}>
              <IconCheck size={15} /> Add entry
            </button>
          </div>
        ) : problem ? (
          <p className="error-banner" role="alert">{problem}</p>
        ) : (
          <p className="viz-story">Type an amount and a note to see the entry here first.</p>
        )}
      </section>

      {/* Card 2: Friendly Money Helper (Offline + Optional Local Ollama) */}
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="inline-icon-text"><IconMessage size={18} /> Ask about your money</h2>
            <p className="card-sub">Questions and answers stay on this device</p>
          </div>
          <span className={`story-pill ${ollamaModels ? 'green' : 'blue'}`}>
            {ollamaModels ? 'Local AI ready' : 'Works offline'}
          </span>
        </div>

        {ollamaModels && ollamaModels.length > 0 && (
          <label className="pill-control">
            <span>Model:</span>
            <select value={selectedModel} onChange={(e) => setSelectedModel(e.target.value)}>
              {ollamaModels.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </label>
        )}

        <div className="preset-pills">
          {QUICK_PROMPTS.map((p) => (
            <button key={p} type="button" className="pill-btn" onClick={() => void handleAsk(p)}>
              {p}
            </button>
          ))}
        </div>

        <form
          className="ask-row"
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk(question);
          }}
        >
          <label className="field grow">
            <span>Your question</span>
            <input
              type="text"
              className="input-pill"
              placeholder="e.g., How much is left for food?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
          <button type="submit" className="btn-cta sm" disabled={loadingAi}>
            {loadingAi ? '...' : 'Ask'}
          </button>
        </form>

        {answer && (
          <div className="helper-answer">
            <span className="helper-avatar"><IconSparkles size={18} /></span>
            <p>{answer}</p>
          </div>
        )}
      </section>
    </div>
  );
}
