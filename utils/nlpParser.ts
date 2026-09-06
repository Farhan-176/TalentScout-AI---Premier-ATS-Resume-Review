/**
 * Extract hard & soft technical skills deterministically from text using keyword boundary matching.
 */

const COMMON_HARD_SKILLS = [
  "javascript", "typescript", "react", "next.js", "vue", "angular", "node.js", "express",
  "python", "django", "flask", "fastapi", "java", "spring boot", "c#", ".net", "golang",
  "rust", "sql", "postgresql", "mysql", "mongodb", "redis", "docker", "kubernetes", "aws",
  "azure", "gcp", "ci/cd", "git", "graphql", "rest api", "tailwind css", "html5", "css3",
  "jest", "cypress", "webpack", "vite", "system design", "microservices", "agile", "scrum"
];

const COMMON_SOFT_SKILLS = [
  "leadership", "communication", "problem solving", "teamwork", "collaboration",
  "time management", "critical thinking", "adaptability", "conflict resolution",
  "project management", "cross-functional", "mentorship", "decision making"
];

export interface ExtractedSkills {
  hardSkills: { skill: string; found: boolean; importance: 'High' | 'Medium' | 'Low' }[];
  softSkills: { skill: string; found: boolean; importance: 'High' | 'Medium' | 'Low' }[];
  jdSkills: string[];
}

export function extractSkillsDeterministically(resumeText: string, jobDescriptionText: string): ExtractedSkills {
  const resumeLower = resumeText.toLowerCase();
  const jdLower = jobDescriptionText.toLowerCase();

  // Find all skills present in JD
  const jdSkills = [...COMMON_HARD_SKILLS, ...COMMON_SOFT_SKILLS].filter((skill) => {
    const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return regex.test(jdLower);
  });

  // Determine Hard Skills status
  const hardSkills = COMMON_HARD_SKILLS.filter((skill) => {
    const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return regex.test(jdLower) || regex.test(resumeLower);
  }).map((skill) => {
    const inResume = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(resumeLower);
    const inJd = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(jdLower);
    return {
      skill,
      found: inResume,
      importance: (inJd ? 'High' : 'Medium') as 'High' | 'Medium' | 'Low',
    };
  });

  // Determine Soft Skills status
  const softSkills = COMMON_SOFT_SKILLS.filter((skill) => {
    const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return regex.test(jdLower) || regex.test(resumeLower);
  }).map((skill) => {
    const inResume = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(resumeLower);
    const inJd = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(jdLower);
    return {
      skill,
      found: inResume,
      importance: (inJd ? 'High' : 'Medium') as 'High' | 'Medium' | 'Low',
    };
  });

  return {
    hardSkills,
    softSkills,
    jdSkills,
  };
}
