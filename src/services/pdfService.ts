import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function decryptAndExtractPdf(
  pdfBytes: Uint8Array,
  passwordCandidates: string[],
  options?: { maxTextPages?: number; maxImagePages?: number }
): Promise<{ text: string; pageImages: string[]; numPages: number }> {
  const uniqueCandidates = Array.from(
    new Set(passwordCandidates.map(p => (p || '').trim()).filter(Boolean))
  );
  const attempts: (string | undefined)[] =
    uniqueCandidates.length > 0 ? [...uniqueCandidates, undefined] : [undefined];

  let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
  let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  let lastPasswordError = false;

  for (const pwd of attempts) {
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    try {
      loadingTask = pdfjsLib.getDocument({
        data: pdfBytes.slice(),
        password: pwd,
        verbosity: 0,
      });
      pdfDoc = await loadingTask.promise;
      activeTask = loadingTask;
      break;
    } catch (err: any) {
      if (loadingTask) {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore
        }
      }
      if (err?.name === 'PasswordException' || err?.code === 1 || err?.code === 2) {
        lastPasswordError = true;
        continue;
      }
      throw new Error(err?.message || 'PDF 檔案讀取失敗');
    }
  }

  if (!pdfDoc) {
    if (lastPasswordError) {
      throw new Error(
        uniqueCandidates.length > 0
          ? 'PDF 密碼錯誤（請確認該銀行專屬密碼或身分證+生日規則）'
          : '此 PDF 已加密，請先為該銀行設定解密密碼'
      );
    }
    throw new Error('無法開啟 PDF 檔案');
  }

  try {
    const numPages = pdfDoc.numPages;
    const textPages = Math.min(numPages, options?.maxTextPages ?? 15);
    const textChunks: string[] = [];

    for (let pageNo = 1; pageNo <= textPages; pageNo++) {
      const page = await pdfDoc.getPage(pageNo);
      try {
        const textContent = await page.getTextContent();
        const pageStr = textContent.items
          .map((item: any) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (pageStr) {
          textChunks.push(`[第 ${pageNo} 頁]\n${pageStr}`);
        }
      } catch {
        // ignore text extraction issues on custom font encodings
      }
    }

    const combinedText = textChunks.join('\n\n').slice(0, 26000);
    const defaultImageCap = options?.maxImagePages ?? 4;
    const imagePages =
      combinedText.length < 1500
        ? Math.min(numPages, Math.max(defaultImageCap, 5))
        : Math.min(numPages, Math.min(defaultImageCap, 3));
    const pageImages: string[] = [];

    for (let pageNo = 1; pageNo <= imagePages; pageNo++) {
      const page = await pdfDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 1.65 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          pageImages.push(base64);
        }
      }
    }

    return {
      text: combinedText,
      pageImages,
      numPages,
    };
  } finally {
    try {
      await pdfDoc.cleanup();
      await activeTask?.destroy();
    } catch {
      // ignore cleanup error
    }
  }
}
