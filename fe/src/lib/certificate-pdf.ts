"use client";

export interface CitizenCertificatePdfOptions {
  userName: string;
  tierLabel: string;
  certNumber: string;
  issueDate: string;
  rwCode: string;
  stationName: string;
  stationAddress: string;
  picName: string;
  totalPoints: number;
  weightKg: number;
  carbonSavedKg: number;
  plasticSavedKg: number;
  theme: "classic" | "dark";
  qrSvgHtml?: string;
}

export interface B2bEsgCertificatePdfOptions {
  companyName: string;
  certNumber: string;
  issueDate: string;
  rwCode: string;
  stationName: string;
  stationAddress: string;
  picName: string;
  totalWeightKg: number;
  carbonSavedKg: number;
  plasticSavedKg: number;
  treesEquivalent: number;
  completedOrders: number;
}

function sanitizeFilePart(value: string, fallback: string): string {
  const cleaned = String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 2
) {
  drawRoundedRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCornerBrackets(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  const len = 54;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y + 12);
  ctx.arcTo(x, y, x + 12, y, 12);
  ctx.lineTo(x + len, y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w - 12, y);
  ctx.arcTo(x + w, y, x + w, y + 12, 12);
  ctx.lineTo(x + w, y + len);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w, y + h - len);
  ctx.lineTo(x + w, y + h - 12);
  ctx.arcTo(x + w, y + h, x + w - 12, y + h, 12);
  ctx.lineTo(x + w - len, y + h);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x + len, y + h);
  ctx.lineTo(x + 12, y + h);
  ctx.arcTo(x, y + h, x, y + h - 12, 12);
  ctx.lineTo(x, y + h - len);
  ctx.stroke();

  ctx.restore();
}

function fitTextFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  fontTemplate: (size: number) => string
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = fontTemplate(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

function drawWrappedCenterText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(/\s+/);
  let line = "";
  let y = startY;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, centerX, y);
      line = word;
      y += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) {
    ctx.fillText(line, centerX, y);
  }
}

async function svgMarkupToImage(svgMarkup?: string): Promise<HTMLImageElement | null> {
  if (!svgMarkup || typeof window === "undefined") return null;
  let normalized = svgMarkup.trim();
  if (!normalized.includes("xmlns=")) {
    normalized = normalized.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const svgBlob = new Blob([normalized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Builds an A4 Landscape PDF (841.89 x 595.28 pt) wrapping a single JPEG image XObject.
 */
export function buildSingleImagePdf(jpegBytes: Uint8Array, imgWidth: number, imgHeight: number): Blob {
  const pageWidthPt = 841.89;
  const pageHeightPt = 595.28;
  const enc = new TextEncoder();

  const contentStream = `q\n${pageWidthPt.toFixed(2)} 0 0 ${pageHeightPt.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = enc.encode(contentStream);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // index 0 unused; objects 1..5
  let cursor = 0;

  const pushStr = (text: string) => {
    const b = enc.encode(text);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  // 1: Catalog
  offsets[1] = cursor;
  pushStr("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 2: Pages
  offsets[2] = cursor;
  pushStr("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 3: Page
  offsets[3] = cursor;
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt.toFixed(2)} ${pageHeightPt.toFixed(2)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject (DCTDecode JPEG)
  offsets[4] = cursor;
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr("\nendstream\nendobj\n");

  // 5: Page Content Stream
  offsets[5] = cursor;
  pushStr(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushStr("endstream\nendobj\n");

  const xrefOffset = cursor;
  pushStr("xref\n0 6\n0000000000 65535 f \n");
  for (let i = 1; i <= 5; i++) {
    pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const blobParts: BlobPart[] = chunks.map((chunk) => chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer);
  return new Blob(blobParts, { type: "application/pdf" });
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function drawSealAndSignature(
  ctx: CanvasRenderingContext2D,
  options: {
    sealLine1: string;
    sealLine2: string;
    sealLine3: string;
    picName: string;
    picTitle: string;
    accentEmerald: string;
    borderGold: string;
    textMain: string;
    textMuted: string;
  }
) {
  // Circular Dashed Seal
  const sealCx = 1230;
  const sealCy = 1042;
  ctx.save();
  ctx.translate(sealCx, sealCy);
  ctx.rotate((-12 * Math.PI) / 180);
  ctx.beginPath();
  ctx.arc(0, 0, 64, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
  ctx.fill();
  ctx.setLineDash([7, 5]);
  ctx.strokeStyle = options.accentEmerald;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = options.accentEmerald;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 14px Arial, sans-serif";
  ctx.fillText(options.sealLine1, 0, -18);
  ctx.fillText(options.sealLine2, 0, 0);
  ctx.fillText(options.sealLine3, 0, 18);
  ctx.restore();

  // Gold signature squiggle
  ctx.save();
  ctx.strokeStyle = options.borderGold;
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(1430, 1015);
  ctx.bezierCurveTo(1470, 965, 1500, 1025, 1535, 990);
  ctx.bezierCurveTo(1560, 970, 1595, 1015, 1625, 995);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "right";
  ctx.fillStyle = options.textMain;
  ctx.font = "800 22px Arial, sans-serif";
  ctx.fillText(options.picName, 1630, 1058);

  ctx.fillStyle = options.textMuted;
  ctx.font = "600 17px Arial, sans-serif";
  ctx.fillText(options.picTitle, 1630, 1086);
}

export async function downloadCitizenCertificatePdf(opts: CitizenCertificatePdfOptions) {
  const width = 1754;
  const height = 1240;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di browser ini.");

  const isClassic = opts.theme === "classic";
  const bgOuter = isClassic ? "#fdfbf5" : "#020617";
  const bgInner = isClassic ? "#ffffff" : "#0b1222";
  const textMain = isClassic ? "#0f172a" : "#f8fafc";
  const textMuted = isClassic ? "#475569" : "#94a3b8";
  const accentEmerald = isClassic ? "#065f46" : "#34d399";
  const accentGold = isClassic ? "#b45309" : "#fbbf24";
  const borderGold = isClassic ? "#d97706" : "#f59e0b";
  const cardBg = isClassic ? "#f8fafc" : "#0f172a";
  const cardBorder = isClassic ? "#cbd5e1" : "#1e293b";

  // Outer sheet & inner certificate frame
  ctx.fillStyle = bgOuter;
  ctx.fillRect(0, 0, width, height);

  fillRoundedRect(ctx, 36, 36, width - 72, height - 72, 34, bgOuter, borderGold, 7);
  fillRoundedRect(ctx, 64, 64, width - 128, height - 128, 24, bgInner, accentEmerald, 3.5);
  drawCornerBrackets(ctx, 96, 96, width - 192, height - 192, borderGold);

  const cx = width / 2;
  ctx.textBaseline = "alphabetic";

  // Header brand
  ctx.textAlign = "center";
  ctx.fillStyle = accentGold;
  ctx.font = "800 21px Arial, sans-serif";
  ctx.fillText("ECO HUB  ·  EKONOMI SIRKULAR BERKELANJUTAN", cx, 168);

  // Main Title
  ctx.fillStyle = textMain;
  ctx.font = "700 54px Georgia, 'Times New Roman', serif";
  ctx.fillText("SERTIFIKAT PAHLAWAN LINGKUNGAN", cx, 236);

  // Tier pill
  const pillText = `${opts.tierLabel.toUpperCase()}  ·  RW ${opts.rwCode}`;
  ctx.font = "800 19px Arial, sans-serif";
  const pillW = Math.max(300, ctx.measureText(pillText).width + 72);
  fillRoundedRect(ctx, cx - pillW / 2, 260, pillW, 44, 22, "rgba(245, 158, 11, 0.14)", borderGold, 2);
  ctx.fillStyle = accentGold;
  ctx.fillText(pillText, cx, 289);

  // Registration & Date
  ctx.fillStyle = textMuted;
  ctx.font = "600 18px 'Courier New', monospace";
  ctx.fillText(`NO. REGISTRASI: ${opts.certNumber}  ·  DITERBITKAN: ${opts.issueDate}`, cx, 342);

  // Recipient spotlight band
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 382);
  ctx.lineTo(width - 150, 382);
  ctx.stroke();

  ctx.fillStyle = textMuted;
  ctx.font = "600 22px Arial, sans-serif";
  ctx.fillText("Dengan bangga diberikan secara sah kepada:", cx, 434);

  const nameFontSize = fitTextFontSize(
    ctx,
    opts.userName,
    width - 280,
    70,
    40,
    (sz) => `700 ${sz}px Georgia, 'Times New Roman', serif`
  );
  ctx.fillStyle = accentEmerald;
  ctx.font = `700 ${nameFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(opts.userName, cx, 520);

  ctx.fillStyle = textMuted;
  ctx.font = "500 21px Arial, sans-serif";
  drawWrappedCenterText(
    ctx,
    `Atas kontribusi nyata dalam pemilahan sampah daur ulang & reduksi emisi karbon di ${opts.stationName}`,
    cx,
    570,
    width - 300,
    30
  );

  ctx.strokeStyle = cardBorder;
  ctx.beginPath();
  ctx.moveTo(150, 622);
  ctx.lineTo(width - 150, 622);
  ctx.stroke();

  // 4 KPI Cards
  const cards = [
    { val: opts.totalPoints.toLocaleString("id-ID"), label: "Eco-Points Perolehan", color: accentGold },
    { val: `${opts.weightKg} kg`, label: "Sampah Didaur Ulang", color: accentEmerald },
    { val: `-${opts.carbonSavedKg} kg`, label: "Penghematan CO₂", color: accentEmerald },
    { val: `-${opts.plasticSavedKg} kg`, label: "Plastik Dihemat", color: isClassic ? "#0284c7" : "#38bdf8" },
  ];
  const gap = 28;
  const gridLeft = 140;
  const cardW = (width - 280 - gap * 3) / 4;
  const cardY = 668;
  const cardH = 174;

  cards.forEach((c, i) => {
    const x = gridLeft + i * (cardW + gap);
    fillRoundedRect(ctx, x, cardY, cardW, cardH, 20, cardBg, cardBorder, 2);
    ctx.textAlign = "center";
    ctx.fillStyle = c.color;
    ctx.font = "900 42px Arial, sans-serif";
    ctx.fillText(c.val, x + cardW / 2, cardY + 86);
    ctx.fillStyle = textMuted;
    ctx.font = "600 19px Arial, sans-serif";
    ctx.fillText(c.label, x + cardW / 2, cardY + 132);
  });

  // Footer divider
  ctx.strokeStyle = cardBorder;
  ctx.beginPath();
  ctx.moveTo(140, 912);
  ctx.lineTo(width - 140, 912);
  ctx.stroke();

  // QR Box + Verification Text
  fillRoundedRect(ctx, 140, 954, 152, 152, 18, "#ffffff", "#cbd5e1", 2);
  const qrImg = await svgMarkupToImage(opts.qrSvgHtml);
  if (qrImg) {
    ctx.drawImage(qrImg, 152, 966, 128, 128);
  } else {
    ctx.fillStyle = "#065f46";
    ctx.textAlign = "center";
    ctx.font = "700 16px monospace";
    ctx.fillText(opts.certNumber, 216, 1034);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = accentEmerald;
  ctx.font = "800 19px Arial, sans-serif";
  ctx.fillText("TERVERIFIKASI DIGITAL QR", 316, 996);

  ctx.fillStyle = textMuted;
  ctx.font = "500 18px Arial, sans-serif";
  ctx.fillText("Pindai QR untuk validasi keaslian dokumen", 316, 1030);
  ctx.fillText(opts.stationAddress, 316, 1060, 780);

  drawSealAndSignature(ctx, {
    sealLine1: `POS RW ${opts.rwCode}`,
    sealLine2: "TERVERIFIKASI",
    sealLine3: "ECO HUB",
    picName: opts.picName,
    picTitle: `Penanggung Jawab RW ${opts.rwCode}`,
    accentEmerald,
    borderGold,
    textMain,
    textMuted,
  });

  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const jpegBytes = dataUrlToBytes(jpegDataUrl);
  const pdfBlob = buildSingleImagePdf(jpegBytes, width, height);
  triggerBlobDownload(pdfBlob, `Sertifikat_${sanitizeFilePart(opts.userName, "Warga")}_EcoHub.pdf`);
}

export async function downloadB2bEsgCertificatePdf(opts: B2bEsgCertificatePdfOptions) {
  const width = 1754;
  const height = 1240;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di browser ini.");

  const bgOuter = "#fdfbf5";
  const bgInner = "#ffffff";
  const textMain = "#0f172a";
  const textMuted = "#475569";
  const accentEmerald = "#065f46";
  const accentGold = "#b45309";
  const borderGold = "#d97706";
  const cardBg = "#f8fafc";
  const cardBorder = "#cbd5e1";

  ctx.fillStyle = bgOuter;
  ctx.fillRect(0, 0, width, height);

  fillRoundedRect(ctx, 36, 36, width - 72, height - 72, 34, bgOuter, borderGold, 7);
  fillRoundedRect(ctx, 64, 64, width - 128, height - 128, 24, bgInner, accentEmerald, 3.5);
  drawCornerBrackets(ctx, 96, 96, width - 192, height - 192, borderGold);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = accentGold;
  ctx.font = "800 19px Arial, sans-serif";
  ctx.fillText("ECO HUB  ·  B2B CIRCULAR IMPACT & ESG REPORT", 140, 170);

  ctx.fillStyle = textMain;
  ctx.font = "700 48px Georgia, 'Times New Roman', serif";
  ctx.fillText("SERTIFIKAT KONTRIBUSI ESG KORPORASI", 140, 232);

  ctx.fillStyle = textMuted;
  ctx.font = "600 18px 'Courier New', monospace";
  ctx.fillText(`NO. REGISTRASI: ${opts.certNumber}`, 140, 272);

  ctx.textAlign = "right";
  ctx.font = "600 18px Arial, sans-serif";
  ctx.fillText(`Tanggal Terbit: ${opts.issueDate}`, width - 140, 200);
  ctx.fillText(`Mitra Pos: ${opts.stationName}`, width - 140, 232);

  // Spotlight
  const cx = width / 2;
  ctx.strokeStyle = cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 324);
  ctx.lineTo(width - 140, 324);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = textMuted;
  ctx.font = "600 22px Arial, sans-serif";
  ctx.fillText("Dengan ini menyatakan secara resmi bahwa Mitra Industri:", cx, 386);

  const companyFontSize = fitTextFontSize(
    ctx,
    opts.companyName,
    width - 280,
    66,
    38,
    (sz) => `700 ${sz}px Georgia, 'Times New Roman', serif`
  );
  ctx.fillStyle = accentEmerald;
  ctx.font = `700 ${companyFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(opts.companyName, cx, 474);

  ctx.fillStyle = textMuted;
  ctx.font = "500 21px Arial, sans-serif";
  drawWrappedCenterText(
    ctx,
    `Telah menyerap ${opts.totalWeightKg} kg bahan baku daur ulang terpilah melalui ${opts.completedOrders} transaksi terverifikasi di ${opts.stationName}`,
    cx,
    530,
    width - 300,
    30
  );

  ctx.strokeStyle = cardBorder;
  ctx.beginPath();
  ctx.moveTo(140, 594);
  ctx.lineTo(width - 140, 594);
  ctx.stroke();

  // 4 ESG KPI Boxes
  const cards = [
    { val: `${opts.totalWeightKg} kg`, label: "Material Terkumpul", color: accentEmerald },
    { val: `-${opts.carbonSavedKg} kg`, label: "Reduksi Emisi CO₂", color: "#0284c7" },
    { val: `${opts.plasticSavedKg} kg`, label: "Plastik Dialihkan", color: accentEmerald },
    { val: `${opts.treesEquivalent} Pohon`, label: "Setara Penyerapan", color: accentGold },
  ];
  const gap = 28;
  const gridLeft = 140;
  const cardW = (width - 280 - gap * 3) / 4;
  const cardY = 650;
  const cardH = 180;

  cards.forEach((c, i) => {
    const x = gridLeft + i * (cardW + gap);
    fillRoundedRect(ctx, x, cardY, cardW, cardH, 20, cardBg, cardBorder, 2);
    ctx.textAlign = "center";
    ctx.fillStyle = c.color;
    ctx.font = "900 42px Arial, sans-serif";
    ctx.fillText(c.val, x + cardW / 2, cardY + 88);
    ctx.fillStyle = textMuted;
    ctx.font = "600 19px Arial, sans-serif";
    ctx.fillText(c.label, x + cardW / 2, cardY + 136);
  });

  ctx.strokeStyle = cardBorder;
  ctx.beginPath();
  ctx.moveTo(140, 912);
  ctx.lineTo(width - 140, 912);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = textMain;
  ctx.font = "800 22px Arial, sans-serif";
  ctx.fillText(opts.stationName, 140, 995);

  ctx.fillStyle = textMuted;
  ctx.font = "500 18px Arial, sans-serif";
  ctx.fillText(opts.stationAddress, 140, 1028, 920);
  ctx.fillText(`Laporan ESG tervalidasi otomatis oleh sistem buku besar digital Eco Hub RW ${opts.rwCode}.`, 140, 1060, 920);

  drawSealAndSignature(ctx, {
    sealLine1: "B2B ESG",
    sealLine2: "VALID",
    sealLine3: "ECO HUB",
    picName: opts.picName,
    picTitle: `Penanggung Jawab RW ${opts.rwCode}`,
    accentEmerald,
    borderGold,
    textMain,
    textMuted,
  });

  const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.94);
  const jpegBytes = dataUrlToBytes(jpegDataUrl);
  const pdfBlob = buildSingleImagePdf(jpegBytes, width, height);
  triggerBlobDownload(pdfBlob, `Sertifikat_ESG_${sanitizeFilePart(opts.companyName, "Mitra_B2B")}_EcoHub.pdf`);
}
