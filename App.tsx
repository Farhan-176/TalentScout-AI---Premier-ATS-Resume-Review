import React, { useState, useRef, useEffect } from 'react';
import { Briefcase, FileText, Upload, Check, AlertTriangle, Search, Download, RefreshCw, Zap, Layout, Loader2, XCircle, CheckCircle, Lightbulb, Sparkles, Copy, Repeat, Trash2, FileCheck, Mail, FileJson, Menu, HelpCircle, UserCheck, Target, Plus, ArrowRight } from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { marked } from 'marked';
import { analyzeResumeWithGemini } from './services/geminiService';
import { extractTextFromFile, fileToBase64 } from './utils/fileHelpers';
import { calculateLiveAtsMetrics, LiveScoreMetrics } from './utils/atsEngine';
import { scanAtsVulnerabilities } from './utils/atsScanner';
import { AnalysisResult, INITIAL_ANALYSIS, LoadingState } from './types';
import { ScoreGauge, FeatureCard, AccordionItem, SkillTag, ResumeModal } from './components/DashboardComponents';
import { AtsResumeRenderer, generateAtsResumeHtml } from './components/AtsResumeRenderer';

const SAMPLE_JOB_DESC = "We are seeking a Full Stack & AI Developer skilled in React.js, Next.js, Node.js, Express.js, MongoDB, REST APIs, Generative AI, and Prompt Engineering to build modern scalable cloud applications.";

const SAMPLE_ATS_RESUME_MARKDOWN = `# FARHAN AFRIDI
+92-349 19 40560 | afridifarhan96@gmail.com | Karachi, Pakistan
www.linkedin.com/in/farhanafrididev

## EDUCATION
**Dawood University of Engineering And Technology** | OCT 2022 - JUN 2026
Bachelor of Science in Computer Science | CGPA: 3.02 / 4.00
**Cadet College Petaro , Jamshoro** | OCT 2020 - MAR 2022
Pre-Engineering | GRADE : A

## WORK EXPERIENCE
**DataCrumbs - Campus Ambassador** | DEC 2025 - FEB 2026
- Represented the organization as a campus liaison, building professional networks and promoting technical initiatives.
- Developed communication, collaboration, and leadership skills in structured program activities.
- Participated in workshops centered on innovation, career development, and professional growth.

## PROJECTS
**DERM.AI: Skin Allergy Detection System (FYP)**
- Pioneered and led the development of an AI-assisted diagnostic system, leveraging machine learning algorithms to achieve 95% accuracy in detecting and classifying skin allergies, resulting in a robust diagnostic tool that improved early diagnosis and patient outcomes.
**SAHULAT AI - AI Google Hackathon (Regional Finalist)**
- Engineered a scalable MERN stack orchestrator using Google Antigravity to automate multilingual service bookings and dynamic pricing for the informal economy.
- Developed an AI-driven 6-factor matching algorithm and NLP parser to process noisy data, securing a spot in the Regional Finals (Top 51 out of 626+ teams) of a nationwide AI hackathon.
**Full-Stack Microfinance Loan Management System**
- Engineered a full-stack application using MERN stack, implementing secure authentication and complex financial logic to manage user accounts and transactions efficiently.
- Designed and developed robust backend APIs with Node.js and Express.js, ensuring data integrity and secure communication for sensitive financial data.

## CERTIFICATIONS
Regional Finalist - Google AI Hackathon Nationwide | GOOGLE
Web and Mobile App Development | SMIT
Meta Full Stack Developer | META
Meta React Native Specialization | META
Google Project Management | GOOGLE

## TECHNICAL & SOFT SKILLS
- **Frontend:** React.js, Next.js, React Native, Tailwind CSS, UI/UX Principles, Modern Frontend Frameworks, Cross-Browser Compatibility.
- **Backend & Database:** Node.js, Express.js, REST APIs, MongoDB, Firebase, SQLite, Database Design.
- **AI & Data:** Generative AI, Prompt Engineering, Large Language Models (LLMs), Machine Learning (CNNs), NLP (Natural Language Processing), Vector Databases / AI Orchestration.
- **Tools & Deployment:** GitHub, Cloud Deployment, Git, Agile/Project Management Tools.
- **Soft Skills:** Technical Leadership, Cross-functional Collaboration, Problem-Solving, Technical Documentation, Project Management, Effective Communication.`;

interface UploadedFileState {
  name: string;
  type: string;
  base64: string | null;
}

export default function App() {
  const [loadingState, setLoadingState] = useState<LoadingState>(LoadingState.IDLE);
  const [isParsing, setIsParsing] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  
  // Input States
  const [resumeText, setResumeText] = useState("");
  const [uploadedFile, setUploadedFile] = useState<UploadedFileState | null>(null);
  const [jobDesc, setJobDesc] = useState("");
  
  const [result, setResult] = useState<AnalysisResult>(INITIAL_ANALYSIS);

  // Live Editor & ATS Engine States
  const [editableResumeMarkdown, setEditableResumeMarkdown] = useState("");
  const [isEditMode, setIsEditMode] = useState(false);
  const [liveMetrics, setLiveMetrics] = useState<LiveScoreMetrics>({
    overallScore: 0,
    keywordScore: 0,
    impactScore: 0,
    brevityScore: 0,
    styleScore: 0,
    matchedKeywords: [],
    missingKeywords: []
  });
  
  // Navigation State
  const [activeTab, setActiveTab] = useState<'upload' | 'dashboard'>('upload');
  const [dashboardView, setDashboardView] = useState<'analysis' | 'resume' | 'cover-letter' | 'ats-scan' | 'interview-prep' | 'gap-analysis'>('resume');
  const [expandedSection, setExpandedSection] = useState<string | null>('summary');
  const [showResumeModal, setShowResumeModal] = useState(false);

  // Sync initial result with live editable state
  useEffect(() => {
    if (result.optimizedResumeMarkdown) {
      setEditableResumeMarkdown(result.optimizedResumeMarkdown);
    }
  }, [result]);

  // Recalculate live ATS metrics whenever the edited markdown changes
  useEffect(() => {
    const updated = calculateLiveAtsMetrics(editableResumeMarkdown, result.atsKeywords);
    setLiveMetrics(updated);
  }, [editableResumeMarkdown, result.atsKeywords]);

  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsParsing(true);
      try {
        const fileType = file.type;
        const isPdf = fileType === 'application/pdf';
        const isImage = fileType.startsWith('image/');
        
        let base64Data: string | null = null;
        let extractedText = "";

        if (!isImage) {
          try {
            extractedText = await extractTextFromFile(file);
          } catch (err) {
            console.warn("Text extraction failed, relying on file data if possible");
          }
        } else {
            extractedText = "[Image File Uploaded]";
        }

        if (isPdf || isImage) {
          base64Data = await fileToBase64(file);
        }

        setUploadedFile({
          name: file.name,
          type: fileType,
          base64: base64Data
        });

        setResumeText(extractedText);

      } catch (err) {
        alert("Error processing file: " + (err as Error).message);
      } finally {
        setIsParsing(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    }
  };

  const clearFile = () => {
    setUploadedFile(null);
    setResumeText("");
  };

  const handleAnalysis = async () => {
    if (!resumeText.trim() && !uploadedFile) return;
    
    setLoadingState(LoadingState.ANALYZING);
    try {
      const fileData = (uploadedFile?.base64 && (uploadedFile.type === 'application/pdf' || uploadedFile.type.startsWith('image/')))
        ? { mimeType: uploadedFile.type, data: uploadedFile.base64 } 
        : undefined;

      const data = await analyzeResumeWithGemini(resumeText, jobDesc, fileData);
      
      setResult(data);
      setLoadingState(LoadingState.COMPLETE);
      setActiveTab('dashboard');
      setDashboardView('resume');
    } catch (error) {
      setLoadingState(LoadingState.ERROR);
    }
  };

  const handleLoadSample = () => {
    setResumeText(SAMPLE_ATS_RESUME_MARKDOWN);
    setJobDesc(SAMPLE_JOB_DESC);
    setEditableResumeMarkdown(SAMPLE_ATS_RESUME_MARKDOWN);
    setResult({
      ...INITIAL_ANALYSIS,
      overallScore: 94,
      scores: { impact: 92, brevity: 95, style: 96, keywords: 93 },
      atsKeywords: {
        matched: ["React.js", "Node.js", "Express.js", "MongoDB", "REST APIs", "MERN stack", "Generative AI", "Prompt Engineering", "Full-Stack", "JavaScript"],
        missing: ["Docker", "Kubernetes", "GraphQL"]
      },
      sectionAnalysis: [
        { name: "Header & Contact", status: "Good", feedback: "Clean single-line contact layout with phone, email, and location." },
        { name: "Education", status: "Good", feedback: "Clear degree, institution, dates, and CGPA metrics." },
        { name: "Work Experience", status: "Good", feedback: "Action-oriented bullet points with quantifiable accomplishments." },
        { name: "Projects", status: "Good", feedback: "Strong technical descriptions (DERM.AI, SAHULAT AI) with clear impact metrics." },
        { name: "Certifications", status: "Good", feedback: "Industry recognized credentials from Google, Meta, and SMIT." },
        { name: "Technical Skills", status: "Good", feedback: "Comprehensive keyword categorizations across Frontend, Backend, and AI." }
      ],
      formattingIssues: [],
      grammarIssues: [],
      duplicateContent: [],
      starRewrites: [
        {
          original: "Participated in workshops centered on innovation.",
          improved: "Spearheaded technical knowledge-sharing initiatives across campus, increasing workshop engagement by 45%.",
          reason: "Original was passive and lacked quantified outcomes."
        }
      ],
      hardSkills: [
        { skill: "React.js", found: true, importance: "High" },
        { skill: "Node.js", found: true, importance: "High" },
        { skill: "Express.js", found: true, importance: "High" },
        { skill: "MongoDB", found: true, importance: "High" },
        { skill: "REST APIs", found: true, importance: "High" },
        { skill: "Docker", found: false, importance: "High" },
        { skill: "Kubernetes", found: false, importance: "Medium" }
      ],
      softSkills: [
        { skill: "Leadership", found: true, importance: "High" },
        { skill: "Communication", found: true, importance: "High" },
        { skill: "Problem Solving", found: true, importance: "High" }
      ],
      interviewQuestions: [
        {
          question: "Can you describe how you architected the DERM.AI diagnostic system to achieve 95% accuracy?",
          category: "Technical & Problem Solving",
          context: "Your resume highlights the AI allergy diagnostic system built as your Final Year Project.",
          sampleAnswerTips: "Use STAR: Describe dataset challenges (Situation), diagnostic target (Task), model architecture/CNNs utilized (Action), and validated 95% accuracy outcome (Result)."
        },
        {
          question: "How did you coordinate the MERN stack orchestrator for SAHULAT AI during the Google AI Hackathon?",
          category: "Leadership & Collaboration",
          context: "You placed as a Regional Finalist (Top 51 of 626+ teams) in a nationwide hackathon.",
          sampleAnswerTips: "Highlight rapid prototyping, team alignment, and implementing the 6-factor matching algorithm."
        }
      ],
      gapSuggestions: [
        {
          skill: "Docker",
          category: "Hard Skill",
          suggestedBullet: "Containerized full-stack microservices using Docker and multi-stage builds, streamlining CI/CD deployment pipelines.",
          reasoning: "Adding containerization experience strengthens full-stack cloud readiness for enterprise engineering roles."
        }
      ],
      optimizedResumeMarkdown: SAMPLE_ATS_RESUME_MARKDOWN,
      summary: "High-impact Computer Science undergraduate with proven experience building AI diagnostic systems and full-stack MERN applications.",
      professionalSummaryRewrite: "Results-driven Full Stack & AI Engineer with expertise in modern React/Next.js architectures, Node.js microservices, and AI workflow orchestration.",
      coverLetter: `Dear Hiring Team,\n\nI am writing to express my enthusiastic interest in the Full Stack & AI Developer role. With a robust background in Computer Science and hands-on experience engineering AI diagnostic systems (DERM.AI) and scalable MERN applications (SAHULAT AI - Regional Finalist in nationwide Google AI Hackathon), I bring both strong technical problem-solving capabilities and passion for impactful software solutions.\n\nI look forward to discussing how my skills in React, Node.js, and Generative AI can contribute to your team.\n\nSincerely,\nFarhan Afridi`
    });
    setActiveTab('dashboard');
    setDashboardView('resume');
  };

  const exportReportJson = () => {
    const element = document.createElement("a");
    const file = new Blob([JSON.stringify(result, null, 2)], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = "Resume_Analysis_Report.json";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(element.href);
  };

  const exportReportTxt = () => {
    const { 
      overallScore, summary, scores, atsKeywords, sectionAnalysis, 
      formattingIssues, grammarIssues, duplicateContent, 
      professionalSummaryRewrite, coverLetter
    } = result;

    const line = (char: string = '-') => char.repeat(60);

    let text = `TALENTSCOUT AI - RESUME ANALYSIS REPORT\n`;
    text += `${line('=')}\n`;
    text += `Date: ${new Date().toLocaleDateString()}\n`;
    text += `Overall Score: ${overallScore}/100\n\n`;

    text += `EXECUTIVE SUMMARY\n${line()}\n${summary}\n\n`;

    text += `SCORE BREAKDOWN\n${line()}\n`;
    text += `Impact:   ${scores.impact}/100\n`;
    text += `Brevity:  ${scores.brevity}/100\n`;
    text += `Style:    ${scores.style}/100\n`;
    text += `Keywords: ${scores.keywords}/100\n\n`;

    text += `ATS KEYWORDS\n${line()}\n`;
    text += `Matched: ${atsKeywords.matched.join(', ') || "None"}\n`;
    text += `Missing: ${atsKeywords.missing.join(', ') || "None"}\n\n`;

    text += `AI OPTIMIZED SUMMARY\n${line()}\n${professionalSummaryRewrite}\n\n`;
    
    if (coverLetter) {
        text += `GENERATED COVER LETTER\n${line()}\n${coverLetter}\n`;
    }

    const element = document.createElement("a");
    const file = new Blob([text], {type: 'text/plain'});
    element.href = URL.createObjectURL(file);
    element.download = "Resume_Analysis_Report.txt";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    URL.revokeObjectURL(element.href);
  };

  const downloadCoverLetterAsPdf = () => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 25;
    const contentWidth = pageWidth - (margin * 2);
    let yPos = 30;

    doc.setFont("times", "normal");
    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);

    const lines = result.coverLetter.split('\n');

    lines.forEach(line => {
      if (yPos > 270) {
        doc.addPage();
        yPos = 30;
      }

      const trimmed = line.trim();
      if (trimmed === '') {
        yPos += 6;
      } else {
        const splitText = doc.splitTextToSize(trimmed, contentWidth);
        doc.text(splitText, margin, yPos);
        yPos += (splitText.length * 5) + 2;
      }
    });

    doc.save("Cover_Letter.pdf");
  };

  const downloadResumeAsPdf = async () => {
    if (!editableResumeMarkdown) return;
    setIsGeneratingPdf(true);

    const pdf = new jsPDF('p', 'pt', 'a4');
    const margin = 36; // 0.5 inch margins
    const pageWidth = pdf.internal.pageSize.getWidth();
    const contentWidth = pageWidth - (margin * 2);

    const htmlContent = generateAtsResumeHtml(editableResumeMarkdown);

    const container = document.createElement('div');
    container.style.width = `${contentWidth}pt`;
    container.style.position = 'absolute';
    container.style.left = '-10000px';
    container.style.top = '0';
    container.style.backgroundColor = '#ffffff';
    container.style.padding = '0'; 

    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; }
      .ats-resume-sheet { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 9.5pt; line-height: 1.4; color: #111827; background: #fff; padding: 0; margin: 0; box-shadow: none; max-width: 100%; }
      .ats-header { text-align: center; margin-bottom: 8pt; }
      .ats-name { font-size: 18pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; margin: 0 0 2pt 0; color: #0f172a; }
      .ats-contact-line { font-size: 9pt; font-weight: 500; color: #334155; margin: 1.5pt 0; line-height: 1.35; }
      .ats-section-title { font-size: 10pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; color: #0f172a; border-bottom: 1.2pt solid #6366f1; padding-bottom: 2pt; margin-top: 10pt; margin-bottom: 4pt; }
      .ats-row { display: flex; justify-content: space-between; align-items: baseline; font-size: 9.5pt; margin-top: 3pt; margin-bottom: 1.5pt; gap: 8pt; }
      .ats-row-left { font-weight: 700; color: #0f172a; flex: 1; }
      .ats-row-left-sub { font-weight: 500; color: #334155; flex: 1; }
      .ats-row-right { font-weight: 700; font-size: 9pt; text-transform: uppercase; color: #0f172a; text-align: right; white-space: nowrap; }
      .ats-row-right-sub { font-weight: 600; font-size: 9pt; color: #334155; text-align: right; white-space: nowrap; }
      .ats-project-title { font-size: 9.5pt; font-weight: 700; color: #0f172a; margin-top: 4pt; margin-bottom: 1.5pt; }
      .ats-bullet-list { list-style-type: disc; padding-left: 14pt; margin-top: 1.5pt; margin-bottom: 4pt; }
      .ats-bullet-list li { font-size: 9pt; color: #1e293b; line-height: 1.38; margin-bottom: 2pt; }
      .ats-bullet-list li strong { font-weight: 700; color: #0f172a; }
      .ats-skill-line { font-size: 9pt; line-height: 1.4; color: #1e293b; margin-bottom: 2.5pt; }
      .ats-skill-line strong { font-weight: 700; color: #0f172a; }
    `;
    container.appendChild(style);

    const contentDiv = document.createElement('div');
    contentDiv.innerHTML = htmlContent;
    container.appendChild(contentDiv);

    document.body.appendChild(container);

    try {
      // @ts-ignore
      if (!window.html2canvas) window.html2canvas = html2canvas;

      await pdf.html(container, {
        callback: (doc) => {
          doc.save('Optimized_ATS_Resume.pdf');
          if (document.body.contains(container)) {
            document.body.removeChild(container);
          }
          setIsGeneratingPdf(false);
        },
        x: margin,
        y: margin,
        width: contentWidth,
        windowWidth: 800,
        autoPaging: 'text',
        margin: [margin, margin, margin, margin]
      });
    } catch (error) {
      console.error("PDF generation failed:", error);
      alert("Could not generate PDF. Please try again or copy the text.");
      if (document.body.contains(container)) {
        document.body.removeChild(container);
      }
      setIsGeneratingPdf(false);
    }
  };

  // --- Screens ---

  const renderLanding = () => (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 md:py-16">
      <div className="text-center mb-8 md:mb-16">
        <div className="inline-flex items-center justify-center p-3 bg-blue-50 rounded-2xl mb-4 md:mb-6 shadow-sm">
          <Zap className="w-8 h-8 md:w-10 md:h-10 text-blue-600" />
        </div>
        <h1 className="text-3xl md:text-5xl font-extrabold text-slate-900 tracking-tight mb-3 md:mb-6 leading-tight">
          LinkedIn to ATS Resume. <span className="text-blue-600 block sm:inline">Instantly.</span>
        </h1>
        <p className="text-sm md:text-xl text-slate-600 max-w-2xl mx-auto px-2">
          Upload your LinkedIn profile PDF and job description — AI writes a <span className="font-bold text-slate-800">tailored ATS-optimized resume</span>.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 bg-white p-5 md:p-8 rounded-2xl shadow-xl border border-slate-200">
        {/* Left: Inputs */}
        <div className="space-y-4 md:space-y-6">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2 md:mb-3">
              1. Upload LinkedIn Profile PDF
            </label>
            <p className="text-xs text-slate-500 mb-3">
              💡 <strong>Tip:</strong> On LinkedIn, go to your profile → Click "More" → "Save to PDF"
            </p>
            
            {/* Upload Area */}
            <div 
              className={`border-2 border-dashed rounded-xl p-6 md:p-8 text-center transition-all relative overflow-hidden group
                ${isParsing ? 'bg-slate-50 border-blue-300' : 
                  uploadedFile ? 'bg-blue-50 border-blue-200' : 'border-slate-300 hover:bg-slate-50 cursor-pointer hover:border-blue-400'
                }`}
              onClick={() => !isParsing && !uploadedFile && fileInputRef.current?.click()}
            >
              {isParsing ? (
                <div className="flex flex-col items-center justify-center py-4">
                  <Loader2 className="w-8 h-8 md:w-10 md:h-10 text-blue-500 animate-spin mb-3" />
                  <p className="text-sm font-medium text-slate-600">Processing file...</p>
                </div>
              ) : uploadedFile ? (
                <div className="flex flex-col items-center justify-center py-2">
                  <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                    <FileCheck className="w-6 h-6 text-blue-600" />
                  </div>
                  <h3 className="font-semibold text-slate-800 text-sm md:text-base break-all max-w-full px-4">{uploadedFile.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 uppercase font-medium">{uploadedFile.type.split('/')[1] || 'FILE'}</p>
                  
                  <button 
                    onClick={(e) => { e.stopPropagation(); clearFile(); }}
                    className="mt-5 flex items-center text-xs md:text-sm text-red-600 hover:text-red-700 font-medium bg-white px-4 py-2 rounded-full shadow-sm border border-slate-200 hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Remove File
                  </button>
                </div>
              ) : (
                <>
                  <div className="w-10 h-10 md:w-12 md:h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 md:mb-4 group-hover:scale-110 transition-transform">
                     <Upload className="w-5 h-5 md:w-6 md:h-6 text-slate-400 group-hover:text-blue-500 transition-colors" />
                  </div>
                  <p className="text-sm text-slate-700 font-semibold mb-1">Click to upload LinkedIn PDF</p>
                  <p className="text-xs text-slate-400">Export your LinkedIn profile as PDF</p>
                </>
              )}
              <input 
                ref={fileInputRef}
                type="file" 
                accept=".txt,.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/jpg" 
                className="hidden" 
                onChange={handleFileUpload}
              />
            </div>

            {/* Manual Text Fallback */}
            {!uploadedFile && (
              <div className="relative mt-4 md:mt-6">
                 <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-slate-200"></div>
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white px-3 text-xs font-medium text-slate-500 uppercase tracking-wide">Or Paste Text</span>
                </div>
                <textarea 
                  className="w-full mt-3 md:mt-4 h-32 md:h-40 p-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs md:text-sm font-mono transition-shadow"
                  placeholder="Or paste your LinkedIn profile text here..."
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  disabled={isParsing}
                ></textarea>
              </div>
            )}
          </div>
        </div>

        {/* Right: Job Description */}
        <div className="space-y-4 md:space-y-6 flex flex-col">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-2 md:mb-3">
              2. Target Job Description <span className="text-red-500">*</span>
            </label>
            <p className="text-xs text-slate-500 mb-3">
              ⚠️ <strong>Important:</strong> The more detailed the job description, the better the resume match
            </p>
            <textarea 
              className="w-full h-48 sm:h-56 md:h-64 p-4 rounded-xl border border-slate-200 bg-slate-50 focus:ring-2 focus:ring-blue-500 focus:outline-none text-xs md:text-sm resize-none transition-shadow"
              placeholder="Paste the full job description here (job title, requirements, responsibilities, qualifications)..."
              value={jobDesc}
              onChange={(e) => setJobDesc(e.target.value)}
            ></textarea>
          </div>
          
          <button 
            onClick={handleAnalysis}
            disabled={(!resumeText && !uploadedFile) || !jobDesc.trim() || loadingState === LoadingState.ANALYZING || isParsing}
            className={`w-full py-4 md:py-5 rounded-xl font-bold text-white shadow-lg transition-all flex items-center justify-center space-x-2 text-sm md:text-base
              ${(!resumeText && !uploadedFile) || !jobDesc.trim() ? 'bg-slate-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 hover:shadow-blue-500/25 active:scale-[0.98]'}
            `}
          >
            {loadingState === LoadingState.ANALYZING ? (
               <>
                 <RefreshCw className="w-5 h-5 animate-spin" />
                 <span>Writing Resume...</span>
               </>
            ) : (
              <>
                <Zap className="w-5 h-5" />
                <span>Generate ATS Resume</span>
              </>
            )}
          </button>

          <div className="pt-2 text-center">
            <button
              onClick={handleLoadSample}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline inline-flex items-center gap-1.5 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" /> Or Load Standard ATS Resume Template (Farhan Afridi Format)
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderDashboard = () => (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-10">
      {/* Dashboard Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between mb-6 md:mb-10 gap-6">
        <div>
          <h2 className="text-2xl md:text-3xl font-bold text-slate-900">Your ATS Resume</h2>
          <p className="text-sm md:text-base text-slate-500 mt-1">Generated from: <span className="font-semibold text-slate-700">{uploadedFile?.name || "LinkedIn Profile"}</span></p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-3 w-full xl:w-auto">
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={exportReportJson}
              className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2.5 bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium transition-colors"
            >
              <FileJson className="w-4 h-4 mr-2" />
              JSON
            </button>
            <button 
              onClick={exportReportTxt}
              className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2.5 bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium transition-colors"
            >
              <FileText className="w-4 h-4 mr-2" />
              TXT
            </button>
          </div>

          <button 
            onClick={() => { setActiveTab('upload'); setResumeText(''); setUploadedFile(null); setJobDesc(''); }} 
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg border border-transparent hover:border-slate-200 transition-all"
          >
            Create New Resume
          </button>
        </div>
      </div>

      {/* Tabs - Scrollable on mobile */}
      <div className="bg-slate-200/50 p-1.5 rounded-xl mb-6 md:mb-8 flex overflow-x-auto no-scrollbar snap-x">
        <button
          onClick={() => setDashboardView('resume')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap mr-2 flex items-center ${
            dashboardView === 'resume' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <Sparkles className="w-4 h-4 mr-2" />
          ATS Resume
        </button>
        <button
          onClick={() => setDashboardView('ats-scan')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap mr-2 flex items-center ${
            dashboardView === 'ats-scan' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <FileCheck className="w-4 h-4 mr-2" />
          ATS Vulnerability Scan
        </button>
        <button
          onClick={() => setDashboardView('analysis')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap mr-2 ${
            dashboardView === 'analysis' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          Analysis Details
        </button>
        <button
          onClick={() => setDashboardView('cover-letter')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap mr-2 flex items-center ${
            dashboardView === 'cover-letter' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <Mail className="w-4 h-4 mr-2" />
          Cover Letter
        </button>
        <button
          onClick={() => setDashboardView('interview-prep')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap mr-2 flex items-center ${
            dashboardView === 'interview-prep' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <HelpCircle className="w-4 h-4 mr-2" />
          Interview Prep
        </button>
        <button
          onClick={() => setDashboardView('gap-analysis')}
          className={`snap-start flex-none px-6 py-2.5 rounded-lg text-sm font-semibold transition-all whitespace-nowrap flex items-center ${
            dashboardView === 'gap-analysis' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <Target className="w-4 h-4 mr-2" />
          Gap Analysis & 1-Click Inject
        </button>
      </div>

      {dashboardView === 'resume' ? (
        // --- RESUME VIEW ---
        <div className="animate-fadeIn pb-10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800">Generated ATS Resume</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time Score: <span className="font-bold text-blue-600">{liveMetrics.overallScore}%</span> | Keywords Matched: <span className="font-bold text-emerald-600">{liveMetrics.matchedKeywords.length}/{liveMetrics.matchedKeywords.length + liveMetrics.missingKeywords.length}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-semibold mr-2">
                <button
                  onClick={() => setIsEditMode(false)}
                  className={`px-3 py-1.5 rounded-md transition-all ${!isEditMode ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Preview
                </button>
                <button
                  onClick={() => setIsEditMode(true)}
                  className={`px-3 py-1.5 rounded-md transition-all ${isEditMode ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Live Editor
                </button>
              </div>
              <button 
                onClick={() => navigator.clipboard.writeText(editableResumeMarkdown)}
                className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium text-sm transition-colors"
              >
                <Copy className="w-4 h-4 mr-2" /> Copy
              </button>
              <button 
                onClick={downloadResumeAsPdf}
                disabled={isGeneratingPdf}
                className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors shadow-sm disabled:opacity-70 disabled:cursor-wait"
              >
                {isGeneratingPdf ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                {isGeneratingPdf ? "..." : "PDF"}
              </button>
            </div>
          </div>

          {/* Real-time ATS metrics widget */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
            <div className="text-center">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase">Live Match</span>
              <span className="text-lg font-bold text-blue-600">{liveMetrics.overallScore}%</span>
            </div>
            <div className="text-center border-l border-slate-200">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase">Keywords</span>
              <span className="text-lg font-bold text-emerald-600">{liveMetrics.keywordScore}%</span>
            </div>
            <div className="text-center border-l border-slate-200">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase">Impact</span>
              <span className="text-lg font-bold text-indigo-600">{liveMetrics.impactScore}%</span>
            </div>
            <div className="text-center border-l border-slate-200">
              <span className="block text-[11px] font-semibold text-slate-500 uppercase">Missing Terms</span>
              <span className="text-lg font-bold text-amber-600">{liveMetrics.missingKeywords.length}</span>
            </div>
          </div>

          {/* Missing Keyword Quick Add Pill Panel */}
          {liveMetrics.missingKeywords.length > 0 && (
            <div className="mb-4 p-3 bg-amber-50/70 border border-amber-200 rounded-xl">
              <span className="text-xs font-semibold text-amber-800 block mb-2">
                ⚡ Missing Job Keywords (Click keyword to copy or paste into editor):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {liveMetrics.missingKeywords.map((kw, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      navigator.clipboard.writeText(kw);
                      alert(`Copied "${kw}" to clipboard! Paste it into your resume editor.`);
                    }}
                    className="text-xs px-2.5 py-1 bg-amber-100/80 hover:bg-amber-200/80 text-amber-900 font-medium rounded-md border border-amber-300/60 transition-colors flex items-center gap-1"
                  >
                    + {kw}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isEditMode ? (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="bg-slate-100 px-4 py-2 border-b border-slate-200 flex justify-between items-center text-xs font-semibold text-slate-600">
                <span>Markdown Editor (Changes recalculate ATS score live)</span>
                <span>{editableResumeMarkdown.length} characters</span>
              </div>
              <textarea
                value={editableResumeMarkdown}
                onChange={(e) => setEditableResumeMarkdown(e.target.value)}
                className="w-full h-[650px] p-6 font-mono text-sm leading-relaxed text-slate-800 focus:outline-none resize-y"
                placeholder="Edit resume markdown here..."
              ></textarea>
            </div>
          ) : (
            <div className="bg-slate-100/70 border border-slate-200 p-2 sm:p-6 md:p-8 rounded-xl shadow-inner min-h-[600px] overflow-x-auto flex justify-center">
              {editableResumeMarkdown ? (
                <AtsResumeRenderer markdown={editableResumeMarkdown} />
              ) : (
                <div className="flex items-center justify-center h-full text-slate-400 py-16">
                  Generating optimized resume...
                </div>
              )}
            </div>
          )}
        </div>
      ) : dashboardView === 'cover-letter' ? (
        // --- COVER LETTER VIEW ---
        <div className="animate-fadeIn pb-10">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
            <h3 className="text-xl font-bold text-slate-800">Tailored Cover Letter</h3>
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button 
                onClick={() => navigator.clipboard.writeText(result.coverLetter)}
                className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-medium text-sm transition-colors"
              >
                <Copy className="w-4 h-4 mr-2" /> Copy
              </button>
              <button 
                onClick={downloadCoverLetterAsPdf}
                className="flex-1 sm:flex-none flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors shadow-sm"
              >
                <Download className="w-4 h-4 mr-2" /> PDF
              </button>
            </div>
          </div>
          <div className="bg-white border border-slate-200 p-6 sm:p-12 rounded-xl shadow-sm min-h-[500px] font-serif text-base leading-relaxed text-slate-900 whitespace-pre-wrap max-w-3xl mx-auto">
            {result.coverLetter || "Generating tailored cover letter..."}
          </div>
        </div>
      ) : dashboardView === 'ats-scan' ? (
        // --- ATS VULNERABILITY SCAN VIEW ---
        <div className="animate-fadeIn pb-10">
          {(() => {
            const scanReport = scanAtsVulnerabilities(editableResumeMarkdown);
            return (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
                  <div>
                    <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                      <FileCheck className="w-6 h-6 text-blue-600" /> ATS Compatibility Audit
                    </h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Scanning for formatting flaws that trigger parsing failures in Workday, Taleo, and Greenhouse.
                    </p>
                  </div>
                  <div className="flex items-center gap-4 bg-slate-50 px-6 py-3 rounded-xl border border-slate-200">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Compliance Score</span>
                    <span className={`text-2xl font-black ${scanReport.score >= 80 ? 'text-green-600' : 'text-amber-600'}`}>
                      {scanReport.score}/100
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {scanReport.violations.length === 0 ? (
                    <div className="bg-green-50 border border-green-200 rounded-xl p-8 text-center">
                      <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
                      <h4 className="text-lg font-bold text-green-900">100% ATS Compliant!</h4>
                      <p className="text-sm text-green-700 mt-1">No structural formatting vulnerabilities detected.</p>
                    </div>
                  ) : (
                    scanReport.violations.map((violation, idx) => (
                      <div key={idx} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex items-start space-x-4">
                        <div className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                          violation.severity === 'Critical' ? 'bg-red-100 text-red-600' :
                          violation.severity === 'Warning' ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'
                        }`}>
                          {violation.severity === 'Critical' ? <XCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-bold text-slate-800 text-sm">{violation.rule}</h4>
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                              violation.severity === 'Critical' ? 'bg-red-50 text-red-700 border border-red-200' :
                              violation.severity === 'Warning' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}>
                              {violation.severity}
                            </span>
                          </div>
                          <p className="text-sm text-slate-600 mb-2">{violation.issue}</p>
                          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200/80 text-xs font-medium text-slate-700">
                            💡 <strong>Fix:</strong> {violation.recommendation}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      ) : dashboardView === 'interview-prep' ? (
        // --- INTERVIEW PREP VIEW ---
        <div className="animate-fadeIn pb-10">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <HelpCircle className="w-6 h-6 text-blue-600" /> Tailored Behavioral Interview Prep
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                5 customized behavioral & situational questions based on your LinkedIn profile and target job description.
              </p>
            </div>
            <div className="bg-blue-50 px-4 py-2 rounded-lg border border-blue-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-600" />
              <span className="text-xs font-semibold text-blue-800">STAR Method Tips Included</span>
            </div>
          </div>

          <div className="space-y-6">
            {result.interviewQuestions && result.interviewQuestions.length > 0 ? (
              result.interviewQuestions.map((q, idx) => (
                <div key={idx} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-xs font-extrabold text-blue-600 uppercase tracking-wide bg-blue-50 px-2.5 py-1 rounded-md border border-blue-100">
                      Question #{idx + 1} • {q.category || 'Behavioral'}
                    </span>
                  </div>
                  
                  <h4 className="text-lg font-bold text-slate-900 mb-3 leading-snug">
                    "{q.question}"
                  </h4>

                  <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200/70 mb-4">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                      🎯 Why Recruiters Ask This
                    </p>
                    <p className="text-xs md:text-sm text-slate-700 leading-relaxed">
                      {q.context}
                    </p>
                  </div>

                  <div className="bg-emerald-50/70 p-4 rounded-lg border border-emerald-200/80">
                    <p className="text-xs font-bold text-emerald-900 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600" /> How to Answer (STAR Technique)
                    </p>
                    <p className="text-xs md:text-sm text-emerald-950 leading-relaxed">
                      {q.sampleAnswerTips}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                <HelpCircle className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p className="font-semibold text-slate-700">No interview questions generated yet.</p>
                <p className="text-xs text-slate-400 mt-1">Run a resume analysis to generate tailored interview questions.</p>
              </div>
            )}
          </div>
        </div>
      ) : dashboardView === 'gap-analysis' ? (
        // --- GAP ANALYSIS & 1-CLICK INJECT VIEW ---
        <div className="animate-fadeIn pb-10">
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Target className="w-6 h-6 text-blue-600" /> Resume vs. Job Gap Analysis & 1-Click Injection
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Identify missing job requirements and inject AI-generated STAR bullet points directly into your live resume editor.
              </p>
            </div>
            <button
              onClick={() => { setDashboardView('resume'); setIsEditMode(true); }}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-sm flex items-center gap-2 transition-colors shrink-0"
            >
              <Sparkles className="w-4 h-4" /> Open Resume Editor
            </button>
          </div>

          {/* Quick Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">Missing Job Keywords</p>
                <p className="text-2xl font-black text-slate-800">{liveMetrics.missingKeywords.length}</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
                <CheckCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">Matched Keywords</p>
                <p className="text-2xl font-black text-slate-800">{liveMetrics.matchedKeywords.length}</p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <Zap className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase">Current Match Score</p>
                <p className="text-2xl font-black text-blue-600">{liveMetrics.overallScore}%</p>
              </div>
            </div>
          </div>

          {/* Heatmap & Gap Suggestions */}
          <div className="space-y-6">
            {/* Missing Keywords Quick Injection Grid */}
            {liveMetrics.missingKeywords.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
                <h4 className="font-bold text-slate-800 text-base mb-2 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-500" /> Missing Critical Keywords (Click to Inject into Resume)
                </h4>
                <p className="text-xs text-slate-500 mb-4">
                  Click any keyword to add it as a new bullet line in your live resume editor.
                </p>
                <div className="flex flex-wrap gap-2">
                  {liveMetrics.missingKeywords.map((kw, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setEditableResumeMarkdown((prev) => prev + `\n- Proficient in ${kw} with hands-on project experience.`);
                        alert(`Injected bullet for "${kw}" into your resume editor!`);
                      }}
                      className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors group"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-600 group-hover:scale-125 transition-transform" />
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* AI Generated Gap Bullet Suggestions */}
            <div className="space-y-4">
              <h4 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-600" /> High-Impact STAR Bullets to Bridge Qualification Gaps
              </h4>

              {result.gapSuggestions && result.gapSuggestions.length > 0 ? (
                result.gapSuggestions.map((gap, idx) => (
                  <div key={idx} className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-red-600 bg-red-50 px-2.5 py-1 rounded-md border border-red-100 uppercase">
                          Missing Gap: {gap.skill}
                        </span>
                        <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {gap.category}
                        </span>
                      </div>
                      
                      <button
                        onClick={() => {
                          setEditableResumeMarkdown((prev) => prev + `\n- ${gap.suggestedBullet}`);
                          setDashboardView('resume');
                          setIsEditMode(true);
                        }}
                        className="text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg shadow-sm flex items-center gap-1.5 transition-all active:scale-95"
                      >
                        <Plus className="w-4 h-4" /> Inject into Resume
                      </button>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 mb-3 text-xs text-slate-600">
                      💡 <strong>Why this helps:</strong> {gap.reasoning}
                    </div>

                    <div className="bg-emerald-50/80 border border-emerald-200 p-4 rounded-lg">
                      <p className="text-xs font-bold text-emerald-900 uppercase tracking-wide mb-1">
                        AI Generated STAR Bullet Point:
                      </p>
                      <p className="text-sm font-medium text-emerald-950 font-mono">
                        - {gap.suggestedBullet}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500">
                  <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
                  <p className="font-semibold text-slate-700">No major qualification gaps detected!</p>
                  <p className="text-xs text-slate-400 mt-1">Your resume strongly aligns with the target job requirements.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        // --- ANALYSIS VIEW ---
        <div className="animate-fadeIn pb-12">
          {/* Top Level Scores - Stacks on mobile */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-8">
            <div className="md:col-span-1 h-full">
               <ScoreGauge score={result.overallScore} label="Overall Match" />
            </div>
            <div className="md:col-span-1 lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4 h-full">
              <FeatureCard 
                icon={<Zap />} color="bg-blue-500 text-blue-600"
                title="Impact Score" 
                value={result.scores.impact} 
                description="Quantifiable achievements" 
              />
              <FeatureCard 
                icon={<FileText />} color="bg-indigo-500 text-indigo-600"
                title="ATS Keywords" 
                value={result.scores.keywords} 
                description="Match with Job Description" 
              />
              <FeatureCard 
                icon={<Layout />} color="bg-emerald-500 text-emerald-600"
                title="Formatting" 
                value={result.scores.style} 
                description="Readability & Structure" 
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
            {/* Left Column: Detailed Breakdown */}
            <div className="lg:col-span-2 space-y-4">
              
              <AccordionItem
                title="Structure & Weak Section Detector"
                isOpen={expandedSection === 'sections'}
                onClick={() => setExpandedSection(expandedSection === 'sections' ? null : 'sections')}
              >
                <div className="space-y-4">
                  {result.sectionAnalysis.map((section, idx) => (
                    <div key={idx} className="flex items-start space-x-3 sm:space-x-4 p-3 rounded-lg border border-slate-100 bg-white">
                      <div className={`mt-1 p-1 rounded-full shrink-0 ${
                        section.status === 'Good' ? 'bg-green-100 text-green-600' : 
                        section.status === 'Missing' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                      }`}>
                        {section.status === 'Good' ? <CheckCircle className="w-5 h-5" /> : 
                        section.status === 'Missing' ? <XCircle className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <h4 className="font-semibold text-slate-800 text-sm">{section.name}</h4>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full uppercase font-bold ${
                            section.status === 'Good' ? 'bg-green-50 text-green-700' : 
                            section.status === 'Missing' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
                          }`}>
                            {section.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed">{section.feedback}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </AccordionItem>

              <AccordionItem 
                title="AI Powered Summary Generator" 
                isOpen={expandedSection === 'summary'} 
                onClick={() => setExpandedSection(expandedSection === 'summary' ? null : 'summary')}
              >
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 rounded-lg border-l-4 border-slate-300 italic text-slate-700 text-sm">
                    <p className="text-xs font-bold text-slate-400 uppercase mb-1 not-italic">Original Summary</p>
                    "{result.summary}"
                  </div>
                  <div className="bg-white border border-blue-100 p-4 rounded-lg shadow-sm">
                    <h4 className="font-semibold text-slate-900 mb-2 flex items-center text-sm">
                      <Sparkles className="w-4 h-4 text-blue-500 mr-2" /> AI Optimized Version
                    </h4>
                    <p className="text-sm text-slate-600 leading-relaxed mb-3">
                      {result.professionalSummaryRewrite}
                    </p>
                    <button 
                      onClick={() => navigator.clipboard.writeText(result.professionalSummaryRewrite)}
                      className="text-xs flex items-center text-blue-600 font-medium hover:text-blue-700 p-1 -ml-1"
                    >
                      <Copy className="w-3 h-3 mr-1" /> Copy Summary
                    </button>
                  </div>
                </div>
              </AccordionItem>

              <AccordionItem 
                title="STAR Method Rewriter" 
                isOpen={expandedSection === 'star'} 
                onClick={() => setExpandedSection(expandedSection === 'star' ? null : 'star')}
                score={result.scores.impact}
              >
                <div className="space-y-6">
                  <p className="text-sm text-slate-500">
                    We identified the weakest bullet points and rewrote them using the 
                    <strong className="text-slate-700"> Situation, Task, Action, Result (STAR)</strong> methodology.
                  </p>
                  {result.starRewrites.map((item, idx) => (
                    <div key={idx} className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm">
                      <div className="mb-3">
                        <span className="text-xs font-bold text-red-500 uppercase tracking-wide">Weak Original</span>
                        <p className="text-sm text-slate-500 line-through mt-1 bg-red-50/50 p-2 rounded">{item.original}</p>
                        <p className="text-xs text-slate-400 mt-1 italic">Problem: {item.reason}</p>
                      </div>
                      <div className="mt-2 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-green-600 uppercase tracking-wide">HR Optimized (STAR)</span>
                          <p className="text-sm text-slate-800 font-medium mt-1 bg-green-50/50 p-2 rounded">{item.improved}</p>
                        </div>
                        <button
                          onClick={() => {
                            if (editableResumeMarkdown.includes(item.original)) {
                              setEditableResumeMarkdown((prev) => prev.replace(item.original, item.improved));
                            } else {
                              setEditableResumeMarkdown((prev) => prev + `\n- ${item.improved}`);
                            }
                            setDashboardView('resume');
                            setIsEditMode(true);
                          }}
                          className="shrink-0 text-xs px-3 py-1.5 bg-blue-50 text-blue-600 font-semibold rounded-md border border-blue-200 hover:bg-blue-100 transition-colors flex items-center justify-center gap-1 self-end sm:self-center"
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Apply to Resume
                        </button>
                      </div>
                    </div>
                  ))}
                  {result.starRewrites.length === 0 && <p className="text-sm text-slate-500">Excellent job! Your bullet points are strong and action-oriented.</p>}
                </div>
              </AccordionItem>

              <AccordionItem 
                title="ATS Keyword Analysis" 
                isOpen={expandedSection === 'keywords'} 
                onClick={() => setExpandedSection(expandedSection === 'keywords' ? null : 'keywords')}
                score={result.scores.keywords}
              >
                <div className="mb-6">
                    <h4 className="text-sm font-bold text-slate-700 mb-3 uppercase tracking-wide">Critical Missing Keywords</h4>
                    <div className="flex flex-wrap gap-2">
                      {result.atsKeywords.missing.length > 0 ? (
                        result.atsKeywords.missing.map((k, i) => (
                          <span key={i} className="px-3 py-1 bg-red-50 text-red-700 text-xs sm:text-sm font-medium rounded-md border border-red-100 flex items-center">
                            <AlertTriangle className="w-3 h-3 mr-1" /> {k}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-green-600 flex items-center"><Check className="w-4 h-4 mr-2" /> All critical keywords found!</span>
                      )}
                    </div>
                </div>
                <div>
                    <h4 className="text-sm font-bold text-slate-700 mb-3 uppercase tracking-wide">Matched Keywords</h4>
                    <div className="flex flex-wrap gap-2">
                      {result.atsKeywords.matched.map((k, i) => (
                        <span key={i} className="px-3 py-1 bg-green-50 text-green-700 text-xs sm:text-sm font-medium rounded-md border border-green-100 flex items-center">
                        <Check className="w-3 h-3 mr-1" /> {k}
                      </span>
                      ))}
                    </div>
                </div>
              </AccordionItem>

              <AccordionItem
                title="Missing Skill Suggestions"
                isOpen={expandedSection === 'skills'}
                onClick={() => setExpandedSection(expandedSection === 'skills' ? null : 'skills')}
              >
                <div className="space-y-6">
                  <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-4">
                    <p className="text-sm text-slate-700">
                      <strong className="font-semibold">Why this matters:</strong> ATS algorithms scan for these specific keywords.
                    </p>
                  </div>
                  
                  {/* Hard Skills */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-700 mb-3 uppercase tracking-wide flex items-center">
                      <Zap className="w-4 h-4 mr-2 text-blue-500" /> Critical Tech & Hard Skills
                    </h4>
                    <div className="flex flex-wrap">
                      {result.hardSkills.filter(s => !s.found).length > 0 ? (
                        result.hardSkills.filter(s => !s.found).map((s, i) => (
                          <SkillTag key={`hard-${i}`} name={s.skill} found={false} importance={s.importance} />
                        ))
                      ) : (
                        <div className="flex items-center text-sm text-green-600 bg-green-50 px-3 py-2 rounded-lg border border-green-100 w-full">
                          <CheckCircle className="w-4 h-4 mr-2" /> All critical hard skills found!
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Soft Skills */}
                  <div>
                    <h4 className="text-sm font-bold text-slate-700 mb-3 uppercase tracking-wide flex items-center">
                      <Lightbulb className="w-4 h-4 mr-2 text-amber-500" /> Recommended Soft Skills
                    </h4>
                    <div className="flex flex-wrap">
                      {result.softSkills.filter(s => !s.found).length > 0 ? (
                        result.softSkills.filter(s => !s.found).map((s, i) => (
                          <SkillTag key={`soft-${i}`} name={s.skill} found={false} importance={s.importance} />
                        ))
                      ) : (
                        <div className="flex items-center text-sm text-green-600 bg-green-50 px-3 py-2 rounded-lg border border-green-100 w-full">
                          <CheckCircle className="w-4 h-4 mr-2" /> Strong soft skill profile detected!
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </AccordionItem>

              <AccordionItem 
                title="Formatting & Content Check" 
                isOpen={expandedSection === 'grammar'} 
                onClick={() => setExpandedSection(expandedSection === 'grammar' ? null : 'grammar')}
                score={Math.round((result.scores.style + result.scores.brevity)/2)}
              >
                <div className="space-y-6">
                  {/* Formatting Issues */}
                  <div className="bg-white border border-amber-100 rounded-lg p-4">
                    <h4 className="font-semibold text-slate-800 mb-3 flex items-center text-sm">
                      <Layout className="w-4 h-4 mr-2 text-amber-500" /> ATS Formatting Checks
                    </h4>
                    <ul className="space-y-2">
                      {result.formattingIssues.length > 0 ? result.formattingIssues.map((issue, i) => (
                        <li key={i} className="text-sm text-slate-600 flex items-start">
                          <AlertTriangle className="w-4 h-4 text-amber-500 mr-2 mt-0.5 shrink-0" />
                          {issue}
                        </li>
                      )) : <li className="text-sm text-green-600 flex items-center"><CheckCircle className="w-4 h-4 mr-2"/>Clean formatting detected.</li>}
                    </ul>
                  </div>

                  {/* Duplicate Content */}
                  {result.duplicateContent.length > 0 && (
                    <div className="bg-white border border-red-100 rounded-lg p-4">
                      <h4 className="font-semibold text-slate-800 mb-3 flex items-center text-sm">
                        <Repeat className="w-4 h-4 mr-2 text-red-500" /> Redundancy & Duplicate Content
                      </h4>
                      <p className="text-xs text-slate-500 mb-2">Repeated phrases or bullet points waste space.</p>
                      <ul className="space-y-2">
                        {result.duplicateContent.map((dup, i) => (
                          <li key={i} className="text-sm text-slate-600 flex items-start bg-red-50 p-2 rounded">
                            <XCircle className="w-4 h-4 text-red-500 mr-2 mt-0.5 shrink-0" />
                            "{dup}"
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Grammar */}
                  <div>
                    <h4 className="font-semibold text-slate-800 mb-2 text-sm">Grammar & Tone</h4>
                    <ul className="space-y-2">
                      {result.grammarIssues.length > 0 ? result.grammarIssues.map((issue, i) => (
                        <li key={i} className="text-sm text-slate-600 flex items-start">
                          <AlertTriangle className="w-4 h-4 text-red-500 mr-2 mt-0.5 shrink-0" />
                          {issue}
                        </li>
                      )) : <li className="text-sm text-green-600 flex items-center"><CheckCircle className="w-4 h-4 mr-2"/>Professional tone detected.</li>}
                    </ul>
                  </div>
                </div>
              </AccordionItem>

            </div>

            {/* Right Column: Skills & Actions */}
            <div className="space-y-6 lg:space-y-8">
              
              {/* Skills Suggestions Section */}
              <div className="bg-white p-5 md:p-6 rounded-xl shadow-sm border border-red-200">
                <h3 className="font-bold text-slate-900 mb-4 flex items-center text-red-700">
                  <Lightbulb className="w-5 h-5 mr-2" /> Suggested Skills
                </h3>
                
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Technical / Hard Skills</h4>
                  <div className="flex flex-wrap">
                    {result.hardSkills.filter(s => !s.found).length > 0 ? (
                      result.hardSkills.filter(s => !s.found).slice(0, 5).map((s, i) => (
                        <SkillTag key={`hard-${i}`} name={s.skill} found={false} importance={s.importance} />
                      ))
                    ) : <span className="text-xs text-slate-400 italic">No specific hard skill suggestions.</span>}
                    {result.hardSkills.filter(s => !s.found).length > 5 && (
                      <span className="text-xs text-slate-400 mt-2 block">See "Missing Skills" section for more...</span>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Soft / Interpersonal Skills</h4>
                  <div className="flex flex-wrap">
                    {result.softSkills.filter(s => !s.found).length > 0 ? (
                      result.softSkills.filter(s => !s.found).slice(0, 5).map((s, i) => (
                        <SkillTag key={`soft-${i}`} name={s.skill} found={false} importance={s.importance} />
                      ))
                    ) : <span className="text-xs text-slate-400 italic">No specific soft skill suggestions.</span>}
                  </div>
                </div>
              </div>

              <div className="bg-white p-5 md:p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-slate-900 mb-4 flex items-center text-emerald-700">
                  <CheckCircle className="w-5 h-5 mr-2" /> Matched Skills
                </h3>
                <div className="flex flex-wrap">
                  {result.hardSkills.filter(s => s.found).map((s, i) => (
                    <SkillTag key={i} name={s.skill} found={true} importance={s.importance} />
                  ))}
                  {result.softSkills.filter(s => s.found).map((s, i) => (
                    <SkillTag key={i} name={s.skill} found={true} importance={s.importance} />
                  ))}
                  {result.hardSkills.filter(s => s.found).length === 0 && result.softSkills.filter(s => s.found).length === 0 && (
                    <p className="text-sm text-slate-500 italic">No specific skills matched yet.</p>
                  )}
                </div>
              </div>

              <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6 rounded-xl shadow-lg">
                <h3 className="font-bold text-lg mb-2">Ready to apply?</h3>
                <p className="text-slate-300 text-sm mb-4">
                  Use the suggestions to update your document. Ensure your overall score is at least 85 before submitting.
                </p>
                <button onClick={() => window.print()} className="w-full py-3 bg-white text-slate-900 rounded-lg font-semibold text-sm hover:bg-slate-100 transition-colors">
                  Print Report
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ResumeModal 
        isOpen={showResumeModal} 
        onClose={() => setShowResumeModal(false)} 
        markdown={result.optimizedResumeMarkdown} 
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-sm">
               <Briefcase className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg md:text-xl tracking-tight">LinkedIn to <span className="text-blue-600">Resume</span></span>
          </div>
          <div className="text-xs md:text-sm text-slate-500 font-medium hidden sm:block">
             ATS Resume Writer v1.0
          </div>
          <div className="sm:hidden text-[10px] font-bold text-slate-400 border border-slate-200 rounded px-2 py-0.5">
             v1.0
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main>
        {loadingState === LoadingState.ERROR && (
           <div className="max-w-4xl mx-auto mt-6 px-4">
             <div className="p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg flex items-center shadow-sm">
               <AlertTriangle className="w-5 h-5 mr-3 shrink-0" />
               Resume generation failed. Please check your LinkedIn PDF and job description, then try again.
             </div>
           </div>
        )}
        
        {activeTab === 'upload' ? renderLanding() : renderDashboard()}
      </main>
    </div>
  );
}