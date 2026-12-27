export interface HandoverProtocol {
  id: string;
  number: string;
  contractorName: string;
  contractorId: string;
  contractorDic: string;
  contractorAddress: string;
  clientName: string;
  clientId: string;
  clientDic: string;
  clientAddress: string;
  workTitle: string;
  workDescription: string;
  orderReference: string;
  handoverPlace: string;
  handoverDate: string;
  defectFree: boolean;
  defects: { description: string; deadline: string }[];
  signingPlace: string;
  signingDate: string;
  sourceOfferId?: string;
  createdAt?: string;
  generatedAt?: string;
  deletedAt?: string;
}

export function parseHandoverNumber(number: string) {
  const match = /^PP-(\d{4})-(\d{1,15})$/i.exec(number?.trim() ?? '');
  return match ? { year: Number(match[1]), sequence: Number(match[2]) } : null;
}

export function getLastHandoverSequence(protocols: readonly HandoverProtocol[], year: number): number {
  return protocols.reduce((highest, protocol) => {
    const parsed = parseHandoverNumber(protocol.number);
    return parsed?.year === year ? Math.max(highest, parsed.sequence) : highest;
  }, 0);
}

export function formatHandoverNumber(year: number, sequence: number): string {
  return `PP-${year}-${String(sequence).padStart(3, '0')}`;
}

export function getHandoverPdfFilename(number: string): string {
  const identifier = number.trim()
    .replace(/^#\s*/, '')
    .replace(/^(?:PP(?:[-_]+|$))+|(?:[-_]+PP)+$/gi, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_');

  return identifier ? `PP-${identifier}.pdf` : 'PP.pdf';
}
