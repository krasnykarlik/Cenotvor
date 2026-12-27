import type { HandoverProtocol } from './handover';

export const prototypeMode = import.meta.env.MODE === 'prototype';
export const localPreviewMode = prototypeMode || (
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('preview') === '1'
);

const memory = new Map<string, string>();
const previewPrefix = 'cenotvor-demo-v1:';

export const appStorage = {
  getItem(key: string) {
    if (!localPreviewMode) return localStorage.getItem(key);
    try {
      return localStorage.getItem(previewPrefix + key) ?? memory.get(key) ?? null;
    } catch {
      return memory.get(key) ?? null;
    }
  },
  setItem(key: string, value: string) {
    if (!localPreviewMode) {
      localStorage.setItem(key, value);
      return;
    }
    memory.set(key, value);
    try {
      localStorage.setItem(previewPrefix + key, value);
    } catch {
      // A browser can restrict storage for HTML files opened from disk.
    }
  }
};

export function loadDemoList<T>(key: string, examples: T[]): T[] {
  try {
    const stored = JSON.parse(appStorage.getItem(key) ?? 'null');
    return Array.isArray(stored) ? stored : examples;
  } catch {
    return examples;
  }
}

export const demoContractor = {
  contractorName: 'Ukázková kovovýroba s.r.o.',
  contractorId: '00000000',
  contractorDic: 'CZ00000000',
  contractorAddress: 'Vzorová 12\n100 00 Praha'
};

const demoClients = [
  { name: 'Ukázkové stavby Sever s.r.o.', idNumber: '00000001', dic: 'CZ00000001', address: 'Vzorová 15\n100 00 Praha' },
  { name: 'Ukázkový ateliér Jih s.r.o.', idNumber: '00000002', dic: 'CZ00000002', address: 'Modelová 28\n602 00 Brno' },
  { name: 'Ukázkový areál Lípa s.r.o.', idNumber: '00000003', dic: 'CZ00000003', address: 'Fiktivní 32\n460 01 Liberec' }
];
const titles = [
  'Zábradlí pro vnitřní schodiště', 'Ocelové rámy pro sklad', 'Vstupní branka',
  'Nosná konstrukce dílny', 'Ochranné zábradlí terasy', 'Posuvná vrata skladu',
  'Původní varianta přístřešku', 'Návrh servisní plošiny', 'Zrušená dodávka stojanů'
];
const dateAt = (offset: number) => {
  const now = new Date();
  now.setDate(now.getDate() + offset);
  return now;
};
const dateLabel = (offset: number) => dateAt(offset).toISOString().slice(0, 10);
const year = new Date().getFullYear();

export const demoOffers = localPreviewMode ? titles.map((title, index) => {
  const id = `demo-offer-${index + 1}`;
  return {
    id,
    title,
    number: `#${year}-${String(index + 1).padStart(3, '0')}`,
    status: index < 3 ? 'DRAFT' : index < 6 ? 'COMPLETED' : 'DELETED',
    client: demoClients[index % demoClients.length],
    items: [
      { id: `${id}-material`, category: 'MATERIAL', title: 'Ocelové díly', description: 'Výroba dle výkresu', quantity: index + 2, unit: 'ks', pricePerUnit: 2850 },
      { id: `${id}-assembly`, category: 'ASSEMBLY', title: 'Montáž na místě', description: 'Převzetí a osazení dílů', quantity: 1, unit: 'ks', pricePerUnit: 4400 }
    ],
    dateIssued: dateLabel(-index - 2),
    validUntil: dateLabel(12 - index),
    createdAt: { seconds: Math.floor(dateAt(-index - 2).getTime() / 1000) },
    currency: 'CZK',
    taxRate: 21,
    preparedBy: 'Ukázkový uživatel',
    receivedBy: '',
    notes: '',
    groupTaxRates: { material: 21, surface: 21, assembly: 21, transport: 21 }
  };
}) : [];

export const demoHandovers: HandoverProtocol[] = localPreviewMode ? titles.map((title, index) => {
  const client = demoClients[index % demoClients.length];
  const linkedOffer = index === 4 || index === 5 ? demoOffers[index] : undefined;
  const longExample = index === 5;
  const description = longExample
    ? Array.from({ length: 26 }, (_, line) => `Položka ${line + 1}: kontrola provedení, zaměření a návaznosti montáže.`).join('\n')
    : 'Předání hotového díla po kontrole provedení a rozměrů.';
  return {
    id: `demo-protocol-${index + 1}`,
    number: `PP-${year}-${String(index + 1).padStart(3, '0')}`,
    ...demoContractor,
    clientName: client.name,
    clientId: client.idNumber,
    clientDic: client.dic,
    clientAddress: client.address,
    workTitle: title,
    workDescription: description,
    orderReference: linkedOffer?.number ?? '',
    handoverPlace: 'Praha',
    handoverDate: dateLabel(-index),
    defectFree: true,
    defects: [],
    signingPlace: 'Praze',
    signingDate: dateLabel(-index),
    sourceOfferId: linkedOffer?.id,
    createdAt: dateAt(-index - 2).toISOString(),
    generatedAt: index >= 3 && index !== 6 ? dateAt(-index).toISOString() : undefined,
    deletedAt: index >= 6 ? dateAt(-1).toISOString() : undefined
  };
}) : [];

export function findDemoClients(query: string) {
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const search = normalize(query);
  return demoClients.filter(client => normalize(client.name).includes(search) || client.idNumber === query);
}
