import React from 'react';
import { tokens } from '@tlu-b1/ui';

export function parseSignNoticePrompt(prompt) {
  const cleaned = String(prompt ?? '').replace(/^\[[^\]]+\]\s*/, '').trim();
  const parts = cleaned.split(/\n---\nQUESTION:\s*/i);
  const mainText = (parts[0] || '').trim();
  const questionStem = (parts[1] || '').trim();

  const lines = mainText.split('\n');
  const firstLine = (lines[0] || '').trim();
  const rest = lines.slice(1).join('\n').trim();

  if (rest && /:$/.test(firstLine)) {
    const header = firstLine.replace(/:$/, '').trim();
    const isMessage = /EMAIL|MESSAGE|NOTE/i.test(header);
    return { header, body: rest, questionStem, variant: isMessage ? 'message' : 'sign' };
  }

  return { header: 'BIỂN BÁO / THÔNG BÁO', body: mainText, questionStem, variant: 'sign' };
}

export default function SignNoticeCard({ prompt }) {
  const signCard = parseSignNoticePrompt(prompt);

  return (
    <>
      <div
        className={`ep-sign-card ep-sign-card--${signCard.variant}`}
        style={{ marginBottom: signCard.questionStem ? '10px' : '14px' }}
      >
        <div className="ep-sign-card-header">{signCard.header}</div>
        <div className="ep-sign-card-body">{signCard.body}</div>
      </div>
      {signCard.questionStem && (
        <div
          style={{
            fontWeight: tokens.typography.weights.bold,
            color: tokens.colors.text,
            marginBottom: '10px',
            fontSize: '0.95rem',
          }}
        >
          {signCard.questionStem}
        </div>
      )}
    </>
  );
}
