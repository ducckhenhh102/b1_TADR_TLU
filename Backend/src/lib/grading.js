const CONTRACTION_REPLACEMENTS = [
  [/\bdon't\b/g, 'do not'],
  [/\bdoesn't\b/g, 'does not'],
  [/\bdidn't\b/g, 'did not'],
  [/\bhaven't\b/g, 'have not'],
  [/\bhasn't\b/g, 'has not'],
  [/\bhadn't\b/g, 'had not'],
  [/\bwon't\b/g, 'will not'],
  [/\bwouldn't\b/g, 'would not'],
  [/\bcan't\b/g, 'cannot'],
  [/\bcouldn't\b/g, 'could not'],
  [/\bshouldn't\b/g, 'should not'],
  [/\bmustn't\b/g, 'must not'],
  [/\bisn't\b/g, 'is not'],
  [/\baren't\b/g, 'are not'],
  [/\bwasn't\b/g, 'was not'],
  [/\bweren't\b/g, 'were not'],
  [/\bi'm\b/g, 'i am'],
  [/\bhe's\b/g, 'he is'],
  [/\bshe's\b/g, 'she is'],
  [/\bit's\b/g, 'it is'],
  [/\bwe're\b/g, 'we are'],
  [/\bthey're\b/g, 'they are'],
  [/\bi've\b/g, 'i have'],
  [/\bwe've\b/g, 'we have'],
  [/\bthey've\b/g, 'they have'],
  [/\bi'll\b/g, 'i will'],
  [/\bhe'll\b/g, 'he will'],
  [/\bshe'll\b/g, 'she will'],
  [/\bwe'll\b/g, 'we will'],
  [/\bthey'll\b/g, 'they will'],
  [/\bi'd\b/g, 'i would'],
];

export function normalizeTransformAnswer(text) {
  if (typeof text !== 'string') return '';

  let normalized = text
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?]+$/g, '')
    .trim();

  for (const [pattern, replacement] of CONTRACTION_REPLACEMENTS) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized.replace(/\s+/g, ' ').trim();
}

export function gradeTransformQuestion(userAnswer, acceptedAnswers) {
  const normalizedUser = normalizeTransformAnswer(userAnswer);
  if (!normalizedUser) return false;
  if (!Array.isArray(acceptedAnswers) || acceptedAnswers.length === 0) return false;

  return acceptedAnswers.some((ans) => {
    const normalizedAccepted = normalizeTransformAnswer(ans);
    return normalizedAccepted.length > 0 && normalizedAccepted === normalizedUser;
  });
}

export function gradeObjectiveQuestion(question, userAnswer) {
  if (!question || typeof userAnswer !== 'string') return false;

  const isTransform =
    question.partType === 'WRITING_TRANSFORM' ||
    question.partType === 'WRITING_PART_1' ||
    question.lessonType === 'WRITING_TRANSFORM' ||
    Array.isArray(question.acceptedAnswersJson);

  if (isTransform) {
    const candidates = [];
    if (Array.isArray(question.acceptedAnswersJson)) {
      candidates.push(...question.acceptedAnswersJson);
    }
    if (typeof question.correctAnswer === 'string' && question.correctAnswer.trim()) {
      candidates.push(question.correctAnswer);
    }
    return gradeTransformQuestion(userAnswer, candidates);
  }

  if (typeof question.correctAnswer !== 'string') return false;

  const normalizedUser = userAnswer.trim().toLowerCase();
  const normalizedCorrect = question.correctAnswer.trim().toLowerCase();
  return normalizedUser.length > 0 && normalizedUser === normalizedCorrect;
}

export function computeStageProgress(lessons, progressMap, passThreshold = 70) {
  const list = Array.isArray(lessons) ? lessons : [];
  const totalLessons = list.length;

  let completedLessons = 0;
  for (const lesson of list) {
    const progress =
      progressMap instanceof Map ? progressMap.get(lesson.id) : progressMap?.[lesson.id];
    if (progress?.status === 'COMPLETED') {
      completedLessons += 1;
    }
  }

  const completionPct =
    totalLessons === 0 ? 0 : Math.round((completedLessons / totalLessons) * 100);
  const passed = totalLessons > 0 && completionPct >= passThreshold;

  return {
    totalLessons,
    completedLessons,
    completionPct,
    passed,
  };
}
