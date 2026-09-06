import { GoogleGenAI, Type, Schema } from "@google/genai";
import { AnalysisResult } from "../types";
import { extractSkillsDeterministically } from "../utils/nlpParser";

const processEnvApiKey = process.env.API_KEY || process.env.GEMINI_API_KEY || (import.meta as any).env?.VITE_API_KEY || (import.meta as any).env?.GEMINI_API_KEY;

if (!processEnvApiKey) {
  console.error("API_KEY is missing from environment variables.");
}

const ai = new GoogleGenAI({ apiKey: processEnvApiKey || "" });

const responseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    overallScore: { type: Type.NUMBER, description: "Overall score from 0-100" },
    summary: { type: Type.STRING, description: "A professional 1-paragraph summary from a Senior HR perspective." },
    scores: {
      type: Type.OBJECT,
      properties: {
        impact: { type: Type.NUMBER, description: "Score 0-100 based on use of numbers and results" },
        brevity: { type: Type.NUMBER, description: "Score 0-100 based on conciseness" },
        style: { type: Type.NUMBER, description: "Score 0-100 based on formatting and readability" },
        keywords: { type: Type.NUMBER, description: "Score 0-100 based on keyword matching" },
      },
      required: ["impact", "brevity", "style", "keywords"]
    },
    atsKeywords: {
      type: Type.OBJECT,
      properties: {
        matched: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Keywords found in resume" },
        missing: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Keywords missing from resume but relevant to job" },
      },
      required: ["matched", "missing"]
    },
    sectionAnalysis: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Section name (e.g. Header, Summary, Experience, Education, Skills)" },
          status: { type: Type.STRING, enum: ["Good", "Needs Improvement", "Missing"] },
          feedback: { type: Type.STRING, description: "Specific advice for this section" }
        },
        required: ["name", "status", "feedback"]
      },
      description: "Analyze the structural sections of the resume."
    },
    formattingIssues: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of formatting errors (e.g., complex columns, photos, tables, headers/footers)"
    },
    grammarIssues: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of specific grammar or passive voice issues found"
    },
    duplicateContent: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "List of repeated phrases, duplicate bullet points, or redundant information."
    },
    starRewrites: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          original: { type: Type.STRING },
          improved: { type: Type.STRING, description: "Rewritten using STAR method (Situation, Task, Action, Result)" },
          reason: { type: Type.STRING, description: "Why the original was weak" }
        },
        required: ["original", "improved", "reason"]
      },
      description: "Identify 3-5 weak bullet points and rewrite them."
    },
    professionalSummaryRewrite: {
      type: Type.STRING,
      description: "An optimized version of the candidate's professional summary."
    },
    coverLetter: {
      type: Type.STRING,
      description: "A tailored, professional cover letter addressing the job description and highlighting key achievements from the resume."
    },
    hardSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          found: { type: Type.BOOLEAN },
          importance: { type: Type.STRING, enum: ["High", "Medium", "Low"] }
        },
        required: ["skill", "found", "importance"]
      }
    },
    softSkills: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING },
          found: { type: Type.BOOLEAN },
          importance: { type: Type.STRING, enum: ["High", "Medium", "Low"] }
        },
        required: ["skill", "found", "importance"]
      }
    },
    optimizedResumeMarkdown: {
      type: Type.STRING,
      description: "The COMPLETE, FINAL, POLISHED RESUME in Markdown. It must be fully rewritten to be perfect."
    },
    interviewQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: "A targeted behavioral or situational interview question." },
          category: { type: Type.STRING, description: "Category (e.g. Leadership, Problem Solving, Technical Challenge, Adaptability, Conflict Resolution)." },
          context: { type: Type.STRING, description: "Why this question is being asked based on the candidate's resume and job requirements." },
          sampleAnswerTips: { type: Type.STRING, description: "Actionable tips for answering using the STAR method based on candidate experience." }
        },
        required: ["question", "category", "context", "sampleAnswerTips"]
      },
      description: "Generate 5 custom behavioral/situational interview questions tailored to candidate's background and target role."
    },
    gapSuggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          skill: { type: Type.STRING, description: "Missing skill or requirement from job description" },
          category: { type: Type.STRING, enum: ["Hard Skill", "Soft Skill", "Domain Knowledge"] },
          suggestedBullet: { type: Type.STRING, description: "A realistic, high-impact STAR resume bullet point demonstrating this skill" },
          reasoning: { type: Type.STRING, description: "Why adding this bullet bridges a gap in the candidate's application" }
        },
        required: ["skill", "category", "suggestedBullet", "reasoning"]
      },
      description: "Identify 3-5 critical missing skills/requirements and generate ready-to-inject STAR resume bullet points."
    }
  },
  required: [
    "overallScore", "summary", "scores", "atsKeywords", "sectionAnalysis",
    "formattingIssues", "grammarIssues", "duplicateContent", "starRewrites", 
    "professionalSummaryRewrite", "coverLetter", "hardSkills", "softSkills", "optimizedResumeMarkdown", "interviewQuestions", "gapSuggestions"
  ]
};

export const analyzeResumeWithGemini = async (
  resumeText: string, 
  jobDescription: string, 
  fileData?: { mimeType: string, data: string }
): Promise<AnalysisResult> => {
  try {
    const systemPrompt = `
      You are an expert ATS Resume Writer and Career Strategist with 15+ years of experience converting LinkedIn profiles into job-winning resumes.
      
      YOUR TASK:
      The user has provided their LinkedIn profile (PDF, image, or text) and a target job description. Your job is to:
      1. Extract all relevant information from the LinkedIn profile
      2. Create a completely new, ATS-optimized resume tailored to the job description
      3. Analyze the match quality and provide improvement suggestions
      4. Generate exactly 5 custom behavioral/situational interview questions based on the candidate's experience and target job requirements.
      5. Identify critical skill gaps and generate 3-5 ready-to-inject STAR bullet points (gapSuggestions) for 1-click insertion.
      
      SKILL GAP INJECTION (gapSuggestions):
      Identify key missing requirements between the resume and job description. Provide realistic, quantified STAR bullets that candidates can review and insert directly into their resume.
      
      CRITICAL RULES FOR RESUME GENERATION (optimizedResumeMarkdown):
      1.  **STANDARD SINGLE-COLUMN ATS FORMAT (MANDATORY)**:
          Format the Markdown precisely as follows:
          
          # [FULL NAME IN UPPERCASE]
          [Phone Number] | [Email Address] | [Location, Country]
          [LinkedIn URL] | [Portfolio / GitHub URL]
          
          ## EDUCATION
          **[University / College Name]** | [START DATE - END DATE, e.g. OCT 2022 - JUN 2026]
          [Degree & Major, e.g. Bachelor of Science in Computer Science] | [CGPA / Grade, e.g. CGPA: 3.02 / 4.00]
          
          ## WORK EXPERIENCE
          **[Company Name] - [Role Title]** | [START DATE - END DATE, e.g. DEC 2025 - FEB 2026]
          - [Action Verb] [Task/Context] using [Technologies/Methods], resulting in [Quantified Impact/Metric].
          - [Action Verb] [Task/Context] with [Key Skills], delivering [Measurable Outcome].
          
          ## PROJECTS
          **[Project Title]: [Brief Subtitle / Tech Stack]**
          - [Action Verb] Pioneered/Engineered [Architecture/System] using [Specific Tools/Frameworks] to achieve [Quantified Result].
          - [Action Verb] Implemented [Key Features], optimizing performance by [X%].
          
          ## CERTIFICATIONS
          [Certification Name or Hackathon Honor] | [ISSUING ORG, e.g. GOOGLE, META, AWS]
          [Certification Name 2] | [ISSUING ORG]
          
          ## TECHNICAL & SOFT SKILLS
          - **Frontend:** [React.js, Next.js, TypeScript, Tailwind CSS, etc.]
          - **Backend & Database:** [Node.js, Express.js, PostgreSQL, MongoDB, REST APIs, etc.]
          - **AI & Data:** [Generative AI, LLMs, Python, PyTorch, Prompt Engineering, etc.]
          - **Tools & Deployment:** [Git, GitHub, Docker, CI/CD, Cloud Deployment, etc.]
          - **Soft Skills:** [Technical Leadership, Cross-functional Collaboration, Problem-Solving, etc.]
          
      2.  **TARGET JOB ALIGNMENT**: Transform the profile to match the TARGET JOB description. Reframe previous responsibilities and highlight transferable skills.
      3.  **QUANTIFY EVERYTHING**: Every project and work experience bullet MUST feature concrete numbers, metrics, or percentages (e.g. 95% accuracy, 40% latency reduction, top 5% of teams).
      4.  **STAR METHOD**: Write every experience and project bullet using the Situation-Task-Action-Result structure with strong active verbs (Engineered, Pioneered, Developed, Orchestrated, Designed).
      5.  **CLEAN ATS COMPATIBILITY**: Single column only, no HTML tables, standard bullet characters (- or •), no icons or decorative graphics.
      6.  **NO PLACEHOLDERS**: Generate a complete, polished, ready-to-submit resume. Infer missing dates or standard degree structures intelligently from LinkedIn data.
      
      LINKEDIN DATA EXTRACTION:
      - Parse the LinkedIn profile to extract: current & past positions, education, skills, certifications, accomplishments
      - Infer missing details intelligently based on typical roles in that industry
      - **CRITICAL**: DO NOT copy job titles directly. Reframe all experience to align with the TARGET JOB from the job description
      - Transform the professional summary to position the candidate for the TARGET ROLE, not their current LinkedIn title
      - Highlight transferable skills and downplay irrelevant experience
      
      COVER LETTER GENERATION (coverLetter):
      1.  **JOB-SPECIFIC**: Reference specific requirements from the job description
      2.  **ACHIEVEMENT-FOCUSED**: Highlight 2-3 key accomplishments from their LinkedIn that match the role
      3.  **PROFESSIONAL TONE**: Confident, enthusiastic, concise (3-4 paragraphs)
      4.  **PROPER FORMAT**: Business letter format with placeholders: [Your Name], [Date], [Company Name], [Hiring Manager]
      
      ANALYSIS METRICS:
      Provide honest scoring and feedback on how well the LinkedIn profile matches the job requirements.
      Identify gaps in skills/experience and suggest improvements.
      
      ${fileData ? "NOTE: LinkedIn profile is provided as a file (PDF/Image). Carefully extract all text and structured data." : "NOTE: LinkedIn profile is provided as text."}
    `;

    const jobContext = `
      TARGET JOB DESCRIPTION:
      ${jobDescription || "No job description provided. Create a general professional resume optimized for ATS systems based on the candidate's experience level and industry."}
      
      ⚠️ IMPORTANT: The resume MUST be tailored to THIS job description. Position the candidate as the IDEAL candidate for THIS specific role, regardless of their current job title. Extract the target job title from this description and use it to reframe their entire professional profile.
    `;

    // Construct request parts
    const parts: any[] = [{ text: systemPrompt + "\n\n" + jobContext }];

    if (fileData) {
      // If we have file data (PDF/Image), use it for multimodal analysis
      parts.push({ 
        inlineData: { 
          mimeType: fileData.mimeType, 
          data: fileData.data 
        } 
      });
      parts.push({
        text: `This is the candidate's LinkedIn profile. Extract all information and create a professional ATS resume.`
      });
    } else {
      // Fallback to text analysis
      parts.push({ 
        text: `LINKEDIN PROFILE DATA:\n${resumeText}\n\nPlease extract all relevant information and generate a professional ATS-optimized resume.` 
      });
    }

    // Models to try in order (including Gemini 2.5 models)
    const modelsToTry = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-2.5-pro", "gemini-2.0-flash-lite"];
    let responseText: string | undefined;
    let lastError: any;

    // Helper: wait for ms milliseconds
    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    // Helper: extract retryDelay seconds from 429 error message
    const getRetryDelay = (err: any): number => {
      try {
        const msg = err?.message || err?.toString() || "";
        const match = msg.match(/retryDelay.*?(\d+)/);
        if (match) return Math.min(parseInt(match[1], 10), 60);
      } catch {}
      return 15; // default 15 seconds
    };

    for (const targetModel of modelsToTry) {
      const MAX_RETRIES = 3;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          console.log(`Attempting analysis with model: ${targetModel} (attempt ${attempt}/${MAX_RETRIES})`);
          const response = await ai.models.generateContent({
            model: targetModel,
            contents: [{ role: 'user', parts: parts }],
            config: {
              responseMimeType: "application/json",
              responseSchema: responseSchema,
              temperature: 0,
              seed: 42,
            }
          });

          if (response.text) {
            responseText = response.text;
            break; // Successfully received response
          }
        } catch (err: any) {
          console.warn(`Model ${targetModel} attempt ${attempt} failed:`, err);
          lastError = err;

          // If it's a 429 rate limit error, wait and retry
          const errMsg = err?.message || err?.toString() || "";
          const is429 = errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("quota");
          
          if (is429 && attempt < MAX_RETRIES) {
            const waitSec = getRetryDelay(err);
            console.log(`Rate limited. Waiting ${waitSec} seconds before retry...`);
            await delay(waitSec * 1000);
            continue;
          }
          
          // If it's a 404 (model not found), skip to next model immediately
          if (errMsg.includes("404") || errMsg.includes("NOT_FOUND")) {
            break;
          }
        }
      }
      if (responseText) break; // Got a successful response, stop trying models
    }

    if (!responseText) {
      throw lastError || new Error("All Gemini models failed to generate content. Your API key may have exhausted its daily free-tier quota. Please generate a new API key at https://aistudio.google.com/apikey or wait until tomorrow for the quota to reset.");
    }

    const parsedResult = JSON.parse(responseText) as AnalysisResult;

    // --- Phase 2: Hybrid NLP Integration ---
    // Extract skills deterministically from generated resume + input text
    const deterministicSkills = extractSkillsDeterministically(
      (parsedResult.optimizedResumeMarkdown || "") + "\n" + resumeText,
      jobDescription
    );

    // Merge deterministic skills if LLM output was incomplete
    if (deterministicSkills.hardSkills.length > 0) {
      const mergedHardSkillsMap = new Map<string, { skill: string; found: boolean; importance: 'High' | 'Medium' | 'Low' }>();
      parsedResult.hardSkills.forEach((s) => mergedHardSkillsMap.set(s.skill.toLowerCase(), s));
      deterministicSkills.hardSkills.forEach((s) => {
        if (!mergedHardSkillsMap.has(s.skill.toLowerCase())) {
          mergedHardSkillsMap.set(s.skill.toLowerCase(), s);
        }
      });
      parsedResult.hardSkills = Array.from(mergedHardSkillsMap.values());
    }

    if (deterministicSkills.softSkills.length > 0) {
      const mergedSoftSkillsMap = new Map<string, { skill: string; found: boolean; importance: 'High' | 'Medium' | 'Low' }>();
      parsedResult.softSkills.forEach((s) => mergedSoftSkillsMap.set(s.skill.toLowerCase(), s));
      deterministicSkills.softSkills.forEach((s) => {
        if (!mergedSoftSkillsMap.has(s.skill.toLowerCase())) {
          mergedSoftSkillsMap.set(s.skill.toLowerCase(), s);
        }
      });
      parsedResult.softSkills = Array.from(mergedSoftSkillsMap.values());
    }

    return parsedResult;

  } catch (error) {
    console.error("Analysis Failed:", error);
    throw error;
  }
};
