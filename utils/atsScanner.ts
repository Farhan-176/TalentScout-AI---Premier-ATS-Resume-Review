export interface AtsScanViolation {
  severity: 'Critical' | 'Warning' | 'Info';
  rule: string;
  issue: string;
  recommendation: string;
}

export interface AtsScanReport {
  isFullyAtsCompliant: boolean;
  score: number;
  violations: AtsScanViolation[];
}

/**
 * Scans resume text for formatting vulnerabilities that cause parsing failures in ATS engines (Workday, Taleo, Greenhouse).
 */
export function scanAtsVulnerabilities(resumeMarkdown: string): AtsScanReport {
  const violations: AtsScanViolation[] = [];

  if (!resumeMarkdown || !resumeMarkdown.trim()) {
    return {
      isFullyAtsCompliant: false,
      score: 0,
      violations: [
        {
          severity: 'Critical',
          rule: 'Empty Document',
          issue: 'No resume text detected.',
          recommendation: 'Provide or generate resume content.',
        },
      ],
    };
  }

  // 1. Non-standard special bullet characters scan
  if (/[►▶■◆★✔✦✓]/.test(resumeMarkdown)) {
    violations.push({
      severity: 'Critical',
      rule: 'Unsupported Bullet Characters',
      issue: 'Resume contains graphic or custom bullet characters (e.g., ►, ★, ✔).',
      recommendation: 'Replace custom bullet symbols with standard hyphens (-), asterisks (*), or simple bullet points (•).',
    });
  }

  // 2. Tables & Markdown tables check (ATS parsers fail on tables)
  if (/(?:^\|[^\n]+\|\r?\n\|[-:\s|]+\|\r?\n)/m.test(resumeMarkdown) || /\|[-:\s]{3,}\|/.test(resumeMarkdown)) {
    violations.push({
      severity: 'Critical',
      rule: 'Table Structure Detected',
      issue: 'Tables present in Markdown format.',
      recommendation: 'Convert table layouts to single-column bullet points. ATS parsers skip or misread table cells.',
    });
  }

  // 3. Contact info scan (Email & Phone presence)
  const hasEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(resumeMarkdown);
  const hasPhone = /(?:\+\d{1,3}[\s-]?)?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}/.test(resumeMarkdown);

  if (!hasEmail) {
    violations.push({
      severity: 'Warning',
      rule: 'Missing Email Address',
      issue: 'No valid email address detected in Header.',
      recommendation: 'Add a standard email address (e.g. john.doe@email.com) at the top of your resume.',
    });
  }

  if (!hasPhone) {
    violations.push({
      severity: 'Info',
      rule: 'Missing Phone Number',
      issue: 'No phone number detected in Header.',
      recommendation: 'Add a phone number for recruiter contact.',
    });
  }

  // 4. Standard Headers Check
  const hasExperienceHeader = /^#{1,3}\s+(work\s+experience|experience|employment)/im.test(resumeMarkdown);
  const hasEducationHeader = /^#{1,3}\s+(education|academic)/im.test(resumeMarkdown);
  const hasSkillsHeader = /^#{1,3}\s+(skills|technical\s+skills)/im.test(resumeMarkdown);

  if (!hasExperienceHeader) {
    violations.push({
      severity: 'Critical',
      rule: 'Non-Standard Experience Header',
      issue: 'Missing standard "Work Experience" or "Experience" heading.',
      recommendation: 'Use standard heading titles like "# Work Experience". Avoid custom titles like "My Journey".',
    });
  }

  if (!hasEducationHeader) {
    violations.push({
      severity: 'Warning',
      rule: 'Missing Standard Education Header',
      issue: 'Missing standard "Education" section heading.',
      recommendation: 'Add an "Education" section with degree, institution, and graduation year.',
    });
  }

  if (!hasSkillsHeader) {
    violations.push({
      severity: 'Warning',
      rule: 'Missing Skills Header',
      issue: 'Missing explicit "Skills" section heading.',
      recommendation: 'Group hard and soft skills under a clean "# Skills" heading for keyword indexing.',
    });
  }

  // 5. Check bullet length
  const bullets = resumeMarkdown.split('\n').filter((l) => /^[-*•]\s+/.test(l.trim()));
  const shortBullets = bullets.filter((b) => b.length < 30).length;
  if (shortBullets > 3) {
    violations.push({
      severity: 'Info',
      rule: 'Vague Short Bullet Points',
      issue: `${shortBullets} bullet points are very short (< 30 characters).`,
      recommendation: 'Expand short bullet points using the STAR method (Action + Task + Quantified Result).',
    });
  }

  const criticalCount = violations.filter((v) => v.severity === 'Critical').length;
  const warningCount = violations.filter((v) => v.severity === 'Warning').length;

  const score = Math.max(20, 100 - criticalCount * 25 - warningCount * 10);
  const isFullyAtsCompliant = criticalCount === 0;

  return {
    isFullyAtsCompliant,
    score,
    violations,
  };
}
