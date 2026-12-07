import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../App.jsx';
import WritingLetter from '../pages/WritingLetter.jsx';
import PracticeLesson from '../pages/PracticeLesson.jsx';
import SpeakingPractice from '../pages/SpeakingPractice.jsx';
import WrongNotebook from '../pages/WrongNotebook.jsx';

function mockFetchJson(payload, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: () => Promise.resolve(payload),
    text: () => Promise.resolve(JSON.stringify(payload)),
  });
}

describe('User SPA — AuthGate, WritingLetter, Listening Transcript & Speaking Mic Fallback', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects unauthenticated visit to /dashboard to /login (AuthGate)', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/api/auth/me')) {
        return mockFetchJson({ error: { message: 'Unauthorized' } }, 401);
      }
      return mockFetchJson({}, 200);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Hệ thống Ôn thi Chuẩn đầu ra Tiếng Anh B1/i }),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^Đăng nhập$/i })).toBeInTheDocument();
    expect(screen.getByText(/42\/60/i)).toBeInTheDocument();
  });

  it('WritingLetter highlights green for 80..100 words, warns outside range, and saves draft via POST /api/practice/:id/draft', async () => {
    const fetchMock = vi.fn((url, opts) => {
      const u = String(url);
      if (u.includes('/api/lessons/lesson-letter-1')) {
        return mockFetchJson({
          lesson: {
            id: 'lesson-letter-1',
            slug: 'stage4-writing-letter',
            type: 'WRITING_LETTER',
            title: 'Luyện viết thư B1 (80–100 từ)',
            stage: { order: 4, title: 'Chặng 4' },
            metadataJson: {
              targetWordCount: { min: 80, max: 100 },
              prompts: [
                {
                  id: 1,
                  title: 'Đề mẫu 1: Eating at Home vs. in Restaurants',
                  prompt: 'Write a letter of about 80-100 words to your friend.',
                  modelAnswer: 'Hi Amber, thanks for your letter...',
                },
              ],
            },
          },
          progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 },
          lastDraftText: '',
          passages: [],
          questions: [],
        });
      }
      if (u.includes('/api/practice/lesson-letter-1/draft') && opts?.method === 'POST') {
        return mockFetchJson({
          attemptId: 'att-1',
          wordCount: 90,
          progress: { status: 'COMPLETED', bestScore: 100, attemptsCount: 1 },
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/lessons/lesson-letter-1']}>
        <WritingLetter lessonId="lesson-letter-1" />
      </MemoryRouter>,
    );

    const textarea = await screen.findByRole('textbox', { name: /Nội dung bức thư/i });

    // Below 80 words -> warning
    fireEvent.change(textarea, { target: { value: Array(30).fill('word').join(' ') } });
    let counterBadge = screen.getByTestId('word-count-badge');
    expect(counterBadge).toHaveAttribute('data-tone', 'warning');
    expect(counterBadge).toHaveTextContent('30');

    // 90 words (within 80..100) -> success (green)
    const ninetyWords = Array(90).fill('hello').join(' ');
    fireEvent.change(textarea, { target: { value: ninetyWords } });
    counterBadge = screen.getByTestId('word-count-badge');
    expect(counterBadge).toHaveAttribute('data-tone', 'success');
    expect(counterBadge).toHaveTextContent('90');

    // Above 100 words -> warning
    fireEvent.change(textarea, { target: { value: Array(115).fill('word').join(' ') } });
    counterBadge = screen.getByTestId('word-count-badge');
    expect(counterBadge).toHaveAttribute('data-tone', 'warning');
    expect(counterBadge).toHaveTextContent('115');

    // Back to 90 words and save draft
    fireEvent.change(textarea, { target: { value: ninetyWords } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu bài viết/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/practice/lesson-letter-1/draft',
        expect.objectContaining({
          method: 'POST',
        }),
      );
    });
  });

  it('PracticeLesson (Listening) hides Transcript tab when passage.transcript is null and shows it when non-empty', async () => {
    const fetchMock = vi.fn((url, opts) => {
      const u = String(url);
      if (u.includes('/api/lessons/ket5-t1')) {
        return mockFetchJson({
          lesson: {
            id: 'ket5-t1',
            slug: 'stage3-ket-5-test-1',
            type: 'LISTENING',
            title: 'Luyện nghe KET 5 – Test 1',
            stage: { order: 3, title: 'Chặng 3' },
          },
          progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 },
          passages: [
            {
              id: 'p1',
              slug: 'ket-5-test-1-part-1',
              title: 'Part 1 (Questions 1–5)',
              content: 'Listen to Part 1',
              audioUrl: '/assets/audio/ket-5/test-1-part-1.mp3',
              maxPlays: 2,
            },
            {
              id: 'p2',
              slug: 'ket-5-test-1-part-2',
              title: 'Part 2 (Questions 6–10)',
              content: 'Listen to Part 2',
              audioUrl: '/assets/audio/ket-5/test-1-part-2.mp3',
              maxPlays: 2,
            },
          ],
          questions: [
            {
              id: 'q1',
              passageId: 'p1',
              partType: 'LISTENING_PART_1',
              order: 1,
              prompt: 'Question 1: How will Jill go?',
              optionsJson: ['A', 'B', 'C'],
              points: 1.5,
            },
            {
              id: 'q2',
              passageId: 'p2',
              partType: 'LISTENING_PART_2',
              order: 6,
              prompt: 'Question 6: Restaurant problem?',
              optionsJson: ['A', 'B', 'C'],
              points: 1,
            },
          ],
        });
      }
      if (u.includes('/api/practice/ket5-t1/submit') && opts?.method === 'POST') {
        return mockFetchJson({
          attemptId: 'att-listen-1',
          score: 2.5,
          maxScore: 2.5,
          scorePct: 100,
          passed: true,
          progress: { status: 'COMPLETED', bestScore: 100, attemptsCount: 1 },
          results: [
            { questionId: 'q1', userAnswer: 'A', isCorrect: true, correctAnswer: 'A', explanation: 'Walk.' },
            { questionId: 'q2', userAnswer: 'B', isCorrect: true, correctAnswer: 'B', explanation: 'Cold.' },
          ],
          passages: [
            { id: 'p1', slug: 'ket-5-test-1-part-1', title: 'Part 1 (Questions 1–5)', transcript: 'Jill will walk to the match.' },
            { id: 'p2', slug: 'ket-5-test-1-part-2', title: 'Part 2 (Questions 6–10)', transcript: null },
          ],
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/lessons/ket5-t1']}>
        <PracticeLesson lessonId="ket5-t1" />
      </MemoryRouter>,
    );

    await screen.findByText(/Luyện nghe KET 5 – Test 1/i);

    // Submit answers
    fireEvent.click(screen.getByRole('button', { name: /^Nộp bài$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Kết quả làm bài/i)).toBeInTheDocument();
    });

    // Passage 1 has transcript -> Transcript tab exists and reveals transcript
    const p1TranscriptTab = screen.getByTestId('transcript-tab-p1');
    expect(p1TranscriptTab).toBeInTheDocument();
    fireEvent.click(p1TranscriptTab);
    expect(screen.getByText(/Jill will walk to the match\./i)).toBeInTheDocument();

    // Passage 2 has transcript === null -> Transcript tab MUST be hidden
    expect(screen.queryByTestId('transcript-tab-p2')).not.toBeInTheDocument();
  });

  it('SpeakingPractice shows Vietnamese notice when getUserMedia rejects while keeping timers, cue card, and Part 3 model answers accessible', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/api/speaking/topics')) {
        return mockFetchJson({
          id: 'lesson-speaking-1',
          slug: 'stage4-speaking-10-topics',
          title: 'Luyện Nói B1 — 10 Chủ đề chính thức TLU',
          topics: [
            {
              topicNumber: 1,
              title: 'Topic No.1: Keep Healthy',
              part1: ['Name', 'Hobbies'],
              part2: {
                prompt: 'Describe an activity you do to keep healthy.',
                bullets: ['What it is', 'How often you do it'],
              },
              part3: ['What are some unhealthy habits?'],
              part3ModelAnswer: '1. Unhealthy habits include smoking and eating junk food.',
            },
          ],
          progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 },
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError')),
      },
    });
    vi.stubGlobal('MediaRecorder', vi.fn());

    render(
      <MemoryRouter initialEntries={['/speaking']}>
        <SpeakingPractice />
      </MemoryRouter>,
    );

    await screen.findByText(/Topic No\.1: Keep Healthy/i);

    // Click record button -> triggers getUserMedia rejection
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu ghi âm/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Không thể truy cập micro/i);
    });

    // Timers, cue card, and Part 3 model answers remain fully functional
    expect(screen.getByText(/Describe an activity you do to keep healthy\./i)).toBeInTheDocument();
    expect(screen.getAllByRole('timer').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Xem bài mẫu Part 3/i }));
    expect(
      screen.getByText(/Unhealthy habits include smoking and eating junk food\./i),
    ).toBeInTheDocument();
  });

  it('WrongNotebook renders audio player and question image for missed Listening questions', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/api/practice/wrong-questions')) {
        return mockFetchJson({
          wrongQuestions: [
            {
              id: 'wq-1',
              questionId: 'q-listen-1',
              wrongCount: 2,
              lesson: { id: 'l-1', title: 'Luyện nghe KET 5 – Test 1' },
              passage: {
                id: 'p-1',
                title: 'Part 1',
                content: 'Listen to the conversation.',
                audioUrl: '/assets/audio/ket-5/test-1-part-1.mp3',
              },
              question: {
                id: 'q-listen-1',
                order: 1,
                prompt: 'How will Jill go to the football match?',
                mediaUrl: '/assets/images/listening/ket-5-t1-q1.png',
                optionsJson: ['A', 'B', 'C'],
              },
            },
          ],
          total: 1,
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const { container } = render(
      <MemoryRouter initialEntries={['/wrong-questions']}>
        <WrongNotebook />
      </MemoryRouter>,
    );

    await screen.findByText(/How will Jill go to the football match\?/i);
    const audioEl = container.querySelector('audio');
    expect(audioEl).toBeInTheDocument();
    expect(audioEl).toHaveAttribute('src', '/assets/audio/ket-5/test-1-part-1.mp3');

    const imgEl = screen.getByRole('img', { name: /Minh họa câu 1/i });
    expect(imgEl).toHaveAttribute('src', '/assets/images/listening/ket-5-t1-q1.png');
  });

  it('SpeakingPractice renders error alert when completion request fails', async () => {
    const fetchMock = vi.fn((url, opts) => {
      const u = String(url);
      if (u.includes('/api/speaking/topics') && !opts?.method) {
        return mockFetchJson({
          id: 'lesson-speaking-1',
          slug: 'stage4-speaking-10-topics',
          title: 'Luyện Nói B1',
          topics: [
            {
              topicNumber: 1,
              title: 'Topic No.1: Keep Healthy',
              part1: ['Name'],
              part2: { prompt: 'Keep healthy', bullets: ['What it is'] },
              part3: ['Unhealthy habits?'],
              part3ModelAnswer: 'Smoking.',
            },
          ],
        });
      }
      if (u.includes('/complete') && opts?.method === 'POST') {
        return mockFetchJson({ error: { message: 'Server error' } }, 500);
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/speaking']}>
        <SpeakingPractice />
      </MemoryRouter>,
    );

    await screen.findByText(/Topic No\.1: Keep Healthy/i);
    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu đã luyện chủ đề này/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Server error/i);
    });
  });

  it('shows Quản lý User link in Layout only for ADMIN role and hides it for USER role', async () => {
    const mockAuthResponse = (role) =>
      vi.fn((url) => {
        const u = String(url);
        if (u.includes('/api/auth/me')) {
          return mockFetchJson({
            user: {
              id: `user-${role.toLowerCase()}`,
              fullName: role === 'ADMIN' ? 'Quản trị viên' : 'Sinh viên A',
              email: role === 'ADMIN' ? 'admin@tlu.edu.vn' : 'sv@tlu.edu.vn',
              role,
              status: 'ACTIVE',
            },
          });
        }
        if (u.includes('/api/roadmap')) {
          return mockFetchJson({ stages: [], summary: { overallPercent: 0, completedLessons: 0, totalLessons: 0 } });
        }
        return mockFetchJson({});
      });

    vi.stubGlobal('fetch', mockAuthResponse('ADMIN'));
    const { unmount } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const adminLink = await screen.findByRole('link', { name: /Quản lý User/i });
    expect(adminLink).toHaveAttribute('href', '/admin/');
    unmount();

    vi.stubGlobal('fetch', mockAuthResponse('USER'));
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await screen.findByText(/Sinh viên A/i);
    expect(screen.queryByRole('link', { name: /Quản lý User/i })).not.toBeInTheDocument();
  });

  it('SpeakingPractice renders Part 1 custom personal info model and Part 2 model answer', async () => {
    const fetchMock = vi.fn((url) => {
      if (String(url).includes('/api/speaking/topics')) {
        return mockFetchJson({
          id: 'lesson-speaking-1',
          slug: 'stage4-speaking-10-official-topics',
          title: 'Luyện Nói B1',
          topics: [
            {
              topicNumber: 1,
              title: 'Topic No.1: Keep Healthy',
              part1: ['Name', 'Date of birth'],
              part2: { prompt: 'Describe an activity you do to keep healthy.', bullets: ['What it is'] },
              part2ModelAnswer: 'Today I would like to talk about jogging.',
              part3: ['Unhealthy habits?'],
              part3ModelAnswer: 'Smoking.',
            },
          ],
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/speaking']}>
        <SpeakingPractice />
      </MemoryRouter>,
    );

    await screen.findByText(/Topic No\.1: Keep Healthy/i);

    fireEvent.click(screen.getByRole('button', { name: /Bài mẫu & Điền thông tin Part 1/i }));
    const nameInput = await screen.findByLabelText(/Họ và tên \(Name\)/i);
    fireEvent.change(nameInput, { target: { value: 'Tran Van Nam' } });
    expect(screen.getByTestId('part1-model-preview')).toHaveTextContent(/My name is Tran Van Nam/i);

    fireEvent.click(screen.getByRole('button', { name: /Xem bài mẫu Part 2/i }));
    expect(await screen.findByText(/Today I would like to talk about jogging\./i)).toBeInTheDocument();
  });

  it('shows Kỹ năng nav link and SkillsHub filters Listening, Speaking, Reading, and Writing lessons', async () => {
    const fetchMock = vi.fn((url) => {
      const u = String(url);
      if (u.includes('/api/auth/me')) {
        return mockFetchJson({
          user: { id: 'u-1', email: 'sv@tlu.edu.vn', fullName: 'Sinh viên B', role: 'USER', status: 'ACTIVE' },
        });
      }
      if (u.includes('/api/roadmap')) {
        return mockFetchJson({
          stages: [
            {
              order: 2,
              title: 'Chặng 2',
              lessons: [
                { id: 'r-1', type: 'READING', title: 'Đọc hiểu Part 2: Biển báo', questionCount: 50, progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 } },
              ],
            },
            {
              order: 3,
              title: 'Chặng 3',
              lessons: [
                { id: 'l-1', type: 'LISTENING', title: 'Nghe KET 5 - Test 1', questionCount: 25, progress: { status: 'COMPLETED', bestScore: 88, attemptsCount: 2 } },
              ],
            },
            {
              order: 4,
              title: 'Chặng 4',
              lessons: [
                { id: 'w-1', type: 'WRITING_LETTER', title: 'Viết thư B1 (80-100 từ)', questionCount: 0, progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 } },
                { id: 's-1', type: 'SPEAKING', title: 'Luyện Nói 10 chủ đề', questionCount: 10, progress: { status: 'NOT_STARTED', bestScore: 0, attemptsCount: 0 } },
              ],
            },
          ],
        });
      }
      return mockFetchJson({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/skills']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('link', { name: /Kỹ năng/i })).toBeInTheDocument();
    expect(await screen.findByText(/Nghe KET 5 - Test 1/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Đọc hiểu/i }));
    expect(await screen.findByText(/Đọc hiểu Part 2: Biển báo/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Luyện Viết/i }));
    expect(await screen.findByText(/Viết thư B1 \(80-100 từ\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Luyện Nói/i }));
    expect(await screen.findByText(/Bài mẫu Part 1 có phần thay thông tin của bạn/i)).toBeInTheDocument();
  });
});
