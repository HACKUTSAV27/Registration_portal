import QRCode from 'qrcode';
import type { TeamTicketMember } from '../types/tickets';
import type { TeamInfo } from '../types/dashboard';

const COLORS = {
  obsidian: '#050506',
  burgundy: '#300009',
  crimson: '#B5122A',
  brightCrimson: '#E11D38',
  cream: '#D8D2C5',
  silver: '#F3EFE8',
  muted: '#99969A',
};

export async function createTicketImage(
  ticket: TeamTicketMember,
  team: TeamInfo,
): Promise<string> {
  const { member, pass } = ticket;
  if (!pass.qrPayload?.trim()) throw new Error('Ticket has no QR payload.');

  // Match the on-screen QR: obsidian modules on metallic cream, preserving
  // the high contrast needed for reliable scanning.
  const qrDataUrl = await QRCode.toDataURL(pass.qrPayload, {
    width: 520,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: { dark: COLORS.obsidian, light: COLORS.cream },
  });
  const qrImage = new Image();
  qrImage.src = qrDataUrl;
  await qrImage.decode();

  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1400;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable.');

  const gradient = context.createLinearGradient(0, 0, 960, 1400);
  gradient.addColorStop(0, '#16070C');
  gradient.addColorStop(0.56, COLORS.obsidian);
  gradient.addColorStop(1, '#1C050B');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  // Layered angular frame, echoing the on-screen ticket edges.
  context.strokeStyle = COLORS.burgundy;
  context.lineWidth = 18;
  context.strokeRect(24, 24, 912, 1352);
  context.strokeStyle = COLORS.brightCrimson;
  context.lineWidth = 3;
  context.strokeRect(43, 43, 874, 1314);
  context.strokeStyle = 'rgba(216, 210, 197, 0.16)';
  context.lineWidth = 1;
  context.strokeRect(58, 58, 844, 1284);

  // Crimson header accent.
  const headerGradient = context.createLinearGradient(70, 0, 890, 0);
  headerGradient.addColorStop(0, COLORS.burgundy);
  headerGradient.addColorStop(0.5, COLORS.brightCrimson);
  headerGradient.addColorStop(1, COLORS.burgundy);
  context.fillStyle = headerGradient;
  context.fillRect(70, 70, 820, 7);

  context.textAlign = 'center';
  context.fillStyle = COLORS.silver;
  context.font = '800 34px Arial, sans-serif';
  context.fillText("HACKUTSAV'27", 480, 132);
  context.fillStyle = COLORS.brightCrimson;
  context.font = '700 15px Arial, sans-serif';
  context.fillText('OFFICIAL PARTICIPANT GATE PASS', 480, 166);
  context.fillStyle = COLORS.silver;
  context.font = '700 40px Arial, sans-serif';
  context.fillText(member.name, 480, 238, 790);
  context.fillStyle = COLORS.muted;
  context.font = '18px Arial, sans-serif';
  context.fillText([member.role, member.college].filter(Boolean).join('  ·  '), 480, 274, 790);

  // Metallic cream QR plate matches the live ticket without sacrificing contrast.
  context.fillStyle = COLORS.cream;
  context.fillRect(166, 310, 628, 628);
  context.strokeStyle = COLORS.brightCrimson;
  context.lineWidth = 3;
  context.strokeRect(166, 310, 628, 628);
  context.drawImage(qrImage, 220, 364, 520, 520);

  const drawField = (label: string, value: string, x: number, y: number, width: number) => {
    context.textAlign = 'left';
    context.fillStyle = COLORS.brightCrimson;
    context.font = '700 14px Arial, sans-serif';
    context.fillText(label.toUpperCase(), x, y);
    context.fillStyle = COLORS.cream;
    context.font = '700 21px Arial, sans-serif';
    context.fillText(value || '—', x, y + 32, width);
    context.strokeStyle = 'rgba(216, 210, 197, 0.2)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x, y + 48);
    context.lineTo(x + width, y + 48);
    context.stroke();
  };

  drawField('Holder', member.name, 96, 1000, 350);
  drawField('Team', team.name, 514, 1000, 350);
  drawField('Pass type', pass.passType, 96, 1102, 350);
  drawField('Ticket code', pass.ticketCode, 514, 1102, 350);
  drawField('Gate pass PIN', pass.gatePassPin || '—', 96, 1204, 350);
  drawField('Registration', pass.registrationStatus, 514, 1204, 350);
  drawField('Allocated bay / event', `${team.tableNumber || 'BAY PENDING'} · 19 FEBRUARY 2027 · 08:00 AM CHECK-IN`, 96, 1306, 768);

  context.textAlign = 'center';
  context.fillStyle = COLORS.brightCrimson;
  context.font = '700 15px Arial, sans-serif';
  context.fillText('DO NOT SHARE YOUR QR WITH OTHERS.', 480, 970);
  return canvas.toDataURL('image/png');
}

export async function downloadTeamPassesPdf(
  passes: TeamTicketMember[],
  team: TeamInfo,
): Promise<void> {
  if (!passes.length) throw new Error('There are no issued team passes to download.');
  const images = await Promise.all(passes.map((ticket) => createTicketImage(ticket, team)));
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

  images.forEach((image, index) => {
    if (index > 0) pdf.addPage('a4', 'portrait');
    pdf.setFillColor(5, 5, 6);
    pdf.rect(0, 0, 210, 297, 'F');
    pdf.addImage(image, 'PNG', 10, 10, 190, 277, undefined, 'FAST');
  });

  pdf.save("HACKUTSAV27-Team-Passes.pdf");
}
