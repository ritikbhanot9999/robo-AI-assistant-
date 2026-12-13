import PptxGenJS from 'pptxgenjs';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import type { WorkspaceFile } from '../src/types/robo.ts';

export function sanitizeFilename(rawName: string, expectedExt: string): string {
  const base = rawName
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\.\.+/g, '.')
    .trim();
  const cleanBase = base.length > 0 ? base : 'robo-output';
  const extWithDot = expectedExt.startsWith('.') ? expectedExt : `.${expectedExt}`;
  const withoutExt = cleanBase.replace(/\.(pptx|docx|xlsx|pdf|txt)$/i, '');
  return `${withoutExt}${extWithDot}`;
}

export async function generateExportBuffer(file: WorkspaceFile): Promise<{
  buffer: Buffer;
  mimeType: string;
  filename: string;
}> {
  const filename = sanitizeFilename(file.filename, file.format);

  if (file.format === 'pptx') {
    const pptx = new PptxGenJS();
    pptx.layout = 'LAYOUT_16x9';
    pptx.title = file.title;
    pptx.author = 'Robo AI';

    const slides = file.content.slides ?? [];
    slides.forEach((slideData, index) => {
      const slide = pptx.addSlide();
      const isTitleSlide = index === 0 || slideData.layout === 'title';

      if (isTitleSlide) {
        slide.background = { color: '0F172A' };
        slide.addShape('rect', {
          x: 0.7,
          y: 1.5,
          w: 1.1,
          h: 0.08,
          fill: { color: '2563EB' },
        });
        slide.addText(slideData.title || file.title, {
          x: 0.7,
          y: 1.85,
          w: 8.6,
          h: 1.4,
          fontSize: 34,
          bold: true,
          color: 'F8FAFC',
          fontFace: 'Calibri',
        });
        if (slideData.subtitle || slideData.bullets[0]) {
          slide.addText(slideData.subtitle || slideData.bullets[0] || '', {
            x: 0.7,
            y: 3.35,
            w: 8.2,
            h: 0.9,
            fontSize: 16,
            color: '94A3B8',
            fontFace: 'Calibri',
          });
        }
      } else {
        slide.background = { color: 'F8FAFC' };
        slide.addShape('rect', {
          x: 0,
          y: 0,
          w: 10,
          h: 0.08,
          fill: { color: '2563EB' },
        });
        slide.addText(slideData.title, {
          x: 0.7,
          y: 0.45,
          w: 8.6,
          h: 0.65,
          fontSize: 24,
          bold: true,
          color: '0F172A',
          fontFace: 'Calibri',
        });
        if (slideData.subtitle) {
          slide.addText(slideData.subtitle, {
            x: 0.7,
            y: 1.08,
            w: 8.6,
            h: 0.4,
            fontSize: 13,
            color: '475569',
            fontFace: 'Calibri',
          });
        }
        const bulletItems = (slideData.bullets || []).map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true, fontSize: 15, color: '1E293B' },
        }));
        if (bulletItems.length > 0) {
          slide.addText(bulletItems, {
            x: 0.7,
            y: slideData.subtitle ? 1.65 : 1.35,
            w: 8.6,
            h: 3.5,
            valign: 'top',
            paraSpaceAfter: 10,
            fontFace: 'Calibri',
          });
        }
        slide.addText(`${index + 1} / ${slides.length}`, {
          x: 8.6,
          y: 5.15,
          w: 0.8,
          h: 0.3,
          fontSize: 10,
          color: '64748B',
          align: 'right',
        });
      }

      if (slideData.speakerNotes) {
        slide.addNotes(slideData.speakerNotes);
      }
    });

    const out = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
    return {
      buffer: Buffer.from(out),
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      filename,
    };
  }

  if (file.format === 'docx') {
    const children: Paragraph[] = [
      new Paragraph({
        text: file.title,
        heading: HeadingLevel.TITLE,
        spacing: { after: 240 },
      }),
    ];

    for (const section of file.content.sections ?? []) {
      children.push(
        new Paragraph({
          text: section.heading,
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        })
      );
      for (const para of section.paragraphs ?? []) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: para, size: 22 })],
            spacing: { after: 140 },
          })
        );
      }
      for (const bullet of section.bullets ?? []) {
        children.push(
          new Paragraph({
            text: bullet,
            bullet: { level: 0 },
            spacing: { after: 80 },
          })
        );
      }
    }

    const doc = new Document({
      sections: [{ children }],
    });
    const buffer = await Packer.toBuffer(doc);
    return {
      buffer,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      filename,
    };
  }

  if (file.format === 'xlsx') {
    const wb = XLSX.utils.book_new();
    const sheets = file.content.sheets ?? [];
    if (sheets.length === 0) {
      const ws = XLSX.utils.aoa_to_sheet([['Empty']]);
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    } else {
      sheets.forEach((sheet, idx) => {
        const sheetName = (sheet.name || `Sheet${idx + 1}`).slice(0, 31).replace(/[\\/?*[\]:]/g, '_');
        const aoa = [sheet.columns, ...sheet.rows];
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        XLSX.utils.book_append_sheet(wb, ws, sheetName);
      });
    }
    const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return {
      buffer: Buffer.from(out),
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename,
    };
  }

  if (file.format === 'pdf') {
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 52;
    const maxWidth = pageWidth - margin * 2;
    let y = 60;

    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage();
        y = 56;
      }
    };

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(file.title, maxWidth) as string[];
    doc.text(titleLines, margin, y);
    y += titleLines.length * 24 + 14;

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 22;

    for (const section of file.content.sections ?? []) {
      ensureSpace(44);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(37, 99, 235);
      const headingLines = doc.splitTextToSize(section.heading, maxWidth) as string[];
      doc.text(headingLines, margin, y);
      y += headingLines.length * 18 + 6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 59);

      for (const para of section.paragraphs ?? []) {
        const lines = doc.splitTextToSize(para, maxWidth) as string[];
        ensureSpace(lines.length * 15 + 10);
        doc.text(lines, margin, y);
        y += lines.length * 15 + 10;
      }

      for (const bullet of section.bullets ?? []) {
        const lines = doc.splitTextToSize(`•  ${bullet}`, maxWidth - 12) as string[];
        ensureSpace(lines.length * 15 + 6);
        doc.text(lines, margin + 8, y);
        y += lines.length * 15 + 6;
      }
      y += 8;
    }

    const arrayBuffer = doc.output('arraybuffer');
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: 'application/pdf',
      filename,
    };
  }

  const text = file.content.text ?? '';
  return {
    buffer: Buffer.from(text, 'utf8'),
    mimeType: 'text/plain; charset=utf-8',
    filename,
  };
}
