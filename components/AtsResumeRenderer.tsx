import React from 'react';

/**
 * Converts ATS markdown format into clean, structured HTML matching the benchmark single-column layout.
 */
export function generateAtsResumeHtml(markdown: string): string {
  if (!markdown || !markdown.trim()) {
    return '<div class="text-slate-400 text-center py-12">No resume content available.</div>';
  }

  const lines = markdown.split('\n');
  let html = '<div class="ats-resume-sheet">';
  
  let currentSection = '';
  let inBulletList = false;
  let headerRendered = false;

  const closeBulletListIfNeeded = () => {
    if (inBulletList) {
      html += '</ul>';
      inBulletList = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      continue;
    }

    // Top Header parsing (# Name or first lines)
    if (trimmed.startsWith('# ') && !headerRendered) {
      const name = trimmed.replace(/^#\s+/, '').replace(/\*\*/g, '');
      html += `<div class="ats-header"><h1 class="ats-name">${name}</h1>`;
      headerRendered = true;
      continue;
    }

    // Contact info lines before first ## section
    if (headerRendered && !currentSection && !trimmed.startsWith('##')) {
      const formattedContact = trimmed
        .replace(/\*\*/g, '')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1'); // clean links if any
      html += `<p class="ats-contact-line">${formattedContact}</p>`;
      continue;
    }

    // Section Headings (## Section Name)
    if (trimmed.startsWith('## ') || trimmed.startsWith('### ')) {
      closeBulletListIfNeeded();
      
      if (headerRendered && !html.includes('</div><!-- end header -->')) {
        html += '</div><!-- end header -->';
      }

      const sectionTitle = trimmed.replace(/^#{2,3}\s+/, '').replace(/\*\*/g, '');
      currentSection = sectionTitle.toUpperCase();
      html += `<div class="ats-section-title">${sectionTitle}</div>`;
      continue;
    }

    // Bullet points (- or * or •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const bulletContent = trimmed.replace(/^[-*•]\s+/, '');

      // Check if it's a categorized skill line under SKILLS section (e.g. - **Frontend:** React, Next.js...)
      if (currentSection.includes('SKILL') || /^\*\*[^*]+:\*\*/.test(bulletContent)) {
        closeBulletListIfNeeded();
        const formattedSkill = formatMarkdownInline(bulletContent);
        html += `<div class="ats-skill-line">${formattedSkill}</div>`;
        continue;
      }

      if (!inBulletList) {
        html += '<ul class="ats-bullet-list">';
        inBulletList = true;
      }

      const formattedBullet = formatMarkdownInline(bulletContent);
      html += `<li>${formattedBullet}</li>`;
      continue;
    }

    // Non-bullet line inside sections
    closeBulletListIfNeeded();

    // Check for pipe-separated 2-column flex row (e.g., Institution | Dates, Degree | CGPA, Cert | Issuer)
    if (trimmed.includes('|') && !trimmed.startsWith('|')) {
      const parts = trimmed.split('|').map(p => p.trim());
      if (parts.length === 2) {
        const left = formatMarkdownInline(parts[0]);
        const right = formatMarkdownInline(parts[1]);

        const isMainHeader = parts[0].includes('**') || currentSection.includes('EXPERIENCE') || (currentSection.includes('EDUCATION') && !parts[0].toLowerCase().includes('bachelor') && !parts[0].toLowerCase().includes('master') && !parts[0].toLowerCase().includes('pre-engineering'));
        
        html += `
          <div class="ats-row">
            <span class="${isMainHeader ? 'ats-row-left' : 'ats-row-left-sub'}">${left}</span>
            <span class="${isMainHeader ? 'ats-row-right' : 'ats-row-right-sub'}">${right}</span>
          </div>
        `;
        continue;
      }
    }

    // Projects or entries without pipe (e.g. **Project Name: Subtitle**)
    if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
      html += `<div class="ats-project-title">${formatMarkdownInline(trimmed)}</div>`;
      continue;
    }

    // Skills line without bullet (e.g. Frontend: React, Next.js...)
    if (currentSection.includes('SKILL') && trimmed.includes(':')) {
      html += `<div class="ats-skill-line">${formatMarkdownInline(trimmed)}</div>`;
      continue;
    }

    // Fallback regular line
    html += `<div class="text-[13px] leading-relaxed text-slate-800 my-1">${formatMarkdownInline(trimmed)}</div>`;
  }

  closeBulletListIfNeeded();
  if (headerRendered && !html.includes('</div><!-- end header -->')) {
    html += '</div><!-- end header -->';
  }
  html += '</div>';

  return html;
}

/**
 * Basic markdown inline formatter for bold (**text**), italics (*text*), and code (`code`).
 */
function formatMarkdownInline(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

interface AtsResumeRendererProps {
  markdown: string;
}

export const AtsResumeRenderer: React.FC<AtsResumeRendererProps> = ({ markdown }) => {
  const html = generateAtsResumeHtml(markdown);
  return (
    <div 
      className="ats-resume-wrapper w-full overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: html }} 
    />
  );
};
