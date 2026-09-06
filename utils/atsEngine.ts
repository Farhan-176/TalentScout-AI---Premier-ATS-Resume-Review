export interface LiveScoreMetrics {
  overallScore: number;
  keywordScore: number;
  impactScore: number;
  brevityScore: number;
  styleScore: number;
  matchedKeywords: string[];
  missingKeywords: string[];
}

/**
 * Recalculates real-time ATS match and quality scores from markdown text and target keywords.
 */
export function calculateLiveAtsMetrics(
  resumeMarkdown: string,
  targetKeywords: { matched: string[]; missing: string[] }
): LiveScoreMetrics {
  const textLower = resumeMarkdown.toLowerCase();
  const allKeywords = Array.from(new Set([...targetKeywords.matched, ...targetKeywords.missing]));

  if (allKeywords.length === 0 || !resumeMarkdown.trim()) {
    return {
      overallScore: 0,
      keywordScore: 0,
      impactScore: 0,
      brevityScore: 0,
      styleScore: 0,
      matchedKeywords: [],
      missingKeywords: [],
    };
  }

  // 1. Keyword Matching
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  allKeywords.forEach((kw) => {
    if (!kw) return;
    const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(textLower)) {
      matchedKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  });

  const keywordMatchRatio = matchedKeywords.length / allKeywords.length;
  const keywordScore = Math.min(100, Math.round(keywordMatchRatio * 100));

  // 2. Impact Score (density of numbers, percentages, metrics)
  const numbersCount = (resumeMarkdown.match(/\b\d+(?:[\.,]\d+)?%?\b/g) || []).length;
  const bulletCount = (resumeMarkdown.match(/^[-*•]\s+/gm) || []).length || 1;
  const numberRatio = Math.min(1, numbersCount / Math.max(bulletCount, 5));
  const impactScore = Math.min(100, Math.round(40 + numberRatio * 60));

  // 3. Brevity Score (checking line lengths and conciseness)
  const lines = resumeMarkdown.split('\n').filter((l) => l.trim().length > 0);
  const overlyLongLines = lines.filter((l) => l.length > 180).length;
  const brevityScore = Math.max(30, Math.round(100 - (overlyLongLines / Math.max(lines.length, 1)) * 50));

  // 4. Style Score (Standard section headers check)
  const hasSummary = /summary|profile|about/i.test(resumeMarkdown);
  const hasExperience = /experience|employment|work history/i.test(resumeMarkdown);
  const hasEducation = /education|academic/i.test(resumeMarkdown);
  const hasSkills = /skills|competencies/i.test(resumeMarkdown);
  const sectionCount = [hasSummary, hasExperience, hasEducation, hasSkills].filter(Boolean).length;
  const styleScore = Math.round((sectionCount / 4) * 100);

  // Overall Score (Weighted combination)
  const overallScore = Math.round(
    keywordScore * 0.45 + impactScore * 0.25 + brevityScore * 0.15 + styleScore * 0.15
  );

  return {
    overallScore,
    keywordScore,
    impactScore,
    brevityScore,
    styleScore,
    matchedKeywords,
    missingKeywords,
  };
}
