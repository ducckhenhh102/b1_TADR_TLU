import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MockExamRunner from '../pages/MockExamRunner.jsx';
import MockExamResult from '../pages/MockExamResult.jsx';

function mockFetchJson(payload, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(payload),
    text: () => Promise.resolve(JSON.stringify(payload)),
  });
}

function buildListeningStartPayload(nowMs, listeningRemainingSec = 900) {
  return {
    attempt: {
      id: 'att-mock-1',
      mockExamId: 'exam-1',
      mockExamTitle: 'Đề thi thử B1 số 1',
      currentSection: 'LISTENING',
      sectionDeadlines: {
        LISTENING: new Date(nowMs + listeningRemainingSec * 1000).toISOString(),
        READING: new Date(nowMs + (listeningRemainingSec + 1800) * 1000).toISOString(),
        WRITING: new Date(nowMs + (listeningRemainingSec + 3600) * 1000).toISOString(),
      },
      serverNow: new Date(nowMs).toISOString(),
      remainingSeconds: listeningRemainingSec,
      savedAnswers: {},
      draftText: '',
    },
    sectionData: {
      key: 'LISTENING',
      title: 'Phần thi Nghe hiểu (Listening)',
      durationMinutes: 15,
      maxPoints: 20,
      maxAutoScore: 20,
      parts: [
        {
          partNumber: 1,
          title: 'Part 1 (Questions 1–5)',
          instructions: 'You will hear each conversation twice.',
          audioUrl: '/assets/audio/ket-6/test-1-part-1.mp3',
          maxPlays: 2,
          questions: [
            {
              id: 'LISTENING_1',
              order: 1,
              partType: 'LISTENING_PART_1',
              prompt: 'Question 1: What must the man turn off?',
              mediaUrl: '/assets/images/listening/ket-6-t1-q1.png',
              optionsJson: ['A', 'B', 'C'],
              points: 1.5,
            },
          ],
        },
      ],
    },
  };
}

function buildReadingSectionPayload(nowMs, readingRemainingSec = 1800) {
  return {
    attempt: {
      id: 'att-mock-1',
      mockExamId: 'exam-1',
      mockExamTitle: 'Đề thi thử B1 số 1',
      currentSection: 'READING',
      sectionDeadlines: {
        LISTENING: new Date(nowMs - 60000).toISOString(),
        READING: new Date(nowMs + readingRemainingSec * 1000).toISOString(),
        WRITING: new Date(nowMs + (readingRemainingSec + 1800) * 1000).toISOString(),
      },
      serverNow: new Date(nowMs).toISOString(),
      remainingSeconds: readingRemainingSec,
      savedAnswers: { LISTENING: { LISTENING_1: 'A' } },
      draftText: '',
    },
    sectionData: {
      key: 'READING',
      title: 'Phần thi Đọc hiểu (Reading)',
      durationMinutes: 30,
      maxPoints: 30,
      maxAutoScore: 30,
      parts: [
        {
          partNumber: 1,
          title: 'Reading Part 1: Grammar & Vocabulary',
          questions: [
            {
              id: 'READING_1',
              order: 1,
              partType: 'READING_PART_1',
              prompt: 'She ______ quietly when the lights went out.',
              optionsJson: ['A. read', 'B. was reading', 'C. reads', 'D. reading'],
              points: 1,
            },
          ],
        },
      ],
    },
  };
}

function buildWritingSectionPayload(nowMs, writingRemainingSec = 1800) {
  return {
    attempt: {
      id: 'att-mock-1',
      mockExamId: 'exam-1',
      mockExamTitle: 'Đề thi thử B1 số 1',
      currentSection: 'WRITING',
      sectionDeadlines: {
        LISTENING: new Date(nowMs - 1800000).toISOString(),
        READING: new Date(nowMs - 60000).toISOString(),
        WRITING: new Date(nowMs + writingRemainingSec * 1000).toISOString(),
      },
      serverNow: new Date(nowMs).toISOString(),
      remainingSeconds: writingRemainingSec,
      savedAnswers: {},
      draftText: '',
    },
    sectionData: {
      key: 'WRITING',
      title: 'Phần thi Viết (Writing)',
      durationMinutes: 30,
      maxPoints: 30,
      maxAutoScore: 10,
      parts: [
        {
          partNumber: 1,
          title: 'Writing Part 1: Sentence Transformation',
          instructions: 'Rewrite the sentences without changing the meaning.',
          questions: [
            {
              id: 'WRITING_31',
              order: 31,
              partType: 'WRITING_PART_1',
              prompt: 'Although their house is small, they keep it neat.\n→ Despite ______',
              points: 2,
            },
          ],
        },
        {
          partNumber: 2,
          title: 'Writing Part 2: Letter Writing (80–100 words)',
          instructions: 'Write an informal letter of about 80–100 words.',
          questions: [
            {
              id: 'WRITING_36',
              order: 36,
              partType: 'WRITING_PART_2',
              prompt: 'Write a letter to your friend about eating at home vs in restaurants.',
              points: 20,
            },
          ],
        },
      ],
    },
  };
}

describe('Strict 75-Minute Mock Exam UI (Chặng 5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('LISTENING audio player has NO controls attribute, allows up to 2 plays, and disables Play button after 2 ended events', async () => {
    const nowMs = Date.now();
    const playSpy = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);

    const fetchMock = vi.fn((url, opts) => {
      if (String(url).includes('/api/mock-exams/exam-1/start') && opts?.method === 'POST') {
        return mockFetchJson(buildListeningStartPayload(nowMs, 900), 201);
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <MemoryRouter initialEntries={['/mock-exams/exam-1/run']}>
        <Routes>
          <Route path="/mock-exams/:examId/run" element={<MockExamRunner />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/Part 1 \(Questions 1–5\)/i);

    const audioEl = container.querySelector('audio');
    expect(audioEl).toBeInTheDocument();
    expect(audioEl).not.toHaveAttribute('controls');

    const playBtn = screen.getByTestId('strict-audio-play-1');
    expect(playBtn).not.toBeDisabled();

    // Play #1
    fireEvent.click(playBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playBtn).toBeDisabled();

    // Finish Play #1
    fireEvent.ended(audioEl);
    expect(playBtn).not.toBeDisabled();

    // Play #2
    fireEvent.click(playBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playBtn).toBeDisabled();

    // Finish Play #2 -> permanently disabled
    fireEvent.ended(audioEl);
    expect(playBtn).toBeDisabled();
    expect(screen.getByText(/Đã hết 2 lượt nghe/i)).toBeInTheDocument();
  });

  it('READING section has NO Back / Quay lại button to return to LISTENING', async () => {
    const nowMs = Date.now();
    const fetchMock = vi.fn((url, opts) => {
      if (String(url).includes('/api/mock-exams/exam-1/start') && opts?.method === 'POST') {
        return mockFetchJson(buildReadingSectionPayload(nowMs, 1800), 200);
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/mock-exams/exam-1/run']}>
        <Routes>
          <Route path="/mock-exams/:examId/run" element={<MockExamRunner />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/Reading Part 1: Grammar & Vocabulary/i);

    expect(screen.queryByRole('button', { name: /quay lại|back|nghe trước/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /quay lại|back/i })).not.toBeInTheDocument();
  });

  it('auto-advances from LISTENING when countdown hits 00:00 and auto-submits from WRITING when countdown hits 00:00', async () => {
    vi.useFakeTimers();
    const startMs = new Date('2026-12-06T08:00:00.000Z').getTime();
    vi.setSystemTime(startMs);

    const fetchMock = vi.fn((url, opts) => {
      const u = String(url);
      if (u.includes('/api/mock-exams/exam-1/start') && opts?.method === 'POST') {
        return mockFetchJson(buildListeningStartPayload(startMs, 2), 201);
      }
      if (u.includes('/api/mock-exams/attempts/att-mock-1/advance') && opts?.method === 'POST') {
        const now = Date.now();
        return mockFetchJson(buildWritingSectionPayload(now, 2), 200);
      }
      if (u.includes('/api/mock-exams/attempts/att-mock-1/submit') && opts?.method === 'POST') {
        return mockFetchJson({
          attemptId: 'att-mock-1',
          mockExamId: 'exam-1',
          autoScore: 48,
          maxAutoScore: 60,
          passed: true,
          durationSeconds: 4500,
          submittedAt: new Date().toISOString(),
          sectionBreakdown: { listeningScore: 16, readingScore: 24, writingPart1Score: 8 },
          draftText: 'Hi Amber, thanks for your letter.',
          writingPart2WordCount: 6,
          results: [],
          listeningTranscripts: [],
          writingPart2Prompt: null,
        });
      }
      if (u.includes('/api/mock-exams/attempts/att-mock-1') && (!opts?.method || opts.method === 'GET')) {
        return mockFetchJson({
          status: 'SUBMITTED',
          attemptId: 'att-mock-1',
          mockExamId: 'exam-1',
          mockExamTitle: 'Đề thi thử B1 số 1',
          autoScore: 48,
          maxAutoScore: 60,
          passed: true,
          durationSeconds: 4500,
          submittedAt: new Date().toISOString(),
          sectionBreakdown: { listeningScore: 16, readingScore: 24, writingPart1Score: 8 },
          draftText: 'Hi Amber, thanks for your letter.',
          writingPart2WordCount: 6,
          results: [],
          listeningTranscripts: [],
          writingPart2Prompt: null,
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/mock-exams/exam-1/run']}>
        <Routes>
          <Route path="/mock-exams/:examId/run" element={<MockExamRunner />} />
          <Route path="/mock-exams/attempts/:attemptId" element={<MockExamResult />} />
        </Routes>
      </MemoryRouter>,
    );

    // Wait for initial start fetch to resolve
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText(/Part 1 \(Questions 1–5\)/i)).toBeInTheDocument();

    // Advance 3 seconds -> LISTENING hits 00:00 -> auto-calls /advance
    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/mock-exams/attempts/att-mock-1/advance',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.getByText(/Writing Part 1: Sentence Transformation/i)).toBeInTheDocument();

    // Advance 3 seconds -> WRITING hits 00:00 -> auto-calls /submit
    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/mock-exams/attempts/att-mock-1/submit',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('MockExamResult displays autoScore / 60 breakdown alongside user Writing Part 2 letter and official model answer', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/api/mock-exams/attempts/att-result-1')) {
        return mockFetchJson({
          status: 'SUBMITTED',
          attemptId: 'att-result-1',
          mockExamId: 'exam-1',
          mockExamTitle: 'Đề thi thử B1 số 1',
          autoScore: 48.5,
          maxAutoScore: 60,
          passed: true,
          durationSeconds: 4120,
          submittedAt: '2026-12-06T09:15:00.000Z',
          sectionBreakdown: {
            listeningScore: 16.5,
            readingScore: 24,
            writingPart1Score: 8,
          },
          draftText: 'Hi Amber, I prefer eating at home with my family on weekdays.',
          writingPart2WordCount: 88,
          results: [
            {
              id: 'LISTENING_1',
              section: 'LISTENING',
              partNumber: 1,
              order: 1,
              partType: 'LISTENING_PART_1',
              prompt: 'Question 1: What must the man turn off?',
              points: 1.5,
              userAnswer: 'A',
              isCorrect: true,
              earnedPoints: 1.5,
              correctAnswer: 'A',
              explanation: 'He must turn off the television.',
            },
          ],
          listeningTranscripts: [
            {
              partNumber: 1,
              title: 'Part 1 (Questions 1–5)',
              audioUrl: '/assets/audio/ket-6/test-1-part-1.mp3',
              transcript: 'Woman: That is the television.',
            },
          ],
          writingPart2Prompt: {
            id: 'WRITING_36',
            order: 36,
            partType: 'WRITING_PART_2',
            prompt: 'Write a letter of about 80–100 words to your friend.',
            modelAnswer: 'Hi Amber, Thanks for your letter! Personally, I prefer eating at home...',
            explanation: 'Trả lời đủ 2 ý trong đề bài.',
            points: 20,
          },
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/mock-exams/attempts/att-result-1']}>
        <Routes>
          <Route path="/mock-exams/attempts/:attemptId" element={<MockExamResult />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/48\.5 \/ 60/i);
    expect(screen.getByText(/16\.5 \/ 20/i)).toBeInTheDocument();
    expect(screen.getByText(/24 \/ 30/i)).toBeInTheDocument();
    expect(screen.getByText(/8 \/ 10/i)).toBeInTheDocument();
    expect(screen.getByText(/Hi Amber, I prefer eating at home with my family on weekdays\./i)).toBeInTheDocument();
    expect(screen.getByText(/Hi Amber, Thanks for your letter! Personally, I prefer eating at home\.\.\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/88 từ/i).length).toBeGreaterThan(0);
  });

  it('restores exact remaining seconds on page reload using sectionDeadlines and serverNow clock offset', async () => {
    // Client clock is 5 minutes ahead of server clock; server says 10:00 (600s) left
    const serverNowMs = new Date('2026-12-06T08:00:00.000Z').getTime();
    const clientNowMs = serverNowMs + 5 * 60 * 1000;
    vi.useFakeTimers();
    vi.setSystemTime(clientNowMs);

    const fetchMock = vi.fn((url, opts) => {
      if (String(url).includes('/api/mock-exams/exam-1/start') && opts?.method === 'POST') {
        return mockFetchJson(buildListeningStartPayload(serverNowMs, 600), 200);
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/mock-exams/exam-1/run']}>
        <Routes>
          <Route path="/mock-exams/:examId/run" element={<MockExamRunner />} />
        </Routes>
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Should display 10:00 (600s), NOT 05:00 (which would happen if client clock were used directly)
    expect(screen.getByRole('timer')).toHaveTextContent('10:00');
  });

  it('auto-recovers on 409 SECTION_EXPIRED during LISTENING advance by re-syncing via /start to READING', async () => {
    const nowMs = Date.now();
    let startCallCount = 0;

    const fetchMock = vi.fn((url, opts) => {
      const u = String(url);
      if (u.includes('/api/mock-exams/exam-1/start') && opts?.method === 'POST') {
        startCallCount += 1;
        if (startCallCount === 1) {
          return mockFetchJson(buildListeningStartPayload(nowMs, 900), 201);
        }
        return mockFetchJson(buildReadingSectionPayload(nowMs, 1750), 200);
      }
      if (u.includes('/api/mock-exams/attempts/att-mock-1/advance') && opts?.method === 'POST') {
        return mockFetchJson(
          { error: { code: 'SECTION_EXPIRED', message: 'Section time has expired.' } },
          409,
        );
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/mock-exams/exam-1/run']}>
        <Routes>
          <Route path="/mock-exams/:examId/run" element={<MockExamRunner />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText(/Part 1 \(Questions 1–5\)/i);

    fireEvent.click(screen.getByRole('button', { name: /Chuyển sang phần tiếp theo/i }));
    fireEvent.click(screen.getByRole('button', { name: /Chuyển phần ngay/i }));

    await screen.findByText(/Reading Part 1: Grammar & Vocabulary/i);
    expect(startCallCount).toBe(2);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/mock-exams/attempts/att-mock-1/advance',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByText(/Section time has expired/i)).not.toBeInTheDocument();
  });
});
